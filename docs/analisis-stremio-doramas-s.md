# Revisión stremio-doramas vs stremio-doramas-s (verificada en profundidad)

- Repo local: C:\PROYECTOS\stremio-doramas (commit ee29cd5 en el análisis original).
- Repo externo: yanastoya8-art/stremio-doramas-s (commit 7cb5259e48002cc7002570eb9493df45bfd2f91e). Solo referencia: sus hallazgos no son del repo local.
- Última revisión: 2026-12-25, sobre 1ef1de3. Se releyó el código citado en cada fila y se comprobaron en vivo el Deno desplegado y el buscador de KissKH (sección 7). La documentación se revisó sobre 981e864 (sección 8).
- Este documento solo recoge lo que sigue vigente o pendiente de probar. Lo resuelto o refutado se resume en la sección 6; el detalle está en el historial de git.
- Límites: la mayoría de los veredictos son de lectura de código. No se probó el Worker en producción; no se conoce su configuración ni si Cloudflare Access lo protege.

## Leyenda

- REAL: alcanzable en producción o en un camino normal, sin mitigación suficiente.
- REAL-MITIGADO: existe, pero otra capa limita el impacto (se indica cuál).
- REAL-CONDICIONAL: real solo bajo una condición concreta (se indica).
- TEÓRICO: el código lo permite, pero no hay caso real que lo dispare hoy, o depende de un upstream hostil.
- SIN VERIFICAR: requiere prueba en vivo.

---

## 1. Seguridad

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| P1 | /fetch del Deno es un open proxy: acepta cualquier URL, con Referer de Google, sin allowlist ni gate de RELAY_ENABLED; responde con ACAO * y max-age=300. Ya solo ocurre en /fetch: las rutas desconocidas dan 404 | REAL, comprobado en vivo el 2026-12-25 (devolvió example.com) | deno/routes/fetch.ts:13-17 (allowlist comentada), 20-29, 58-61; deno/handler.ts:9, 41-45 |
| P2 | /debug-extractor devuelve MEDIAFLOW_API_PASSWORD en el JSON | REAL-CONDICIONAL (RELAY_ENABLED=true y mediaflow configurado en el Worker) | src/debug/extractor.ts:82-85, 110-116 (mediaflowUrl), 158-164 (spread de res); src/lib/mediaflow.ts:20-24 |
| P4 | /debug-host público: lee cualquier URL y devuelve hasta 5000 caracteres con CORS. /debug-render también es público, pero solo funciona con Browser Rendering configurado; si lo está, consume cuota de la cuenta | REAL (/debug-host); REAL-CONDICIONAL (/debug-render) | src/debug/network.ts:12-48, 51-82; src/debug/index.ts:46-47; wrangler.toml:38 |
| P5 | /cache-clear público: borra cualquier clave o toda la caché (DoS económico, no exfiltra datos) | REAL | src/index.ts:60-74, 102-124 |
| P7 | Contraseña de mediaflow en el Location del 302 de Deno, en /mp4 y en /embed con un host de mixdrop. El comentario remite a CLAUDE.md, que no documenta la decisión | REAL-CONDICIONAL (relay activo y MEDIAFLOW_URL en Deno; hoy el relay responde 503) | deno/routes/mp4.ts:23-36; deno/routes/mixdrop.ts:5-12; deno/pure.ts:135-147, 162-172 |
| P8 | Contraseña de mediaflow en la URL de los streams Dood que llegan al cliente. Decisión declarada en el código, no verificada en vivo. La base prevista es LAN | REAL-CONDICIONAL (relay activo y mediaflow configurado en el Worker) | src/lib/mediaflow.ts:20-28, 43-55; src/lib/extractors.ts:334-342 |
| P9 | La api_key de TMDB queda en la URL del log de netFetch. Sale completa en imdb.ts y legacy.ts; en client.ts, según lo largo que sea el path (el log corta a 160 caracteres). Solo visible con acceso a los logs de la cuenta. Si se han compartido, rotar la clave | REAL-MITIGADO | src/lib/http.ts:30-35, 52-59; src/lib/identity/imdb.ts:83, 94, 102, 233; src/lib/tmdb/legacy.ts:15; src/lib/tmdb/client.ts:107; wrangler.toml:9-14 |
| P10 | El relay de Deno sigue redirecciones sin revalidar el host en /mp4 (solo valida la URL inicial) y al pedir la página de ok.ru. Una redirección desde un host permitido puede llevar a cualquier destino | TEÓRICO (requiere una redirección desde un host permitido y el relay activo; hoy responde 503) | deno/routes/mp4.ts:14-20, 47; deno/routes/okru.ts:11-14 |

P1 está comprobado en producción. P2, P4 y P5 dependen del despliegue del Worker: quedarían rebajados si Cloudflare Access restringe las rutas (no visible en el repo).

Para cerrar P1 no basta con descomentar la allowlist:

- Le faltan dominios que hoy pasan por el proxy: `doramaexpress.com`, `www.blogger.com` (episodios de kisskh.org) y los embeds Dood `dood.la`, `dood.wf`, `doodstream.com` y `ds2play.com`.
- La petición sigue redirecciones sin revalidar. `fetchAllowed` (deno/safeFetch.ts:16) ya valida cada salto y se puede reutilizar.

---

## 2. Fuentes, streams y caché

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| N1 | KissKH pierde búsquedas válidas. La búsqueda usa fetchHtml sin allowShort, que descarta respuestas de menos de 500 bytes. "Vincenzo" devuelve un único resultado de 183 bytes y se trata como error de red; un `[]` legítimo (2 bytes) también, y además recorre los proxies. kclub comparte el patrón, pero no se midieron sus respuestas | REAL en kisskh (código y tamaños comprobados en vivo el 2026-12-25, sin ejecutar el Worker); SIN VERIFICAR en kclub | src/sources/base.ts:121-123, 230-232; src/lib/fetchHtml.ts:40, 55-56; src/sources/kiss/kisskh.ts:41-47; src/sources/kiss/kisskhclub.ts:121-136 |
| N2 | La lista de episodios de las fichas IMDb (`imdb:v1eps`) se guarda 30 días, también la de respaldo de Cinemeta. En una serie en emisión, los capítulos nuevos pueden tardar ese tiempo en aparecer en nuestra ficha tt | REAL | src/lib/identity/imdb.ts:43, 220-227, 248 |
| N3 | Savefiles no llega a Deno con las URLs que dan las fuentes. Las 10 filas de la muestra tienen la forma `/embed-<código>.html`, y el Worker solo envía al relay `/e/`, `/embed/` o `/videoembed/`. Salen como enlace externo aunque el relay esté activo | REAL-CONDICIONAL (solo se nota con el relay activo) | src/lib/hosts.ts:41-47; src/lib/extractors.ts:378-386; docs/PRUEBA-STREAMS.md:558-567 |
| D10 | OneTouch: el CDN no exige Referer en HLS ni DASH. MP4 sin comprobar: no salió ninguno en la muestra | Solo queda pendiente MP4 | src/sources/onetouchtv.ts:550-556 |
| D11 | Pandrama: MP4 directo sin Referer. En vivo no salió ningún MP4 directo en 122 servidores resueltos de 164 (42 dieron 429) | TEÓRICO | src/sources/pandrama.ts:428-450; src/lib/streamLinks.ts:126-136 |
| D12 | OneTouch: los segmentos solo permiten por CORS el origen https://s1.devcorp.me, y los HLS salen con notWebReady: false. Un navegador que los pida directamente los bloquearía; las apps nativas no aplican CORS. Si falla en Stremio Web, marcar esos HLS con notWebReady: true | TEÓRICO: cabeceras comprobadas en vivo, reproducción sin probar | src/lib/streamLinks.ts:122-134; src/sources/onetouchtv.ts:550-556 |

---

## 3. Presupuestos de tiempo y subrequests

Estimaciones por lectura del código, sin medir en vivo. Cloudflare no limita la duración de una petición HTTP mientras el cliente siga conectado: pasar de 30 s es un problema de latencia (el cliente puede abandonar), no un corte del Worker. El límite que sí aplica es el de subrequests externos por petición: 50 en el plan gratuito y 10.000 en el de pago (https://developers.cloudflare.com/workers/platform/limits/). Falta saber qué plan usa el Worker.

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| T1 | services/streams: resolveIdentity y toEpSlug no tienen presupuesto propio. Con resolución 8 s, fan-out 18 s y mínimo de extracción 1,5 s, la respuesta pasa de 30 s si identidad + toEpSlug superan unos 2,5 s (0,5 s sin slug, porque la resolución sube a 10 s) y una fuente se cuelga | REAL en el peor caso (latencia) | src/services/streams.ts:27-35, 56-76, 81-91, 106-108, 139-142 |
| T2 | catalogAll: colector 20 s y cover 22 s desde su llamada. El plazo de TMDB (12 s) cuenta desde t0, así que no se suma; solo añade la cola de las búsquedas ya arrancadas. Peor caso: unos 42 s, más colas | REAL en el peor caso (latencia, solo diagnóstico) | src/services/catalogAll.ts:33, 41, 170, 295, 405-428 |
| T3 | tmdb/catalog: el budget de 40 cuenta búsquedas, no subrequests. En frío, unos 80 subrequests (búsqueda + ficha), más los del catálogo. Además, la ficha tmdb: hace hasta 13 llamadas en serie (detalle + 12 temporadas), cacheadas 7 días | REAL; prioridad alta en plan gratuito, baja en el de pago | src/lib/tmdb/catalog.ts:31-32, 121-128, 178-188; src/lib/tmdb/match.ts:267-268, 325-329 |
| T4 | tmdbLookupByTitle encadena variantes sin deadline total: hasta 4 variantes, cada una con 1 búsqueda y hasta 4 fichas de 8 s | REAL en el peor caso (latencia) | src/lib/tmdb/match.ts:155-173, 267-368 |
| T5 | doramasyt.getMeta: ficha (12 s), TMDB (6 s) y hasta 8 páginas de episodios (9 s cada una) en serie, sin plazo total | REAL en el peor caso (latencia) | src/sources/doramasyt.ts:42-45, 87-105, 448-484 |

---

## 4. Otros hallazgos locales

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| O3 | withTimeout de streams.ts no limpia el temporizador. mapLimit con limit <= 0 dejaría huecos, pero ningún llamador lo pasa | REAL (bajo); TEÓRICO en mapLimit | src/lib/streams.ts:36, 43-49 |
| O4 | toMetaPreview fija type "series" y toMetas descarta el tipo de la tarjeta: las películas de yandi salen como series en las búsquedas (el listado ya las filtra) | REAL | src/lib/html.ts:10; src/sources/base.ts:219-222; src/sources/yandispoiler.ts:218-224 |
| O5 | decodeEntities no soporta entidades hexadecimales (`&#x27;`), y fromCharCode no maneja puntos de código > 65535 | REAL (bajo) | src/lib/html.ts:43-47 |
| O6 | stremio.ts: split("=") trunca valores con "=" crudo; codificado como %3D sí funciona. Stremio no verificado en vivo | TEÓRICO | src/routes/stremio.ts:33-36 |
| O7 | services/streams: ok usa res.value != null, no Array.isArray. Las fuentes activas devuelven listas | TEÓRICO | src/services/streams.ts:134 |
| O11 | Errores internos al cliente: String(e) en catálogo, ficha y streams; detail: String(e) en index.ts | REAL (bajo) | src/routes/stremio.ts:62, 97, 131; src/index.ts:18 |

---

## 5. Tests y configuración

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| T-B | relayInvariant comprueba la sincronía Worker/Deno de los CDN, no la de los embeds. Desajuste presente: filemoon figura como resoluble ("pendiente") y ni el Worker ni Deno lo resuelven, así que acaba como enlace externo | REAL (parcial) | tests/lib/relayInvariant.test.ts:9-29; shared/stream-hosts.ts:61; deno/pure.ts:112-131; src/lib/extractors.ts:312-387 |
| T-C | Los extractores del Worker (mp4upload, hexload, savefiles, mixdrop, streamwish, dood) no tienen tests directos; en tests/debug están simulados | REAL (hueco) | tests/lib/extractors.test.ts:1-62; tests/debug/extractor.test.ts:4-7 |
| T-D | tests/routes/stremio.test.ts fija error: "Error: boom" en fail-soft, es decir, filtra el mensaje interno como contrato (ver O11) | REAL | tests/routes/stremio.test.ts:243-248 |
| T-F | kisskh: los ids de serie son kisskh:{dramaId}, pero getStreams trata cualquier id numérico como episodio. Si llega un id de serie, pediría el vídeo de otro contenido. Hueco sin test | REAL-CONDICIONAL (requiere una petición de stream con el id de serie) | src/sources/kiss/kisskh.ts:28-37, 155-165; tests/sources/kisskhIds.test.ts:9-19 |
| T-G | cards.test.ts: spy de console.error sin finally. El riesgo solo aparece si falla el expect | REAL-MITIGADO | tests/sources/cards.test.ts:125-129 |
| T-H | getStreams.test.ts: el nombre del test no coincide con la aserción | REAL (bajo) | tests/services/getStreams.test.ts:86-91 |
| T-K | wrangler.toml sin routes, workers_dev, preview ni access. Sin gate en /debug*, /catalog-all* ni /cache-clear desde el repo | REAL (desde el repo) | wrangler.toml:1-57 |
| T-L | ci.yml sin bloque permissions. Riesgo bajo: el job solo hace tsc y test, sin secretos | REAL-MITIGADO (bajo) | .github/workflows/ci.yml:1-19 |
| T-N | Versiones desincronizadas: manifest 1.20.4 y package.json 1.10.0. CLAUDE.md solo pide subir la del manifest | CONFIRMADO (sin efecto) | src/manifest.ts:28; package.json:3 |
| T-O | tsconfig lib incluye DOM. No hay uso real de APIs DOM en TS | TEÓRICO | tsconfig.json:6-9 |

---

## 6. Cerrado

Resuelto en el código:

- P3 (open proxies /proxy/* del Worker) y P6 (/debug). No se ha confirmado que el Worker desplegado incluya estos cambios.
- D1 a D8 y D13. De D13 solo falta probar la reproducción en la web de Pandrama.
- C1 a C7, C9 y C10.
- F1, F2, F4 y F17.
- T-A, T-E y T-I.
- T6: dudas sobre el límite de subrequests, aclaradas con la documentación de Cloudflare.

Refutado o sin efecto práctico:

- C8 y D9. D10, en HLS y DASH.
- O1: normTitle sigue borrando los alfabetos no latinos, pero las claves usan titleKey, que los conserva.
- O2: ninguna fuente emite infoHash ni ytId.
- O8: sin name, la fila va a unmatched y no llega al sort.
- O9: tmdbFindByTitle lee antes la caché por título.
- O10: si json.errors[0] no existe, el catch del failover absorbe el error (src/lib/gql.ts:80-95).
- O12: legacy.ts tiene 6 llamadores, try/catch y timeout de 6 s.

---

## 7. Comprobado en vivo y pendiente

Comprobado el 2026-12-24:

- Tudorama: en 4 de 5 series de temporada 2, la URL forzada a -s1x existe (motivo de D1, ya corregido).
- OneTouch: el formato "-_." es correcto (D9).
- Tests en vivo: 11 de 13 fuentes pasan. dexpress no devolvió catálogo (error 521 a través de un proxy) y yandi no devolvió la ficha de "sentencing". Una sola ejecución: puede ser transitorio. No se han repetido.

Comprobado el 2026-12-25:

- El Deno desplegado sirve cualquier URL por /fetch (P1); una ruta inventada da 404.
- El relay de Deno está apagado: /hls y /embed responden 503. P7 no es explotable mientras siga así.
- KissKH: tamaños de respuesta del buscador (N1). Por el proxy de Deno, el sitio respondió 403 con un reto de Cloudflare.
- OneTouch: el CDN no exige Referer (D10). Muestra: 5 manifiestos DASH, segmentos de 2 series y 2 streams HLS hasta el segmento, desde una sola red.
- OneTouch: CORS de los segmentos limitado a https://s1.devcorp.me (D12).
- Pandrama: ContentProtection en los 10 manifiestos DASH de la muestra del servidor "Chita" (D13).
- tsc sin errores; 478 tests pasan y 13 se omiten.

Pendiente:

- Configuración del Worker en producción (RELAY_ENABLED, mediaflow, Browser Rendering, Cloudflare Access). Su URL no está en el repo. De ella dependen P2 y P8, y la gravedad de P4 y P5.
- Plan de Cloudflare del Worker (T3).
- Tamaño de las respuestas del buscador de kisskh.club (N1).
- Si los CDN de Pandrama (D11) y OneTouch (D10) exigen Referer en MP4.
- Reproducir en la web de Pandrama un episodio del servidor "Chita" (D13), por ejemplo https://pandrama.vip/ver/14410.
- Reproducir un HLS de OneTouch en Stremio Web (D12).
- Comportamiento de Stremio con = crudo en extras (O6).
- Latencias reales de T1, T2, T4 y T5.

Documentación por corregir: ver sección 8.

---

## 8. Discrepancias de la documentación

Revisión del 2026-12-25 sobre 981e864: cada documento contrastado con el código por revisores automáticos de solo lectura. Se comprobaron aparte las de mayor impacto, no todas: antes de corregir una fila, confirmar su evidencia. Los números de línea son los de ese commit. No se incluyen este documento ni COMPARAR.md (solo enlaces, sin discrepancias).

Total: 181 en documentos y 22 en comentarios del código.

- Alta: induce a romper algo o a creer una protección que no existe.
- Media: engaña al trabajar.
- Baja: detalle o referencia desplazada.

| Documento | Alta | Media | Baja | Total |
|---|---|---|---|---|
| CLAUDE.md | 4 | 22 | 14 | 40 |
| README.md | 2 | 14 | 10 | 26 |
| docs/FLUJOS.md | 2 | 14 | 10 | 26 |
| docs/ENDPOINTS.md | 1 | 11 | 14 | 26 |
| docs/SERVIDORES.md | 0 | 6 | 2 | 8 |
| docs/CACHE.md | 0 | 3 | 7 | 10 |
| docs/CONFIG.md | 1 | 4 | 0 | 5 |
| .dev.vars.example | 0 | 2 | 1 | 3 |
| deno/README.md | 1 | 5 | 3 | 9 |
| ERRORES.md | 1 | 3 | 6 | 10 |
| DECISIONES.md | 0 | 3 | 0 | 3 |
| docs/DECISIONES.md | 1 | 4 | 3 | 8 |
| docs/LISTA-CAMBIOS-FORK.md | 0 | 2 | 0 | 2 |
| docs/PRUEBA-STREAMS.md | 0 | 4 | 1 | 5 |
| Comentarios del código | 1 | 10 | 11 | 22 |

### 8.1 CLAUDE.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 143 | alta | falso | El proxy permite solo los dominios de dorama integrados (allowlist en deno/fetch.ts). | La allowlist de /fetch está comentada: handleFetch solo valida que la URL se pueda parsear y pide cualquier host, siguiendo redirecciones. Es un proxy abierto. Además el código comentado está en deno/routes/fetch.ts, no en deno/fetch.ts. | deno/routes/fetch.ts:13-20; deno/fetch.ts:6-7; deno/handler.ts:41-45 |
| 197 | alta | falso | El `/fetch` de Deno mantiene pandrama.vip y pandrama.tv en su allowlist. | La comprobación de allowlist de /fetch está comentada: acepta cualquier URL, sin filtrar host ni protocolo. No existe la protección descrita. | deno/routes/fetch.ts:13-17 |
| 215 | alta | obsoleto | Savefiles y StreamWish se sirven por las rutas Deno `/savefiles` y `/streamwish`, y el Worker apunta a `${denoBase}/savefiles?code=…` o `${denoBase}/streamwish?url=…`. | Esas rutas no existen en el router (darían 404). Solo hay /embed, /mp4, /hls, /fetch y /. El Worker genera `${denoBase}/embed?url=…` tras una sonda `probe=1`, y Deno elige el backend con embedRouteFor. | deno/handler.ts:9 y 25-53, src/lib/extractors.ts:378-383, deno/routes/embed.ts:12-31 |
| 289 | alta | falso | Allowlist del relay en una sola copia: shared/hosts.ts lista los dominios que el relay Deno puede pedir, siempre dominios exactos. | No es la única lista ni cubre todo. savefiles/streamhls, ok.ru, voe.sx y morencius se admiten con regex propias en deno/pure.ts; los saltos de VOE aceptan cualquier dominio público con https y la ruta /e/<code>; /mp4 solo valida la URL inicial y sigue redirecciones sin revalidar el host; /fetch no filtra nada. | deno/pure.ts:91-102, deno/pure.ts:122-129, deno/routes/voe.ts:17-20, deno/routes/mp4.ts:16-17 y 47, deno/routes/fetch.ts:14-17 |
| 4 | media | obsoleto | Las fuentes son doramaslat, doramedplay, kdramasplay, doramasflix, tudorama, pandrama, doramasyt, doramasub y doramaexpress. | kdramasplay (kplay) está desactivada (enabled: false). Faltan cinco fuentes activas: yandi (yandispoiler), kisskh, onetouch, korg (kisskh.org) y kclub (kisskh.club). También existe kissasia, desactivada. Son 13 activas de 15, como dice la propia línea 33. | src/registry.ts:48-66 |
| 20 | media | incompleto | Lista de rutas del Worker: manifest, install, catalog, meta, stream, catalog-all* y /debug*. | Faltan /logo.png, /_health y /cache-clear. Esta última borra claves de KV (?key=) o la caché entera por lotes (?all=1), sin autenticación. | src/index.ts:31-42, 60-82 y 102-124 |
| 71 | media | falso | Los pasos 4, 5-número y 6 se aceptan sin score, solo sobre fichas de país del addon, y se registran en matchVia (single/slug/score). | Solo el paso 4 (via "single") se acepta sin score. El 5-número y el 6 exigen score >= TMDB_SCORE_MIN (0,5); el 6 con un score tolerante al posesivo. El 5-número no filtra por país cuando el resultado puntúa, y queda registrado como "score", indistinguible de un match normal. | src/lib/tmdb/match.ts:301-319 y 353-362 |
| 96 | media | falso | Cada serie cuesta 1 búsqueda + 1 getMeta por fuente (≈24-36 subrequests con 12 fuentes). | findSeriesId recorre todos los nombres de la identidad (incluidos los alternative_titles) y hasta 2 variantes por nombre, y solo corta si el score llega a 0,99: una fuente sin la serie gasta muchas búsquedas. Además hay 13 fuentes activas, no 12. | src/lib/identity/seriesMatch.ts:43-66; src/lib/titleMatch.ts:97-112; src/registry.ts:48-66 |
| 112 | media | incompleto | idPrefixes son dlat, dplay, kplay, dflix, tudorama, pandrama, dyt, dsub y dexpress. | El manifest declara además "tt", "tmdb:", "yandi:", "kisskh:", "onetouch:", "kissasia:", "korg:" y "kclub:". El esquema de IDs tampoco describe esos formatos (por ejemplo tmdb:{id}:{s}:{e} o yandi:ep:{slug}). | src/manifest.ts:59-65; src/lib/tmdb/client.ts:56-71; src/sources/yandispoiler.ts:154-170 |
| 120 | media | falso | Los streams de episodio de tudorama usan el id tudorama:{slug}-s{S}x{E}. | videoId() quita la "s" y emite tudorama:{slug}-{S}x{E}. El formato -s{S}x{E} es el de la página del sitio (/ver/...), que buildPageUrl recompone. Además isEpisodeId (patrón por defecto .+-\d+x\d+) no acepta la forma con "s". | src/sources/dooplay/tudorama.ts:328-334 y 51-57; src/sources/base.ts:110-114 |
| 131 | media | falso | Los TTLs viven en TTL. | TTL solo contiene catalog, meta, metaNeg y stream. El resto son constantes repartidas por módulos: seriesmap, seriesinfo, epmap, tmdb:*, cobertura, imdb, pandrama y kiss*. El TTL de 1 h de los catálogos consolidado y TMDB va escrito en la ruta. | src/lib/cache.ts:1-8; src/lib/slugmap.ts:66-67; src/lib/identity/seriesMatch.ts:20-21; src/lib/tmdb/client.ts:14-19; src/routes/stremio.ts:55-57 |
| 132 | media | falso | El Worker tiene 30 s de muro. | Cloudflare no fija límite de duración en peticiones HTTP mientras el cliente siga conectado (ver sección 3). | documentación de Cloudflare |
| 134 | media | incompleto | La ruta de fetch de HTML es fetchHtml: carrera directo/proxy, luego Browser Rendering, proxies CORS y corte por 404/410. | doramaslat, doramedplay, tudorama y pandrama usan racerFetch: solo directo y relay, sin Browser Rendering, sin proxies CORS y sin SiteNotFoundError. Y para los hosts de reto, fetchHtml no hace la carrera: prueba render y un directo de 4 s. | src/lib/http.ts:67-110; src/sources/dooplay/doramas.ts:63-69; src/sources/dooplay/tudorama.ts:41-47; src/lib/fetchHtml.ts:75-101 |
| 147 | media | incompleto | El slug mapping actúa cuando doramaslat, kdramasplay o doramedplay dan 404 (más doramasflix), y solo en el camino 404. | También lo usan tudorama, doramasyt, doramasub, yandi y onetouch. En dlat/dplay y tudorama se activa con cualquier página vacía: fetchBody devuelve "" también con 403, 5xx, timeout o cuerpo corto. En dflix salta cuando no obtiene el id del episodio, incluido un fallo de red. | src/lib/slugmap.ts:25-31, src/sources/dooplay/doramas.ts:63-69, src/sources/dooplay/tudorama.ts:41-47 y 341, src/sources/doramasyt.ts:208, src/sources/doramasub.ts:308, src/sources/yandispoiler.ts:101, src/sources/onetouchtv.ts:400, src/sources/doramasflix.ts:246-260 |
| 154 | media | referencia-rota | Cita `getKplayStreams`/`getDoramaStreams` (154), `getDoramasflixMeta` (164) y `fetchGql` (166). | Esas funciones no existen. El rescate usa fetchWithSlugRescue y el método resolveEpisodeSlug de cada fuente; dflix usa this.getMeta con tmdbKey vacío y gqlFetch, que también cambia de origen ante errors[] de GraphQL y tiene un presupuesto global de 20 s. | src/lib/slugmap.ts:17-33, src/sources/doramasflix.ts:345-348, src/lib/gql.ts:40-42 y 59-100 |
| 188 | media | referencia-rota | Cita `parseDoramaCards`, `parseKplayCards`, `resolveDoramaEmbed` y `resolveKplayEmbed`. | Ninguna existe. Las tarjetas las parsea el método parseCards de cada fuente, los embeds DooPlay los saca dooPlayerEmbeds/dooPlayerAjaxEmbed y el host lo resuelve resolveEmbed en el paso común. | src/sources/dooplay/doramas.ts:131, src/sources/kdramasplay.ts:155, src/sources/dooplay/parser.ts:329 y 371, src/lib/extractors.ts:312 |
| 237 | media | obsoleto | Con MEDIAFLOW_URL, el Worker sirve los embeds mixdrop directamente vía `/extractor/video.mp4?host=Mixdrop…` (la frase acaba además en un texto roto: «antes de la rama una regla genérica… ya eliminada»). | resolveEmbed no usa mediaflowHostForEmbed ni mediaflowExtractorUrl; en el Worker solo los usa /debug-extractor. Mixdrop va a `${denoBase}/embed` y es Deno quien redirige a mediaflow con su propia MEDIAFLOW_URL. Si Deno no la tiene, la sonda responde 200 pero el stream da 502; sin denoBase sale como externalUrl aunque el Worker tenga mediaflow. | src/lib/extractors.ts:376-386, src/debug/extractor.ts:73-87, deno/routes/mixdrop.ts:5-11, deno/routes/embed.ts:18-22 |
| 240 | media | falso | Mediaflow hace de fallback de StreamWish si no hay Deno. | No existe ese fallback: sin denoBase, StreamWish devuelve solo externalUrl, y mediaflowHostForEmbed solo reconoce Mixdrop. | src/lib/extractors.ts:378-386, src/lib/mediaflow.ts:60-73 |
| 248 | media | falso | `findMediaUrl`, `decodeVoe` e `isDecoyUrl` los usan `/debug-host` y el filtro de streams. | /debug-host no usa ninguna: aplica su propia regex. findMediaUrl (que llama a decodeVoe) solo la usa /debug-render. El filtro de stremio.ts usa únicamente isDecoyUrl. | src/debug/network.ts:44 y 51-78, src/routes/stremio.ts:114-119, src/lib/extractors.ts:269-275 |
| 254 | media | obsoleto | `/debug-all` comprueba las 7 fuentes. | DEBUG_SOURCES deriva de SOURCES, que tiene 13 fuentes activas (15 registradas, kplay y kissasia desactivadas). | src/debug/check.ts:26-28, src/registry.ts:48-73 |
| 266 | media | referencia-rota | `CHALLENGE_HOSTS_RE` en src/lib/hosts.ts manda esos hosts por un fast path directo. | La constante no existe: son CHALLENGE_DOMAINS e isChallengeHost en shared/stream-hosts.ts. Si Browser Rendering está configurado, se prueba primero el render y el directo (4 s) queda como respaldo. | shared/stream-hosts.ts:130-137, src/lib/fetchHtml.ts:75-100 |
| 281 | media | obsoleto | El flujo Dood pasa por la rama `DOOD_HOSTS_RE` en `addEmbedStreams` y por el loop de pandrama. | DOOD_HOSTS_RE y addEmbedStreams ya no existen y pandrama solo devuelve enlaces. La única rama está en resolveEmbed, con isDoodHost. Además, el relay exige RELAY_ENABLED=true; sin él sale como externalUrl aunque haya FETCH_PROXY_URL. | src/lib/extractors.ts:322-344, shared/stream-hosts.ts:111-128, src/sources/pandrama.ts:428-450, src/services/streams.ts:168 |
| 282 | media | incompleto | El relay `/mp4` de Deno pasa el Range y transmite el cuerpo; mediaflow solo interviene si lo elige el Worker. | Si el servicio Deno tiene MEDIAFLOW_URL, /mp4 no transmite: responde 302 a mediaflow, con la contraseña en la URL, para todos los hosts salvo okcdn.ru. | deno/routes/mp4.ts:23-36 |
| 307 | media | obsoleto | Los espejos clásicos de StreamWish siguen con `Referer: streamwish.top` y UA móvil; /hls reintenta con Chrome si el móvil recibe 403. | La página del embed se pide con UA de escritorio y Referer del propio origen, y el master con UA de escritorio y Referer streamwish.top. El UA móvil solo es el primer intento de /hls, que reintenta con Chrome ante cualquier respuesta no OK, no solo 403. | deno/routes/streamwish.ts:16-19 y 62-79, deno/routes/hls.ts:39-46 |
| 312 | media | contradictorio | do7go/playmogo son un espejo de StreamWish y el bug se cerró añadiéndolos a las allowlists junto a `streamaly\|streamis\|flaswish`; si el edge de Deno recibe el challenge, la playlist no se resolverá. | Esa allowlist ya no existe. STREAMWISH_DOMAINS solo tiene streamwish.to, embedwish.com, swishsrv.com y luluvdo.com, y streamaly.com está descartado. do7go/playmogo se tratan como Dood (MP4) y los resuelve el Worker con extractDood, no Deno. Contradice la sección de la línea 271 («NO es StreamWish»). Además, kplay está desactivada en el registro. | shared/hosts.ts:18-24, shared/stream-hosts.ts:50-51, 77 y 112, src/lib/extractors.ts:324-344, src/registry.ts:49-53 |
| 320 | media | obsoleto | Limpiar la caché con `/cache-clear?key=stream:v3:kplay:ep:{slug}`. | La clave actual es `stream:v5:{id}`; borrar `stream:v3:` no afecta a lo que sirve /stream. | src/routes/stremio.ts:111 y 128 |
| 4 | baja | obsoleto | El addon es v1.0.0. | MANIFEST.version es 1.20.4. | src/manifest.ts:28 |
| 39 | baja | contradictorio | El catálogo TMDB descarta lo que tenga score < 0,5. | tmdbMatchAccepted acepta cualquier ficha con matchVia definido aunque su score sea menor de 0,5; los matches "single" entran así en el catálogo. | src/lib/tmdb/match.ts:194-196; src/lib/tmdb/catalog.ts:75-89 y 107 |
| 53 | baja | falso | Todo el matching vive en titleMatch.ts, con una sola copia de tokenizado y scoring. | Hay un segundo algoritmo de scoring en tmdb/match.ts (scoreHintTokens/sameToken, tolerante al posesivo) para las pistas de slug. | src/lib/tmdb/match.ts:99-128 |
| 62 | baja | incompleto | Si ninguno puntúa, se pide la ficha de los 4 primeros candidatos de país del addon. | Si no hay ningún candidato de esos países, se prueban igualmente los 2 primeros de cualquier país y se aceptan si puntúan con la ficha completa. | src/lib/tmdb/match.ts:314-319 |
| 64 | baja | incompleto | Si la búsqueda devuelve 1-2 resultados y ninguno puntúa, se acepta el primero. | Solo ocurre con la consulta del título completo (kind "title"), con al menos 2 tokens significativos y si el primer resultado es de país del addon (o no trae país). Un título de una sola palabra o la variante base no se aceptan así. | src/lib/tmdb/match.ts:308-313 |
| 98 | baja | falso | Tras cubrir el catálogo, las visitas a /catalog-all-tmdb-result son "0 red" (y ?cover=0 = solo KV). | Solo la fase de cobertura sale de KV. Sin ?tmdb=, cada visita vuelve a llamar a getCatalog de todas las fuentes contra sus sitios, sin caché del volcado, y busca en TMDB los títulos que falten en KV. | src/services/catalogAll.ts:405 y 420; src/services/catalogAll.ts:70-79 |
| 130 | baja | falso | La caché es solo KV, nunca estado en memoria. | onetouchtv.ts guarda en una variable de módulo la CryptoKey importada (cachedKey). Es un único valor, no un Map que crezca. | src/sources/onetouchtv.ts:14 |
| 145 | baja | contradictorio | El fan-out de getStreams reutiliza el epSlug del sitio origen en los otros sitios. | Es solo el respaldo. Primero se resuelve el id de episodio de cada fuente por identidad (resolveEpisodeIds) y el epSlug compartido se usa únicamente en las fuentes que no resolvieron, como ya dicen las líneas 48-53. | src/services/streams.ts:78-104 |
| 149 | baja | incompleto | La serie se busca por título con ?s=. | Vale para dlat, dplay, tudorama y yandi. kplay usa la REST /wp-json/dooplay/search/ con un nonce sacado de la página ?s=, doramasyt usa /buscar?q= y doramasub el feed JSON de Blogger. | src/sources/kdramasplay.ts:50-57 y 73-77; src/sources/doramasyt.ts:221-224; src/sources/doramasub.ts:320-323 |
| 178 | baja | falso | Browser Rendering se usa también para hosts que necesitan JS. | renderPage solo se llama desde fetchHtml (hosts de challenge o fallo de directo y relay) y desde /debug-render. No hay ninguna rama para hosts que necesiten JS. | src/lib/fetchHtml.ts:79-90 y 135-146, src/debug/network.ts:27 |
| 216 | baja | referencia-rota | Sitúa en `deno/fetch.ts` las rutas y allowlists del servicio (líneas 197, 216, 283 y 287). | deno/fetch.ts solo lee RELAY_ENABLED y arranca Deno.serve. El router está en deno/handler.ts, las rutas en deno/routes/*.ts y las allowlists de /hls y /mp4 en shared/hosts.ts. | deno/fetch.ts:26-37, deno/handler.ts:11-54, shared/hosts.ts:38-78 |
| 224 | baja | incompleto | Sin RELAY_ENABLED, KissKH/KissAsia salen como externalUrl con la página del sitio. | Solo ocurre con los HLS y con los MP4 que exigen Referer (zudrama.top, hlscdn.vip). Los demás MP4 directos se devuelven tal cual y salen como `url` reproducible. | src/sources/kiss/kisskh.ts:276-278, src/sources/kiss/kissasia.ts:624-626, src/sources/kiss/kisskhclub.ts:370-376, src/sources/kiss/kisskhorg.ts:297-303 |
| 260 | baja | falso | n=10 equivale a unas 5 series × 2 episodios, y cada fila trae siempre `sample`. | Toma hasta 5 series, pero hasta 3 episodios por serie (ceil(n/4)), con tope n. Las filas de error o timeout y las de fuentes sin episodios no llevan `sample`. | src/debug/check.ts:150, 170-174 y 188-197, src/debug/helpers.ts:80-88 |
| 271 | baja | obsoleto | La familia Dood incluye `dood.*`. | No hay comodín. Solo se aceptan dood.la, dood.wf, doodstream.com, ds2play.com, dsvplay.com, do7go.com y playmogo.com, con sus subdominios. Otro dood.<tld> no se extrae. | shared/stream-hosts.ts:47-51 y 111-128 |

### 8.2 README.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 63 | alta | falso | La allowlist del proxy Deno `/fetch` incluye `devcorp.me` (y la línea 206 remite a las allowlists del proxy). | `/fetch` no tiene ninguna allowlist activa: el filtro está comentado y acepta cualquier URL válida. La protección no existe. | deno/routes/fetch.ts:13-20 |
| 112 | alta | incompleto | StreamWish, lulu y savefiles/streamhls se resuelven a HLS por el proxy Deno `/embed` (también línea 204: los hosts IP-bound se resuelven y sirven desde Deno). | Solo ocurre con `RELAY_ENABLED=true` en el Worker y en Deno. Por defecto el Worker devuelve externalUrl y Deno responde 503 en `/embed`, `/mp4` y `/hls`. El README no menciona esa variable, tampoco en despliegue ni en ejecución local. | src/lib/hosts.ts:23-32; src/lib/extractors.ts:378-386; deno/handler.ts:9-23; deno/fetch.ts:32 |
| 13 | media | referencia-rota | Rutas de archivo `src/sources/doramas.ts`, `tudorama.ts`, `kisskh.ts`, `kisskhorg.ts`, `kissasia.ts` y `kisskhclub.ts` (líneas 13, 14, 17, 22, 23, 25 y 26). | Esos archivos no existen ahí: están en `src/sources/dooplay/` (doramas, tudorama) y en `src/sources/kiss/` (kisskh, kisskhorg, kissasia, kisskhclub). | src/registry.ts:14,18,22,24-26 |
| 15 | media | obsoleto | `kplay` está «✅ Funcional (problema de streams resuelto)». | La fuente está desactivada (`enabled: false`): no entra en el catálogo, ni en `/stream`, ni en `/debug-all`. | src/registry.ts:49-53,71-73 |
| 18 | media | obsoleto | El sitio de `pandrama:` es pandrama.tv. | La fuente usa `https://pandrama.vip` como base y como `siteUrl`. | src/sources/pandrama.ts:9,141 |
| 25 | media | obsoleto | `kissasia` está «✅ Funcional»; la línea 28 dice que todas las fuentes de la tabla exponen catálogo, meta y streams. | `kissasia` está desactivada (`enabled: false`), igual que `kplay`; ninguna de las dos participa en SOURCES ni en DIRECTORY_SOURCES. | src/registry.ts:49-50,62,71-73,89-91 |
| 26 | media | incompleto | La tabla de fuentes implementadas termina en `kclub:`. | Falta `dexpress:` (doramaexpress.com, `src/sources/doramaexpress.ts`), registrada, activa y declarada en el manifest. | src/registry.ts:65; src/manifest.ts:64; src/sources/doramaexpress.ts:5-15 |
| 35 | media | obsoleto | Cada episodio se resuelve en las 15 fuentes, y «Todos los Doramas» fusiona las 15 (líneas 46-47). | El registro tiene 15 entradas, pero solo 13 activas; el fan-out y el catálogo consolidado usan únicamente esas 13. | src/registry.ts:48-73,89-98; src/lib/identity/seriesMatch.ts:158; src/services/alldoramas.ts:201-208 |
| 45 | media | contradictorio | El board muestra «un único catálogo», «Todos los Doramas». | El manifest declara dos: `alldoramas-directory` y `tmdb-doramas`. Contradice además las líneas 30-38 del propio README. | src/manifest.ts:42-58 |
| 62 | media | incompleto | Si la API de OneTouch bloquea el egress del Worker, `fetchDecrypted` reintenta por el proxy Deno. | Cualquier respuesta HTTP no 2xx (incluido un bloqueo con 403) lanza ApiStatusError y no se reintenta. Solo van al proxy los fallos sin estado HTTP: red, timeout o descifrado. | src/sources/onetouchtv.ts:136-138,177-187 |
| 118 | media | incompleto | «Cualquier otro» host sale como `externalUrl`. | Hay más hosts con resolución: familia Dood (MP4 vía mediaflow o `/mp4`), Google Drive (directo sin relay), y VOE, mixdrop, ok.ru y morencius vía `/embed`. Faltan en la tabla. | src/lib/extractors.ts:322-384; deno/pure.ts:112-131 |
| 124 | media | contradictorio | do7go/playmogo es un espejo de StreamWish cuya playlist se resuelve en Deno (líneas 124, 127 y 138). | Son de la familia Dood: MP4 progresivo que extrae el Worker (`extractDood`) y se relaya por mediaflow o `/mp4`. No hay playlist y `isStreamwishHost` no los reconoce. Contradice las líneas 248-249 del README. | shared/stream-hosts.ts:50-51,112; src/lib/extractors.ts:322-344; shared/hosts.ts:18-24 |
| 129 | media | obsoleto | Una misma regex canónica con 10 familias (streamwish, wishfast, sfastwish, streamaly, streamis, flaswish, do7go, playmogo…) «ahora» la comparten 3 fuentes del Worker y el `/streamwish` de Deno. | Esa regex ya no existe. La lista son 4 dominios exactos: streamwish.to, embedwish.com, swishsrv.com y luluvdo.com. sfastwish, streamaly y wishfast figuran como descartados, las fuentes no clasifican hosts y Deno no tiene ruta `/streamwish` (se usa `/embed`). | shared/hosts.ts:18-28; shared/stream-hosts.ts:77; deno/handler.ts:9-53; deno/pure.ts:121 |
| 139 | media | obsoleto | Limpiar la caché afectada con `/cache-clear?key=stream:v3:kplay:ep:{slug}`. | La clave de streams actual es `stream:v5:{id}`; borrar una `v3` no tiene efecto sobre lo que se sirve. | src/routes/stremio.ts:111,128 |
| 173 | media | falso | Para integrar seriesbl.net «basta añadir una entrada a `DORAMA_SOURCES`». | No basta: hay que instanciar y exportar la fuente, añadirla a REGISTRY y declarar su prefijo en `idPrefixes` del manifest. | src/sources/dooplay/doramas.ts:24-39,251-254; src/registry.ts:48-66; src/manifest.ts:59-65 |
| 237 | media | referencia-rota | Los hosts de reto están en el regex `CHALLENGE_HOSTS_RE` de `src/lib/hosts.ts`, y para ampliar la lista se añade al regex (líneas 251-252). | Ese símbolo no existe. Es el array de dominios exactos `CHALLENGE_DOMAINS`, usado por `isChallengeHost`, en `shared/stream-hosts.ts`. | shared/stream-hosts.ts:132-137; src/lib/fetchHtml.ts:4,75 |
| 17 | baja | falso | tudorama usa WordPress + tema WStream. | El código implementa un tema propio «corvus»: el reproductor se pide con `action=corvus_get_servers`. | src/sources/dooplay/tudorama.ts:30-32,80-109 |
| 41 | baja | incompleto | La lista termina con una fila «❌ No devuelve nada» por cada sitio que no devolvió nada. | Si la fuente falló o agotó el tiempo, la fila dice «⚠️ Error o timeout». | src/services/streams.ts:266-273 |
| 49 | baja | incompleto | Los endpoints de catálogo por sitio siguen resolviendo para clientes con el manifest cacheado. | Solo para las fuentes activas: los catálogos de `kplay` y `kissasia` devuelven `{metas: []}`, porque se buscan en SOURCES. | src/services/catalog.ts:19-25; src/registry.ts:53,62,71-73 |
| 70 | baja | referencia-rota | El failover de dflix lo hace `fetchGql`. | No existe `fetchGql`; la función es `gqlFetch`, en `src/lib/gql.ts`. | src/lib/gql.ts:59; src/sources/doramasflix.ts:6 |
| 76 | baja | incompleto | El failover se dispara por red, timeout o HTTP no 2xx y recorre cada espejo uno a uno. | También se dispara si el backend devuelve `errors[]` de GraphQL, y todo comparte un presupuesto de 20 s: con menos de 1 s restante, los espejos pendientes se saltan. | src/lib/gql.ts:39-42,57-79 |
| 230 | baja | incompleto | Los extras de `/debug-extractor` son `proxyUrl`, `denoUrl`+`ipBound` y `browserRendering`. | mixdrop y dood devuelven además `mediaflowUrl`. | src/debug/extractor.ts:80-86,105-118 |
| 234 | baja | obsoleto | `/debug-all` chequea las 11 fuentes; `?n=` tiene 10 por defecto. | Chequea todas las activas, hoy 13. Además `n` está limitado a un máximo de 25, que no se indica. | src/debug/check.ts:26-28,91-94; src/registry.ts:48-73 |
| 242 | baja | incompleto | En hosts de reto se intenta directo, más un render si el secret `CF_API_TOKEN` está activo. | El orden es el inverso: primero el render y, si falla, el directo (4 s). El render exige `CF_API_TOKEN` y también `CF_ACCOUNT_ID`. | src/lib/fetchHtml.ts:79-98; src/lib/render.ts:4-8 |
| 266 | baja | contradictorio | La URL del proxy de producción se define en el dashboard, no en `wrangler.toml`, para no subirla al repo. | `wrangler.toml` versionado ya contiene la URL real de Deno Deploy en `FETCH_PROXY_URL`. La línea 204 del README también la sitúa ahí. | wrangler.toml:23 |
| 279 | baja | incompleto | `/cache-clear?all=1` limpia la caché. | Cada llamada borra como máximo 500 claves; si quedan más, devuelve `done: false` y un `cursor` para repetir con `&cursor=`. | src/index.ts:96-122 |

### 8.3 docs/FLUJOS.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 179 | alta | obsoleto | StreamWish sale como denoBase/streamwish?url=embed | Sale como denoBase/embed?url=…, solo si el embed tiene forma /e/, /embed/ o /videoembed/ y embedProbe confirma backend, y añade además un externalUrl. La ruta /streamwish ya no existe en el router Deno y daría 404. | src/lib/extractors.ts:378-384; deno/handler.ts:25-53 |
| 181 | alta | obsoleto | savefiles/streamhls: extractSavefiles() → denoBase/savefiles?code=... | extractSavefiles solo se usa en /debug-extractor. En producción pasa por la rama genérica denoBase/embed?url=… con embedProbe; la ruta /savefiles ya no existe en el router Deno. | src/debug/extractor.ts:47; src/lib/extractors.ts:378-384; deno/handler.ts:25-53 |
| 13 | media | incompleto | El router despacha a manifest, logo, debug, cache-clear, health, rutas de Stremio o 404; el nodo de la línea 23 envía siempre `/` a MANIFEST | Falta la ruta /install, y `/` redirige con 302 a /install si el Accept incluye text/html; solo los demás clientes reciben el manifest en `/`. | src/index.ts:48-53; src/routes/install.ts:21-23 |
| 28 | media | incompleto | /cache-clear solo ejecuta env.STREAM_CACHE.delete(key) | También existe ?all=1, que borra toda la caché en lotes de 500 claves con cursor (clearAllCache). | src/index.ts:67-69,100-124 |
| 104 | media | incompleto | Tras el fan-out de 18 s se pasa directamente a dedupe y filtro de decoys (también líneas 126-129) | Falta la fase común resolveStreamLinks: el fan-out solo recoge enlaces y después se extraen los embeds únicos con mapLimit 2, 6 s por embed, 8 s en total (recortados por el límite de 29 s, mínimo 1,5 s). | src/services/streams.ts:27-35,138-149,163-227 |
| 128 | media | obsoleto | makeStreamDeduper() por tarea y luego dedupe global | No hay deduper por tarea. dedupeLinks deduplica los enlaces entre fuentes antes de extraer (media por URL, embeds por host+código) y luego un único makeStreamDeduper filtra el resultado. | src/services/streams.ts:170,196; src/lib/streamLinks.ts:77-111 |
| 139 | media | contradictorio | El negativo por fuente es `v1nx` (también línea 154: cacheSet v1nx 7 d) | Se lee y se escribe `seriesmap:v3nx:{prefix}:{key}`. El documento se contradice con su línea 147, que sí dice v3nx. | src/lib/identity/seriesMatch.ts:89,97,103 |
| 160 | media | falso | Solo da reason error, sin cachear negativo, si todas las búsquedas lanzan | Basta con que falle una búsqueda y no haya un candidato con score suficiente. También se devuelve error si getMeta lanza, o si marca la lista como incompleta y no está el episodio; en ese último caso tampoco se cachea el mapa. | src/lib/identity/seriesMatch.ts:67-70,119-122,128-131 |
| 165 | media | obsoleto | La getStreams de cada fuente pasa los embeds en paralelo (límite 2) por addEmbedStreams y devuelve streams ya extraídos (también líneas 163, 176-190) | addEmbedStreams no existe. SourceBase.getStreams devuelve StreamLink[] sin extraer; la extracción la hace una sola vez por embed único el paso común resolveStreamLinks → resolveEmbed. | src/sources/base.ts:167-177; src/services/streams.ts:163-194; src/lib/extractors.ts:312 |
| 175 | media | falso | extractEmbeds cubre todas las fuentes, incluida GraphQL (dflix) y JSON | Varias fuentes sobrescriben getStreams entero y no pasan por fetchEpisodePage/extractEmbeds: dflix, pandrama, kisskh, kisskhorg, kisskhclub y onetouch. | src/sources/doramasflix.ts:243; src/sources/pandrama.ts:338; src/sources/kiss/kisskh.ts:155; src/sources/kiss/kisskhorg.ts:237; src/sources/kiss/kisskhclub.ts:306; src/sources/onetouchtv.ts:453 |
| 180 | media | incompleto | Dood: extractDood() → denoBase/mp4?url=...&r=origin | Si mediaflow está configurado (con RELAY_ENABLED) se prefiere su /proxy/stream; /mp4 de Deno es la alternativa, y sin ningún relay sale como externalUrl. | src/lib/extractors.ts:324-344 |
| 183 | media | incompleto | Cualquier otro host o fallo sale como externalUrl | Faltan ramas directas: pixeldrain (API de descarga), VOE (denoBase/embed), Google Drive (extractDriveStream) y cualquier embed con backend en Deno (ok.ru, mixdrop, morencius). Tampoco se dice que las ramas de Deno requieren RELAY_ENABLED=true. | src/lib/extractors.ts:357-386; src/lib/hosts.ts:30-32; src/services/streams.ts:168 |
| 195 | media | falso | La cascada fetchHtml sirve para conseguir el HTML de cualquier página | Varias fuentes (dlat, dplay, tudorama, pandrama) piden sus páginas con racerFetch: solo directo contra relay, sin Browser Rendering, sin proxies públicos ni detección de challenge. | src/lib/http.ts:67-110; src/sources/dooplay/doramas.ts:63-69; src/sources/dooplay/tudorama.ts:41-43; src/sources/pandrama.ts:58 |
| 210 | media | falso | El segundo racer llama a FETCH_PROXY_URL/fetch | FETCH_PROXY_URL ya debe terminar en /fetch; el código solo le añade ?url=. Configurarla sin /fetch rompe el relay. | src/lib/fetchHtml.ts:103-115; src/debug/status.ts:52-57 |
| 224 | media | obsoleto | Entre las rutas de diagnóstico hay un jar de cookies de GoPlay | No existe ninguna ruta ni código de GoPlay, y el diagrama tampoco la incluye. | src/debug/index.ts:16-26 |
| 304 | media | falso | /mp4: range relay con Referer obligatorio | El parámetro r es opcional: si falta se usa https://playmogo.com/. Además, si Deno tiene MEDIAFLOW_URL y el host no es okcdn.ru, no retransmite: responde un 302 hacia mediaflow con la contraseña en la URL. | deno/routes/mp4.ts:21-36 |
| 4 | baja | obsoleto | Revisado 2026-12-14 · manifest 1.17.5 | La versión actual del manifest es 1.20.4. | src/manifest.ts:28 |
| 14 | baja | falso | Todas las respuestas salen con CORS | No llevan CORS /logo.png, la redirección 302 a /install, la página /install ni el 400 de /debug-host sin url. | src/index.ts:35-41,49; src/routes/install.ts:139-144; src/debug/network.ts:53 |
| 19 | baja | falso | OPTIONS responde 204 + CORS | El Worker devuelve `new Response(null, { headers: CORS })` sin status, es decir 200. El 204 solo lo devuelve el servicio Deno. | src/index.ts:28-29; deno/handler.ts:19 |
| 59 | baja | obsoleto | Con otro género o sin él: fetchSourceSlice() × SOURCES → src.fetch → parseCards | No existe src.fetch: se llama a src.source.getCatalog. Con género solo participan las fuentes que tienen slug para él, y con búsqueda no se usa fetchSourceSlice, sino getCatalog({search}) directo en cada fuente. | src/services/alldoramas.ts:102,155-166,180-192,201-213 |
| 115 | baja | contradictorio | La identidad se lee de `serieinfo:v1` | La clave es `seriesinfo:v1:{videoBase}`, como dice el propio documento en las líneas 82 y 99. | src/lib/identity/seriesIdentity.ts:61,69 |
| 117 | baja | incompleto | El epSlug sale de def.toEpSlug(rawId) solo si hay prefijo de fuente | Para ids tt/tmdb también se construye un epSlug de respaldo con el primer nombre de la identidad que dé un slug válido, y se usa con buildId. | src/services/streams.ts:63-76,101 |
| 127 | baja | referencia-rota | La clase base se llama BaseSource (también líneas 68, 93, 163) | La clase se llama SourceBase; BaseSource no existe en el código. | src/sources/base.ts:67 |
| 187 | baja | referencia-rota | Existe un nodo G5 que lleva al dedupe | G5 no está definido en el diagrama (se pasa de G4 a G6), así que Mermaid pinta una caja suelta llamada G5 que no corresponde a ninguna función. | docs/FLUJOS.md:178-187 |
| 204 | baja | referencia-rota | La decisión de host con challenge usa CHALLENGE_HOSTS_RE | Esa constante no existe: se usa isChallengeHost() con la lista CHALLENGE_DOMAINS (los mismos tres hosts). | shared/stream-hosts.ts:132-137; src/lib/fetchHtml.ts:75 |
| 240 | baja | incompleto | debugCheckFor → def.getStreams(id) | Además pasa los enlaces por toEpSlug y resolveStreamLinks (20 s) para extraer los embeds; def.getStreams por sí solo devuelve enlaces sin resolver. | src/debug/check.ts:46-51 |

### 8.4 docs/ENDPOINTS.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 243 | alta | falso | En /embed, /hls y /mp4 un host fuera de la lista se rechaza | /mp4 solo valida el host inicial y luego usa redirect: follow, así que una redirección desde un CDN permitido puede llevar a cualquier host. /hls sí valida cada salto. En VOE los saltos aceptan cualquier dominio público https con la misma ruta /e/<code>. | deno/routes/mp4.ts:16-20, 47; deno/routes/hls.ts:36; deno/safeFetch.ts:21-29; deno/pure.ts:94-102 |
| 58 | media | contradictorio | El consolidado, el fan-out de /meta y /debug-all usan 12 fuentes (líneas 58, 71 y 134; el ejemplo de la 203 pone checked: 12) | El registro tiene 13 fuentes activas, como dice la propia cabecera del documento (línea 3). La cobertura devuelve checked = SOURCES.length = 13. | src/registry.ts:48-73; src/debug/check.ts:26; src/lib/identity/coverage.ts:104 |
| 70 | media | falso | /meta de tmdb:{id} resuelve la identidad canónica y hace fan-out a las 12 fuentes (el diagrama de la línea 251 también pone resolveIdentity en /meta) | getTmdbMeta solo consulta TMDB (detalle y temporadas) y genera ids tmdb:ID:S:E. No llama a resolveIdentity ni a ninguna fuente. El fan-out ocurre en /stream. | src/services/meta.ts:10; src/lib/tmdb/catalog.ts:164-227 |
| 129 | media | falso | /debug-extract trabaja sin KV ni filtros | Solo se salta la caché stream:v5: y el filtro isDecoyUrl. getStreams sigue leyendo y escribiendo KV (seriesinfo, seriesmap, epmap, tmdb, embedprobe), así que un negativo cacheado afecta al diagnóstico. | src/debug/check.ts:67; src/services/streams.ts:56, 82; src/lib/identity/seriesMatch.ts:92-103; src/lib/embedProbe.ts:20 |
| 142 | media | falso | /debug-all: concurrencia 3 y unas 100 subrequests por invocación | El tope de 3 es por fuente y las 13 fuentes corren en paralelo: hasta 39 chequeos a la vez. Con n=10 son hasta 130 episodios, más 13 catálogos y hasta 65 metas, así que la cifra de unas 100 subrequests se queda corta. | src/debug/check.ts:129-186; src/debug/helpers.ts:4 |
| 217 | media | incompleto | Cobertura con deadline de 22 s; TMDB con deadline de 12 s (líneas 187 y 290) | Los dos plazos parten de momentos distintos. El de TMDB cuenta desde el inicio de la petición, incluida la carga de catálogos (hasta 20 s), y solo impide lanzar búsquedas nuevas. El de cobertura empieza al acabar catálogos y TMDB, así que el total puede superar los 30 s. Falta el tope de 9 s por serie. | src/services/catalogAll.ts:33, 170, 294-298, 341-347, 420-428; src/lib/tmdb/catalog.ts:91-96 |
| 236 | media | falso | /mp4 es un relay de la familia Dood y r es obligatorio | r es opcional: por defecto vale https://playmogo.com/. También admite okcdn.ru, zudrama.top y hlscdn.vip. Si Deno tiene MEDIAFLOW_URL, responde 302 a mediaflow en vez de relayar, salvo para okcdn.ru. | deno/routes/mp4.ts:21-36; shared/hosts.ts:65-74 |
| 242 | media | falso | Las allowlists de /embed, /hls y /mp4 están en shared/hosts.ts | Para /embed, shared/hosts.ts solo tiene StreamWish y Mixdrop. Los hosts de savefiles/streamhls, ok.ru, VOE y Morencius están como regex en embedRouteFor, en deno/pure.ts. | deno/pure.ts:120-129; shared/hosts.ts:18-35 |
| 255 | media | obsoleto | resolveEpisodeIds usa la clave seriesmap:v1:{prefix}:{key} | La clave es seriesmap:v2:, como dice la línea 220, y la negativa es seriesmap:v3nx:. | src/lib/identity/seriesMatch.ts:87-89 |
| 257 | media | obsoleto | En el flujo, def.getStreams(id) de cada fuente resuelve los embeds y después solo queda deduplicar y añadir filas | Las fuentes devuelven enlaces (StreamLink). Los embeds se deduplican primero y se extraen una sola vez en un paso común, resolveStreamLinks → resolveEmbed. | src/services/streams.ts:103, 143-147, 163-227 |
| 272 | media | referencia-rota | cacheGet/cacheSet están en src/lib/hosts.ts | Están en src/lib/cache.ts. hosts.ts no contiene funciones de caché. | src/lib/cache.ts:10, 32; src/lib/hosts.ts:1-47 |
| 285 | media | incompleto | Resolución entre fuentes: 8 s en total; fan-out de streams: 18 s | La resolución sube a 10 s si no hay slug canónico de respaldo y a 9 s por serie en la cobertura del catálogo. Los 18 s solo cubren la recogida de enlaces: falta la extracción común (8 s, 6 s por embed, mínimo 1,5 s) y el límite global de 29 s. | src/services/streams.ts:27-35, 89, 139-142; src/services/catalogAll.ts:298 |
| 3 | baja | obsoleto | Manifest 1.18.3 | La versión actual del manifest es 1.20.4. | src/manifest.ts:28 |
| 11 | baja | falso | Toda respuesta del Worker pasa por json() y lleva cabeceras CORS; todos los endpoints de diagnóstico devuelven JSON (línea 106) | /logo.png, /install y la redirección 302 de / no usan json() ni llevan CORS. El 404 general es texto con cabeceras CORS. /debug-host sin url responde texto plano 400 sin CORS. | src/index.ts:35-41, 48-50, 93; src/routes/install.ts:139-144; src/debug/network.ts:53 |
| 14 | baja | contradictorio | El servicio Deno atiende hosts IP-bound: savefiles, StreamWish y Dood | Dood no es IP-bound: su MP4 solo exige Referer, como dice la línea 236. Además el servicio cubre VOE, ok.ru, Morencius y Mixdrop. | src/lib/extractors.ts:112-113; shared/hosts.ts:61-64; deno/pure.ts:120-129 |
| 14 | baja | incompleto | El Worker nunca llama al servicio Deno directamente para video, solo pasa la URL al cliente | Para los embeds genéricos el Worker sí llama a /embed?...&probe=1 (timeout 5 s, resultado en KV embedprobe:v1:{host}) antes de ofrecer el stream. No descarga video. | src/lib/embedProbe.ts:17-34; src/lib/extractors.ts:378-381 |
| 59 | baja | incompleto | tmdb-doramas descarta lo que no puntúe ≥ 0,5 | También se aceptan fichas con score menor si el match es por resultado casi único (matchVia = single). | src/lib/tmdb/match.ts:194-196, 356-361 |
| 72 | baja | falso | tt{imdb} da una ficha ligera vía IMDb | No se consulta IMDb: la ficha sale de TMDB (/find y /tv), con Cinemeta como respaldo. | src/lib/identity/imdb.ts:74-143, 212-252 |
| 87 | baja | incompleto | Se añade una fila por cada fuente que devolvió 0 streams | La fila depende del número de enlaces que dio la fuente, contado antes de extraer, deduplicar y filtrar señuelos. Una fuente con enlaces que acaban en 0 streams no tiene fila. Tampoco la tiene una fuente no consultada por falta de id. | src/services/streams.ts:102, 129-135, 215, 266-268; src/routes/stremio.ts:116-124 |
| 141 | baja | falso | Cada fila de /debug-all trae sample (título → externalUrl → hostname) y tipo | sample es un array con un objeto {servidor, tipo, name, url} por stream, y tipo va dentro de cada elemento. La fila lleva tipos, un recuento hls/mp4/external. Las filas con error o sin episodios no traen sample. | src/debug/helpers.ts:66-87; src/debug/check.ts:188-197 |
| 170 | baja | incompleto | /debug-extractor devuelve streamUrl y los extras proxyUrl, denoUrl e ipBound | Faltan mediaflowUrl (mixdrop y dood) y browserRendering (dood). Los extras dependen de la familia: savefiles no devuelve ninguno y mixdrop solo mediaflowUrl. | src/debug/extractor.ts:47, 56-62, 80-87, 105-118 |
| 185 | baja | incompleto | El negativo de tmdb:find:v2: dura 24 h | Dura 1 h si durante la búsqueda se descartó algún candidato con 404. | src/lib/tmdb/match.ts:392-395; src/lib/tmdb/client.ts:17-19 |
| 218 | baja | incompleto | tmdb=<id> cubre una sola serie, sin indicar otro formato de respuesta | La respuesta cambia de forma: modo es cover-tmdb y series es un objeto (o null), no un array. No trae unmatched ni los campos cover*. | src/services/catalogAll.ts:389-403 |
| 234 | baja | incompleto | /embed decide entre VOE, StreamWish, savefiles, mixdrop y morencius | Falta ok.ru (/videoembed/<id>), que tiene backend propio. | deno/pure.ts:112-129; deno/routes/embed.ts:24 |
| 235 | baja | falso | /hls reintenta con UA Chrome si el móvil recibe 403 | Reintenta ante cualquier respuesta no correcta, no solo 403. | deno/routes/hls.ts:42-46 |
| 273 | baja | incompleto | Las claves siguen ns:vN:..., se invalida por caducidad o con ?key=, y no hay estado a nivel de módulo | La clave de catálogo no lleva versión (catalog:{id}:{search}:{genre}:{skip}). También existe /cache-clear?all=1, descrito en la línea 93. onetouchtv.ts guarda una CryptoKey en una variable de módulo, de tamaño fijo. | src/routes/stremio.ts:39-41; src/index.ts:67-69; src/sources/onetouchtv.ts:14 |

### 8.5 docs/SERVIDORES.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 9 | media | falso | VOE se resuelve con decodeVoe (Worker) → handleVoe (Deno). | El Worker no decodifica VOE: solo construye la URL /embed. Deno decodifica con decodeVoePayload (deno/pure.ts). decodeVoe solo se alcanza desde findMediaUrl, que usa el diagnóstico de src/debug/network.ts. | src/lib/extractors.ts:364-367 y 269-276; deno/routes/voe.ts:36; src/debug/network.ts:44 |
| 13 | media | obsoleto | luluvdo.com se sirve por las rutas `/streamwish` + `/hls` de Deno. | La ruta /streamwish no existe en el router y daría 404. La entrada es /embed?url=, que delega en handleStreamwish; los segmentos van por /hls. | deno/handler.ts:9 y 25-53; deno/routes/embed.ts:23 |
| 14 | media | falso | Mixdrop se ejecuta en «Worker (mediaflow) + Deno» con el flujo extractMixdrop → handleMixdrop (también línea 15 para m1xdrop.bz) y requiere MEDIAFLOW_URL. | El Worker no usa mediaflow ni extractMixdrop para servir mixdrop: apunta a /embed de Deno, que redirige a mediaflow. extractMixdrop solo se usa en /debug-extractor. La MEDIAFLOW_URL necesaria es la del servicio Deno; definirla solo en el Worker da 502 en mixdrop. También hace falta RELAY_ENABLED=true. | src/lib/extractors.ts:378-384; deno/routes/mixdrop.ts:5-12; src/debug/extractor.ts:74-87; deno/handler.ts:21-23 |
| 20 | media | falso | do7go.com (y playmogo.com, línea 21) usan fetchHtml con Browser Rendering como último recurso, y falta validar en producción con Deno. | Para estos hosts fetchHtml usa una vía propia: Browser Rendering primero, si está configurado, y después un directo de 4 s. Nunca pasa por el proxy de Deno. Deno solo interviene en /mp4, una vez que extractDood ha obtenido la URL final. | src/lib/fetchHtml.ts:75-101; shared/stream-hosts.ts:132; src/lib/extractors.ts:324-343 |
| 22 | media | obsoleto | Los dominios admitidos son `dsvplay.*`, `streamhls.*` (línea 24) y `hexload.*` (línea 26). | No hay comodines de TLD: solo se tratan dsvplay.com, streamhls.to y hexload.com. Otro TLD sale como enlace externo. | shared/stream-hosts.ts:49, 56 y 60; deno/pure.ts:122; src/lib/extractors.ts:351 |
| 23 | media | falso | `savefiles.com/<código>` sale por Deno como camino primario; queda «confirmar que sale de Deno». | El Worker solo envía a Deno rutas /e/, /embed/ o /videoembed/. `savefiles.com/<código>` y `savefiles.com/embed-<código>.html` (la forma de todas las filas de la muestra) no cumplen isEmbedShape y salen siempre como externalUrl, aunque el relay esté activo. Solo `/e/<código>` llega a Deno. | src/lib/hosts.ts:41-47; src/lib/extractors.ts:378-386; docs/PRUEBA-STREAMS.md:558-567 |
| 7 | baja | incompleto | La tabla tiene una fila por URL/dominio de servidor. | Faltan hosts registrados en el código: mixdrop.co (validado y en la allowlist), pixeldrain.com (con resolución directa en el Worker) y filemoon.sx (pendiente, sin backend en embedRouteFor). | shared/hosts.ts:31; shared/stream-hosts.ts:43, 61 y 63; src/lib/extractors.ts:357-362; deno/pure.ts:112-131 |
| 9 | baja | referencia-rota | Números de línea citados: extractors.ts decodeVoe 219, extractStreamwish 191, extractMixdrop 173, extractDood 129, extractSavefiles 88, extractHexload 50, extractMp4upload 28; voe.ts:8, streamwish.ts:46, hls.ts:6, savefiles.ts:43, morencius.ts:7. | Están desplazados. En extractors.ts: decodeVoe 204, extractStreamwish 176, extractMixdrop 158, extractDood 114, extractSavefiles 73, extractHexload 35, extractMp4upload 13. En deno/routes: voe.ts:9, streamwish.ts:48, hls.ts:10, savefiles.ts:44, morencius.ts:8. | src/lib/extractors.ts:13, 35, 73, 114, 158, 176 y 204; deno/routes/voe.ts:9; deno/routes/streamwish.ts:48; deno/routes/hls.ts:10; deno/routes/savefiles.ts:44; deno/routes/morencius.ts:8 |

### 8.6 docs/CACHE.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 3 | media | incompleto | Es el inventario de todo lo que se persiste en env.STREAM_CACHE | Falta la clave `embedprobe:v1:{host}`: guarda 1 o 0 según si el /embed de Deno tiene backend para ese host. TTL de 24 h si responde 200 y de 1 h si responde 404 o 410; otros códigos, timeout o error de red no se cachean. La escribe embedProbe, llamado desde resolveEmbed. | src/lib/embedProbe.ts:17-34; src/lib/extractors.ts:380 |
| 123 | media | falso | La fuente kisskhclub (claves kc:content y kc:slug) está desactivada | kisskhClubSource está en el registro con enabled: true, así que participa en catálogo y streams y escribe esas claves. Solo están desactivadas kplay y kissasia. | src/registry.ts:64 (desactivadas: 53 y 62); src/sources/kiss/kisskhclub.ts:185-190 |
| 165 | media | falso | `/catalog-all-tmdb-result?cover=0` muestra la cobertura en KV sin gastar red, y `/catalog-all-tmdb?budget=0` hace lo mismo con tmdb:find:v2 | Ambas rutas descargan siempre el catálogo de cada fuente (getCatalog directo, sin caché de catálogo). Además, cover=0 solo anula el cálculo de cobertura: sin `budget=0` sigue haciendo hasta 60 búsquedas TMDB. Con `?tmdb=<id>` se ignora cover y se calcula en red si falta la clave. | src/services/catalogAll.ts:36, 70-78, 252-257, 391-393, 405-428 |
| 4 | baja | obsoleto | Revisado con manifest 1.17.5 | La versión actual del manifest es 1.20.4. | src/manifest.ts:28 |
| 22 | baja | contradictorio | Convención: las claves tienen formato `ns:vN:...` y la negativa se distingue por el infijo `nx` | `catalog:`, `ka:*` y `kc:*` no llevan versión. Solo seriesmap y epmap usan `nx`; tmdb:find, tmdb:series, imdb:v4 y pandrama:fanout guardan el negativo en la misma clave, como valor especial. | src/routes/stremio.ts:39; src/sources/kiss/kisskhclub.ts:10-11; src/sources/kiss/kissasia.ts:17-20; src/lib/tmdb/match.ts:394; src/lib/tmdb/client.ts:185; src/lib/identity/imdb.ts:198-203; src/sources/pandrama.ts:179-184 |
| 27 | baja | falso | No hay estado en memoria a nivel de módulo | onetouchtv.ts conserva a nivel de módulo la CryptoKey importada (`let cachedKey`). Es un único valor, no un Map que crezca, pero la afirmación absoluta no se cumple. | src/sources/onetouchtv.ts:14-27 |
| 55 | baja | incompleto | seriesinfo:v1 guarda `{ seriesId, name, year?, imdbId?, tmdbId? }` | También guarda `names?`: los nombres de TMDB, incluidos los alternativos, que resolveIdentity usa para buscar en las demás fuentes. | src/lib/identity/seriesIdentity.ts:36-44, 231-238, 156 |
| 69 | baja | obsoleto | Ejemplo de epmap:v1:dsub con valores `light-shop-1x1`, `light-shop-1x2`... | En dsub los slugs de episodio salen de URLs que contienen "capitulo" (p. ej. `2026/10/serie-capitulo-N`), así que el código actual no puede guardar valores `light-shop-1xN` para ese sitio. | src/sources/doramasub.ts:214-222, 248-256, 340-348 |
| 99 | baja | obsoleto | Ejemplo de tmdb:cover:v1 con `checked: 12` y 12 fuentes | `checked` es SOURCES.length, que ahora es 13; al ejemplo le falta `dexpress`. | src/registry.ts:51-73; src/lib/identity/coverage.ts:85-106 |
| 105 | baja | incompleto | Campos de ImdbSeriesInfo en imdb:v4: imdbId, tmdbId, name, originalName, poster, background, description, year, cinemetaVideos? | Falta `names?`: nombre en inglés, español, original y alternativos, que se guarda cuando la ficha viene de TMDB. | src/lib/identity/imdb.ts:47-62, 115-133 |

### 8.7 docs/CONFIG.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 3 | alta | falso | El proyecto no incluye ningún dato de infraestructura personal; toda la configuración privada vive en ficheros locales y el wrangler.toml versionado «es una plantilla» (línea 26). El checklist (líneas 68-69) pide que no haya URLs de despliegues reales ni ids de namespace. | El wrangler.toml versionado lleva la URL real del proxy de Deno y un id de namespace KV con formato real. No es una plantilla e incumple el propio checklist del documento. | wrangler.toml:23, wrangler.toml:57 |
| 13 | media | incompleto | Las variables a rellenar en .dev.vars son TMDB_KEY, CF_ACCOUNT_ID y CF_API_TOKEN; como secretos de producción solo se citan CF_API_TOKEN y TMDB_KEY (líneas 56-57). | El Worker lee además FETCH_PROXY_URL, MEDIAFLOW_URL, MEDIAFLOW_API_PASSWORD y RELAY_ENABLED, todas presentes en .dev.vars.example. MEDIAFLOW_URL y MEDIAFLOW_API_PASSWORD no se mencionan en todo CONFIG.md. Tampoco se dice que el servicio Deno lee las suyas propias, que mixdrop necesita. | src/lib/types.ts:6-17; src/lib/mediaflow.ts:10-18; deno/routes/mixdrop.ts:7-10; deno/routes/mp4.ts:26-30 |
| 33 | media | incompleto | RELAY_ENABLED figura en la tabla de campos de wrangler.toml que hay que ajustar. | wrangler.toml no contiene RELAY_ENABLED, ni siquiera comentado: [vars] solo define TMDB_KEY, FETCH_PROXY_URL y CF_ACCOUNT_ID. Hay que añadirlo, no ajustarlo. | wrangler.toml:16-38 |
| 36 | media | incompleto | El account id se puede sobreescribir por entorno con `CLOUDFLARE_ACCOUNT_ID` al usar wrangler, como alternativa al campo CF_ACCOUNT_ID. | El código solo lee env.CF_ACCOUNT_ID, nunca CLOUDFLARE_ACCOUNT_ID. Browser Rendering sigue desactivado si CF_ACCOUNT_ID queda vacío, y el documento no lo advierte. | src/lib/render.ts:4-8 y 23-25; src/lib/types.ts:16 |
| 41 | media | obsoleto | El proxy de Deno solo es necesario si la fuente `latanime.org` bloquea el egreso de Cloudflare. | latanime.org no es una fuente del addon. FETCH_PROXY_URL se usa en paralelo con el fetch directo para el HTML de las fuentes, y de ella sale también la base de los relays /embed, /mp4 y /hls. Sin ella no hay relay de Deno aunque RELAY_ENABLED=true. | src/lib/fetchHtml.ts:103-121; src/lib/http.ts:77-107; src/lib/hosts.ts:14-32 |

### 8.8 .dev.vars.example

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 35 | media | obsoleto | El proxy existe porque la fuente latanime.org bloquea a los Workers; sin él todo funciona salvo la fuente latanime. | No existe la fuente latanime. Sin FETCH_PROXY_URL todas las fuentes pierden la vía de Deno para el HTML, y además denoBase queda vacío, así que VOE, StreamWish y demás embeds del relay salen como externalUrl. | src/lib/hosts.ts:14-32; src/lib/fetchHtml.ts:103-121; src/lib/extractors.ts:365 y 378; src/debug/status.ts:124-125 |
| 44 | media | falso | MEDIAFLOW_URL da al Worker proxy de MP4 (Dood), extractores adicionales (mixdrop) y fallback HLS. | En el camino de streams el Worker solo usa mediaflow para relayar el MP4 de Dood. Mixdrop va a /embed de Deno, que usa la MEDIAFLOW_URL definida en Deno y responde 502 si falta. No hay ningún fallback HLS por mediaflow. En el Worker, mediaflowExtractorUrl solo se usa en /debug-extractor. | src/lib/extractors.ts:334-343 y 378-384; deno/routes/mixdrop.ts:5-12; src/debug/extractor.ts:76-87 |
| 12 | baja | falso | Sin TMDB_KEY el addon sigue funcionando con metadatos de IMDb. | Sin clave, las fichas de las fuentes usan los datos del propio sitio (fetchTmdb devuelve null). El respaldo para ids tt es Cinemeta. El catálogo «Doramas (TMDB)» sale vacío y las fichas tmdb: devuelven null. | src/lib/tmdb/legacy.ts:7; src/lib/tmdb/catalog.ts:153-170; src/lib/identity/imdb.ts:141-152 |

### 8.9 deno/README.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 25 | alta | contradictorio | `devcorp.me` está en el allowlist de `/fetch`. | `/fetch` no tiene allowlist activa: devcorp.me solo aparece en el código comentado. Contradice la línea 14 del mismo README. | deno/routes/fetch.ts:13-17 |
| 15 | media | incompleto | `/embed` elige entre VOE, StreamWish, savefiles, mixdrop y morencius. | Falta ok.ru: embedRouteFor devuelve `okru` para ok.ru/videoembed/<id> y handleOkru redirige a `/mp4`. | deno/pure.ts:112,123-125; deno/routes/embed.ts:24 |
| 16 | media | incompleto | `/mp4` es el relay de MP4 de la familia Dood. | También sirve ok.ru (okcdn.ru), kisskh.org (zudrama.top) y kisskh.club (hlscdn.vip). Con MEDIAFLOW_URL no relaya: redirige 302 a mediaflow, salvo okcdn.ru. | shared/hosts.ts:65-74; deno/routes/mp4.ts:23-36 |
| 17 | media | incompleto | CDNs permitidos en `/hls`: savefiles.com, streamhls.to y premilkyway.com. | Son nueve: además devcorp.me, cdn-tnmr.org, okcdn.ru, acek-cdn.com, sooplive.com y latencywriter-uplink.com. | shared/hosts.ts:38-54 |
| 33 | media | contradictorio | Desplegar sin variables de entorno. | Sin RELAY_ENABLED=true, `/embed`, `/mp4` y `/hls` responden 503. Mixdrop necesita además MEDIAFLOW_URL (y MEDIAFLOW_API_PASSWORD si hay contraseña), que el README no menciona. Contradice las líneas 47-54. | deno/fetch.ts:32; deno/handler.ts:21-23; deno/routes/mixdrop.ts:7-10; deno/routes/mp4.ts:26-30 |
| 44 | media | obsoleto | Alternativa: pegar `fetch.ts` en un playground de Deno Deploy, sin repo. | fetch.ts ya no es autónomo: importa ./handler.ts, que arrastra deno/routes, deno/shared y ../shared. Pegado solo no arranca. | deno/fetch.ts:26; deno/handler.ts:3-7; deno/pure.ts:1-2 |
| 10 | baja | falso | Todas las rutas responden con CORS `*`. | Las redirecciones 302 (mixdrop, ok.ru y `/mp4` hacia mediaflow) usan Response.redirect, sin esa cabecera. | deno/routes/mixdrop.ts:11; deno/routes/okru.ts:24-27; deno/routes/mp4.ts:35 |
| 21 | baja | incompleto | Tags de log: [req], [fetch], [savefiles], [streamwish], [hls]; timeouts de 11–15 s por fetch. | También existen [embed], [mp4], [mixdrop], [voe], [okru] y [morencius]. El fetch de `/mp4` no lleva timeout, a propósito. | deno/routes/embed.ts:15,21; deno/routes/mp4.ts:6-8,47,61; deno/routes/mixdrop.ts:9; deno/routes/voe.ts:31; deno/routes/okru.ts:23; deno/routes/morencius.ts:47 |
| 41 | baja | contradictorio | No escribir `FETCH_PROXY_URL` en el `wrangler.toml` versionado. | El wrangler.toml versionado lleva la URL de producción, y su comentario indica ponerla ahí. | wrangler.toml:18-23 |

### 8.10 ERRORES.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 121 | alta | incompleto | Pendiente en `/fetch`: sigue redirecciones sin revalidar (junto a `/mp4` y las páginas de Morencius y savefiles). | En `/fetch` el problema es mayor: no valida ni la URL inicial, porque su allowlist está comentada. Ninguna entrada de ERRORES.md registra que es un proxy abierto. También falta la página de ok.ru, que sigue redirecciones sin validar. | deno/routes/fetch.ts:13-29; deno/routes/okru.ts:11-14 |
| 53 | media | referencia-rota | Rutas de archivo citadas: `src/resolve.ts` (53), `deno/fetch.ts` para allowlists y /mp4 (56, 84, 87, 112, 119), `src/alldoramas.ts` (78), `src/lib/utils.ts` (81), `src/lib/dooplay.ts` (131) y la ruta `/streamwish` (40, 119). | El código se movió: src/services/catalog.ts, shared/hosts.ts y deno/routes/*.ts, src/registry.ts (tamaño `page`), src/lib/html.ts y src/sources/dooplay/parser.ts. `/streamwish` ya no es ruta: se entra por `/embed`. | src/services/catalog.ts:19-21; shared/hosts.ts:38-78; src/registry.ts:63; src/lib/html.ts:3-15; src/sources/dooplay/parser.ts:33; deno/handler.ts:25-53 |
| 87 | media | obsoleto | E-09: `www.blogger.com` está fuera de la allowlist de `/fetch`; el Worker pide el feed directo y `fetchHtml` no tiene plan B si el egress falla. | La allowlist de `/fetch` está comentada, así que Blogger no se bloquea. Además fetchHtml lanza a la vez el directo y el proxy Deno, con Browser Rendering y proxies públicos detrás. | deno/routes/fetch.ts:13-17; src/lib/fetchHtml.ts:103-123,135-168; src/sources/kiss/kisskhorg.ts:123 |
| 112 | media | obsoleto | Propuesta: añadir `dramasub\.top` a la allowlist de `/hls` (y en E-19, línea 125, usar `zudrama\.[a-z]+`). | El bloqueo sigue vigente, pero las allowlists ya no son regex sino listas de dominios exactos. El comodín de TLD de E-19 contradice la decisión del 25/12/2026. | shared/hosts.ts:7-15,38-54,65-74 |
| 103 | baja | obsoleto | `src/manifest.ts:28` → `1.18.0`. | La versión del manifest es 1.20.4 (package.json sigue en 1.10.0, como dice). | src/manifest.ts:28; package.json:3 |
| 104 | baja | obsoleto | Hay 12 fuentes activas de 15 registradas y `README.md` no refleja `korg:`. | Hay 13 activas de 15 (kplay y kissasia desactivadas), y README.md ya lista `korg:`. | src/registry.ts:51-65; README.md:23 |
| 119 | baja | contradictorio | `/hls`, `/mp4` y el host de `/streamwish` usan `famRe`. | famRe ya no existe; se comparan dominios exactos con hostIn. El propio documento lo dice tres líneas después (122), así que ambos puntos se contradicen en presente. | shared/hosts.ts:12-15,26-28,56-58,76-78 |
| 125 | baja | referencia-rota | `isZudrama` cablea `.top` en `kisskhorg.ts`. | El símbolo isZudrama no existe; el `.top` literal sigue, pero como regex en línea dentro de getStreams. | src/sources/kiss/kisskhorg.ts:300 |
| 137 | baja | obsoleto | El intento con el primer blog ID pasa primero por `/fetch`, que devuelve 403 (E-09). | fetchHtml lanza directo y `/fetch` en paralelo, y `/fetch` no filtra hosts, así que no devuelve ese 403. Lo que sigue siendo cierto es el orden de los blog IDs. | src/lib/fetchHtml.ts:104-123; deno/routes/fetch.ts:13-17; src/sources/kiss/kisskhorg.ts:11-15 |
| 146 | baja | obsoleto | `npm test` son 22 archivos y 104 tests en `main`. | El repositorio tiene 69 archivos *.test.ts y 491 tests (478 pasan y 13 se omiten). | tests/ (git ls-files 'tests/*.test.ts' = 69) |

### 8.11 DECISIONES.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 15 | media | obsoleto | Como `/embed/<código>` tiene forma de embed, la sonda de byse puede responder 200 y aparecer una fila de stream de primeload que falla. | primeload.co está como `descartado`: resolveEmbed devuelve solo externalUrl antes de llegar a la sonda, y embedRouteFor no tiene backend para él (404). Esa fila no puede aparecer. | src/lib/extractors.ts:319; shared/stream-hosts.ts:79; deno/pure.ts:112-131 |
| 36 | media | obsoleto | Pendiente que `src/sources/pandrama.ts` (~475-482) pase por `embedProbe`. | Ya está resuelto: pandrama solo devuelve enlaces y el paso común resolveEmbed llama a embedProbe. El archivo termina en la línea 454, así que las líneas citadas no existen. | src/sources/pandrama.ts:428-450; src/lib/extractors.ts:378-383 |
| 40 | media | contradictorio | `luluvdo.com` y `lulu.st` siguen activos. | Solo luluvdo.com sigue activo. lulu.st está `descartado` y fuera de la allowlist del relay. Contradice docs/DECISIONES.md:132, que lo da por retirado, y no está marcado como sustituido. | shared/stream-hosts.ts:77; shared/hosts.ts:18-24 |

### 8.12 docs/DECISIONES.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 117 | alta | incompleto | `shared/hosts.ts` es la barrera contra abuso del servicio Deno (nuestra IP pidiendo URLs ajenas). | Solo protege las rutas de media. `/fetch` no la consulta y tiene su propia allowlist comentada: acepta cualquier URL y sigue activa aunque RELAY_ENABLED esté apagado. | deno/routes/fetch.ts:13-29; deno/handler.ts:9,41-45 |
| 88 | media | obsoleto | Pendiente: `DOOD_HOSTS_RE` y `HOST_FAMILY_RE` siguen sin anclar; `famRe` vive en `shared/hosts.ts` y `deno/pure.ts` la reexporta (línea 83). | Ninguno de los tres existe ya en el código. Entradas posteriores (106, 130, 143) lo cuentan, pero esta no está marcada como sustituida y sigue diciendo «pendiente». | shared/hosts.ts:11-15; shared/stream-hosts.ts:111-128; src/sources/doramaexpress.ts:68-84; deno/pure.ts:1-3 |
| 100 | media | obsoleto | `addEmbedStreams` devuelve `externalUrl` para los hosts `external`; cubre byse, lulustream, primeload y vk. | addEmbedStreams no existe: lo hace resolveEmbed. La lista también incluye ahora streamtape/tapecontent y los dominios abandonados de StreamWish (lulu.st, sfastwish, streamaly, wishfast). | src/lib/extractors.ts:312-319; shared/stream-hosts.ts:76-81 |
| 110 | media | obsoleto | El patrón de la familia `dood` es `^dood(?:stream)?\.<tld>$`; `pandrama.ts` usa `isDoodHost` (línea 108). | No hay patrón: son dominios exactos (dood.la, dood.wf, doodstream.com) y dood.xyz se rechaza. pandrama.ts no usa isDoodHost; lo usan extractors.ts, streamLinks.ts y debug/extractor.ts. La entrada no está marcada como sustituida por la de la línea 128. | shared/stream-hosts.ts:47; tests/lib/streamHosts.test.ts:39; src/lib/streamLinks.ts:38; src/sources/pandrama.ts:1-8 |
| 130 | media | incompleto | El relay y la política del Worker solo aceptan dominios concretos y sus subdominios. | Hay excepciones. En el Worker, mp4upload, hexload y pixeldrain se detectan con `embed.includes(...)` sobre la URL completa. En Deno, los saltos de página de VOE aceptan cualquier dominio público con la ruta /e/<code>. | src/lib/extractors.ts:346-357; deno/pure.ts:94-102 |
| 31 | baja | falso | CLAUDE.md también prohíbe la evasión de controles anti-bot. | CLAUDE.md descarta el navegador headless y puppeteer, pero no contiene ninguna regla sobre evasión anti-bot. | CLAUDE.md:172-180 (sin coincidencias de «anti-bot» ni «evasión» en todo el archivo) |
| 64 | baja | falso | Se eliminó GoPlay de la documentación, incluido `docs/FLUJOS.md`. | docs/FLUJOS.md todavía anuncia el «jar de cookies de GoPlay» entre las rutas de diagnóstico. | docs/FLUJOS.md:224-225 |
| 118 | baja | falso | La política del Worker decide resolver, mostrar como `externalUrl` o descartar. | No hay resultado «descartar»: los veredictos son resolve/external/unknown, y un host `descartado` se muestra como externalUrl. | shared/stream-hosts.ts:84,107; src/lib/extractors.ts:319 |

### 8.13 docs/LISTA-CAMBIOS-FORK.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 14 | media | referencia-rota | Todo lo de esta lista son commits del fork hasta `671bf817`; `8c65a684` está «incluido arriba como 24» (22) y la decisión 1 «afecta a 28–41» (46). | La lista numerada ya no está en el documento: solo quedan los 16 commits posteriores a 671bf817, los excluidos y las decisiones. Los números 24 y 28–41 no apuntan a nada. | docs/LISTA-CAMBIOS-FORK.md:18-49 (documento completo) |
| 46 | media | falso | StreamWish/Lulu: relay por Deno primero; el Worker solo como fallback. | No hay fallback en el Worker: si Deno no responde o el relay está apagado, el embed sale como externalUrl. extractStreamwish solo lo usa `/debug-extractor`. | src/lib/extractors.ts:376-386; src/debug/extractor.ts:54 |

### 8.14 docs/PRUEBA-STREAMS.md

| Línea | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| 1 | media | incompleto | Prueba de «todas las fuentes». | Hay 13 fuentes activas y el volcado solo tiene filas de 11: falta doramaexpress (añadida después, en cc7f342) y dplay no aparece, sin que se explique que no dio filas. | src/registry.ts:51-65; git log -S doramaExpressSource -- src/registry.ts (cc7f342) |
| 3 | media | contradictorio | 511 filas, 71 grupos. | El documento contiene 477 filas y 69 grupos (el resumen también suma 477 y 69). Los commits 20a5fed y 4f56198 retiraron dos grupos sin actualizar la cabecera. Las filas cubren 100 episodios distintos; los 120 «probados» no se pueden contrastar porque los que dieron 0 streams no figuran. | docs/PRUEBA-STREAMS.md:3, docs/PRUEBA-STREAMS.md:12-82; git show 4f56198 -- docs/PRUEBA-STREAMS.md (retira pandrama.vip, 17 filas) |
| 7 | media | obsoleto | Solo hls y mp4 cuentan como reproducibles, y así se cuentan las filas `localhost → <host>`. | 147 de esas filas apuntan a /embed de hosts sin backend en Deno (bysekoze, vk.com, bysesukior, goofy-banana, bysevepoin, mega, dwish, abyssplayer, primeload, streamtape, minochinos, dzen, d.tube, hgcloud, vkvideo, callistanise, ghbrisk, embedorigin, sbplay2): /embed responde 404. Hoy el Worker los deja solo como externalUrl, por estar descartados o por embedProbe. La fila de hls11.cdnvideo11.shop daría 403 en /hls. | deno/pure.ts:112-131, deno/routes/embed.ts:13-17, src/lib/extractors.ts:319, src/lib/extractors.ts:378-384, shared/stream-hosts.ts:76-81, shared/hosts.ts:38-54, deno/routes/hls.ts:18-21 |
| 8 | media | obsoleto | Las filas localhost pasan por Deno arrancado con `deno run -A deno/fetch.ts`. | Ese comando ya no basta: sin RELAY_ENABLED=true en Deno, /embed, /mp4 y /hls responden 503, y sin la misma variable en el Worker no se generan filas localhost (salen como externalUrl). | deno/fetch.ts:32, deno/handler.ts:21-23, src/lib/hosts.ts:23-32, src/services/streams.ts:168 |
| 14 | baja | obsoleto | El grupo ok (ok.ru) es íntegramente external (32). | Con el relay activo, los ok.ru/videoembed/<id> (19 filas, de dlat y yandi) dan ahora un MP4 directo por Deno además del externo. Solo los ok.ru/video/<id> de dsub (13) siguen siendo únicamente externos. | src/lib/extractors.ts:378-384, src/lib/hosts.ts:41-47, deno/pure.ts:123-125, shared/stream-hosts.ts:72 |

### 8.15 Comentarios del código

| Archivo | Gravedad | Tipo | Qué dice | Qué hace el código | Evidencia |
|---|---|---|---|---|---|
| deno/routes/fetch.ts:13 | alta | falso | «Allowlist: doramaslat.com, doramedplay.net, …»: el comentario presenta una lista de dominios permitidos. | La comprobación está comentada: /fetch pide cualquier URL válida, sin filtrar host ni protocolo. deno/fetch.ts:6-7 sí lo advierte, este comentario no. | deno/routes/fetch.ts:14-20, deno/handler.ts:41-45 |
| deno/fetch.ts:14 | media | obsoleto | /hls usa el referer de streamhls y su allowlist se limita a los CDN de savefiles/streamhls. | Usa el referer del parámetro r (streamhls solo por defecto), y la allowlist incluye además premilkyway, devcorp, cdn-tnmr, okcdn, acek-cdn, sooplive y latencywriter-uplink. | shared/hosts.ts:38-54, deno/routes/hls.ts:24-27 |
| deno/routes/savefiles.ts:1 | media | referencia-rota | Documenta la ruta GET /savefiles?code=… (también en la línea 43). | El router no tiene /savefiles (daría 404): se llega por /embed?url=<embed>. | deno/handler.ts:25-53, deno/routes/embed.ts:26-30 |
| deno/routes/streamwish.ts:1 | media | referencia-rota | Documenta la ruta GET /streamwish?url=<embed> (también en la línea 46). | El router no tiene /streamwish (daría 404): se llega por /embed?url=<embed>. | deno/handler.ts:25-53, deno/routes/embed.ts:23 |
| deno/routes/voe.ts:1 | media | referencia-rota | Documenta la ruta GET /voe?url=<embed> (también en la línea 6). | El router no tiene /voe (daría 404): se llega por /embed?url=<embed>. | deno/handler.ts:25-53, deno/routes/embed.ts:31 |
| src/lib/extractors.ts:126 | media | falso | Para la página /e/ de Dood, fetchHtml va directo → proxy Deno → Browser Rendering. | dsvplay, do7go y playmogo son hosts de reto: se intenta Browser Rendering (si está configurado) y luego directo con 4 s, sin proxy Deno. En el resto, directo y proxy compiten en paralelo. | src/lib/fetchHtml.ts:75-101, src/lib/fetchHtml.ts:103-123, shared/stream-hosts.ts:132 |
| src/lib/identity/imdb.ts:6 | media | referencia-rota | La capa traduce tt a ids internos buscando en las fuentes; el consumidor llama a resolveImdb() y a imdbToInternal(). | Esas funciones no existen. El módulo solo obtiene la ficha y la meta (getImdbSeries, getMetaFromImdb); la búsqueda en las fuentes la hacen resolveIdentity y seriesMatch.ts. | src/lib/identity/imdb.ts:187, src/lib/identity/imdb.ts:212, src/lib/identity/seriesIdentity.ts:110-136, src/lib/identity/seriesMatch.ts:80 |
| src/lib/identity/seriesMatch.ts:11 | media | falso | El mejor candidato se elige por scoring de tokens «(+año cuando lo hay)». | findSeriesId solo usa scoreTitle sobre los nombres; el año de la identidad no interviene, así que no distingue remakes con el mismo título. | src/lib/identity/seriesMatch.ts:53-67, src/lib/titleMatch.ts:82-91 |
| src/lib/slugmap.ts:37 | media | obsoleto | El fan-out de getStreams reutiliza el epSlug del sitio origen en los demás sitios. | Primero resuelve el id de cada fuente por identidad (resolveEpisodeIds); el epSlug solo se usa para las fuentes que no resolvieron. | src/services/streams.ts:78-104 |
| src/lib/tmdb/client.ts:5 | media | obsoleto | El cliente incluye el catálogo propio y todo se cachea: series 30 días, páginas de catálogo 1 h. | Aquí no se piden ni cachean páginas de catálogo: el listado sale de las fuentes (tmdb/catalog.ts). El detalle y las temporadas duran 7 días; en este archivo, 1 h es el TTL de un 404 por id. | src/lib/tmdb/client.ts:14-19, src/lib/tmdb/client.ts:213, src/lib/tmdb/client.ts:237, src/lib/tmdb/catalog.ts:159-160 |
| src/sources/onetouchtv.ts:170 | media | falso | La allowlist de /fetch ya incluye devcorp.me (comentario). | /fetch no tiene allowlist activa. | deno/routes/fetch.ts:13-17 |
| deno/fetch.ts:3 | baja | incompleto | Lista de rutas del servicio: /fetch, /embed (VOE, StreamWish, savefiles, mixdrop u ok.ru) y /hls. | Falta la entrada de /mp4, que el router atiende, y Morencius entre los backends de /embed. | deno/handler.ts:29-35, deno/pure.ts:129, deno/routes/embed.ts:25 |
| deno/routes/mp4.ts:24 | baja | referencia-rota | La contraseña en la URL es una decisión explícita: «ver CLAUDE.md / sesión». | CLAUDE.md solo nombra la variable MEDIAFLOW_API_PASSWORD; ni él ni los dos DECISIONES.md recogen esa decisión. | CLAUDE.md:231 (única mención); sin coincidencias en DECISIONES.md ni docs/DECISIONES.md |
| src/lib/hosts.ts:34 | baja | referencia-rota | Documenta aquí la fábrica del deduper de streams (makeStreamDeduper). | El comentario quedó huérfano: la función está en src/lib/streams.ts y lo que sigue es isEmbedShape. | src/lib/streams.ts:1, src/lib/hosts.ts:39-41 |
| src/lib/html.ts:68 | baja | referencia-rota | Documenta aquí la lista de hosts de reto. | El comentario quedó huérfano al final del archivo: la lista y su comprobación están en shared/stream-hosts.ts. | shared/stream-hosts.ts:130-137, src/lib/fetchHtml.ts:4 |
| src/lib/http.ts:27 | baja | obsoleto | Etiquetas `how` del log: direct, proxy, render, tmdb, companion, relay o el proxy público. | Ninguna llamada a netFetch usa companion ni relay; faltan cinemeta y dyt-ficha. | src/lib/http.ts:102, src/lib/identity/imdb.ts:150-151, src/sources/doramasyt.ts:42 |
| src/lib/http.ts:117 | baja | referencia-rota | deno/fetch.ts tiene su propia copia de MOBILE_UA. | La copia está en deno/shared/headers.ts; deno/fetch.ts no define ningún UA. | deno/shared/headers.ts:10-11, deno/fetch.ts:26-37 |
| src/lib/slugmap.ts:47 | baja | obsoleto | Los adapters viven en kdramasplay.ts y doramas.ts; fetchWithSlugRescue lo usa también dsub (línea 12), y la capa IMDb importa searchVariants de aquí (línea 5). | También hay adapters en tudorama, doramasflix, doramasub, doramasyt, onetouchtv y yandispoiler. dsub llama a resolveEpisodeSlug sin fetchWithSlugRescue, e imdb.ts no importa nada de slugmap. | src/sources/dooplay/tudorama.ts:345, src/sources/doramasflix.ts:323, src/sources/doramasub.ts:5, src/sources/doramasub.ts:288, src/sources/doramasub.ts:312, src/sources/doramasyt.ts:212, src/sources/onetouchtv.ts:6, src/sources/yandispoiler.ts:105, src/lib/identity/imdb.ts:1-3 |
| src/lib/titleMatch.ts:2 | baja | obsoleto | Lo usan seriesMatch.ts, slugmap.ts y la capa IMDb (imdb.ts). | imdb.ts no lo importa. Además de los dos primeros lo usan tmdb/match.ts, seriesIdentity.ts, catalogAll.ts, streams.ts y pandrama.ts. | src/lib/identity/imdb.ts:1-3, src/lib/tmdb/match.ts:4, src/lib/identity/seriesIdentity.ts:11, src/services/catalogAll.ts:5, src/services/streams.ts:19, src/sources/pandrama.ts:7 |
| src/lib/tmdb/match.ts:208 | baja | incompleto | Paso 3: si ninguno puntúa, se consulta la ficha de los 4 primeros candidatos de país del addon. | Si no hay ningún candidato de esos países, se consultan los 2 primeros de cualquier país, y se aceptan si la ficha alcanza el score mínimo. | src/lib/tmdb/match.ts:314-319, src/lib/tmdb/match.ts:357-365 |
| src/lib/tmdb/match.ts:435 | baja | referencia-rota | Comentario «Detalle TV completo (incluye seasons[]) en es-ES. Cache 7 días» al final del archivo. | No precede a ninguna función: tmdbTvDetail está en client.ts. | src/lib/tmdb/client.ts:204-215 |
| src/services/alldoramas.ts:15 | baja | obsoleto | Los streams salen del fan-out de getStreams (slugmap + epmap), independiente del id elegido. | El fan-out parte de ese id: resuelve la identidad de la serie y busca en cada fuente (seriesmap:v2). slugmap/epmap es solo el rescate cuando eso falla. | src/services/streams.ts:53-104, src/lib/identity/seriesMatch.ts:86-124 |

---

## 9. Orden de trabajo recomendado

1. P1: allowlist de /fetch con la lista completa de dominios (sección 1) y validación de redirecciones. Es la única exposición comprobada en producción.
2. P2, P4 y P5: quitar la contraseña de la respuesta de /debug-extractor y pedir autenticación en /debug*, /catalog-all* y /cache-clear.
3. N1: aceptar respuestas cortas en la búsqueda de kisskh y kclub.
4. N2: acortar la caché de episodios de las fichas IMDb.
5. T3, si el Worker está en el plan gratuito.
6. P7, P8, P10 y N3, antes de reactivar el relay.
7. T-B: test de sincronía de embeds.
8. Corregir la documentación (sección 8), empezando por CLAUDE.md, que guía a los agentes, y README.md.
