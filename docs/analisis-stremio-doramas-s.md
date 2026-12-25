# Revisión stremio-doramas vs stremio-doramas-s (verificada en profundidad)

- Repo local: C:\PROYECTOS\stremio-doramas (commit ee29cd5 en el análisis original).
- Repo externo: yanastoya8-art/stremio-doramas-s (commit 7cb5259e48002cc7002570eb9493df45bfd2f91e). Solo referencia: sus hallazgos no son del repo local.
- Última revisión: 2026-12-25, sobre 1ef1de3. Se releyó el código citado en cada fila y se comprobaron en vivo el Deno desplegado y el buscador de KissKH (sección 7). La documentación se revisó sobre 981e864 (sección 8).
- Este documento solo recoge lo que sigue vigente o pendiente de probar. Lo resuelto o refutado se resume en la sección 6; el detalle está en el historial de git.
- Alcance: solo se corrige la documentación. Los fallos del código quedan registrados aquí, sin arreglo previsto (sección 9).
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
| P7 | Contraseña de mediaflow en el Location del 302 de Deno, en /mp4 y en /embed con un host de mixdrop. El comentario remite a CLAUDE.md, que describe el comportamiento pero no la decisión | REAL-CONDICIONAL (relay activo y MEDIAFLOW_URL en Deno; hoy el relay responde 503) | deno/routes/mp4.ts:23-36; deno/routes/mixdrop.ts:5-12; deno/pure.ts:135-147, 162-172 |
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
| T-P | wrangler.toml define TMDB_KEY y CF_ACCOUNT_ID vacías y no define keep_vars. Según Cloudflare, cada despliegue sustituye y borra un secreto con el mismo nombre, y sobrescribe las variables de texto del dashboard (también RELAY_ENABLED y MEDIAFLOW_URL) | SIN VERIFICAR en producción: depende del comando de despliegue de Workers Builds. /debug muestra si TMDB_KEY está definida | wrangler.toml:16-38; https://developers.cloudflare.com/workers/configuration/secrets/ |
| T-Q | Deno Deploy cierra en abril de 2027 (anunciado el 2026-10-09). El Worker depende de él para el HTML de las fuentes y para todos los relays de Deno | REAL, con fecha | wrangler.toml:23; deno.json; https://deno.com/blog/cloudflare |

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

Pendientes: 0 en documentos y 22 en comentarios del código (eran 181 y 22). Los comentarios no se corrigen: quedan registrados (sección 9.2).

- Alta: induce a romper algo o a creer una protección que no existe.
- Media: engaña al trabajar.
- Baja: detalle o referencia desplazada.

| Documento | Alta | Media | Baja | Total |
|---|---|---|---|---|
| CLAUDE.md (corregido) | 0 | 0 | 0 | 0 |
| README.md (corregido) | 0 | 0 | 0 | 0 |
| docs/FLUJOS.md (corregido) | 0 | 0 | 0 | 0 |
| docs/ENDPOINTS.md (corregido) | 0 | 0 | 0 | 0 |
| docs/SERVIDORES.md (corregido) | 0 | 0 | 0 | 0 |
| docs/CACHE.md (corregido) | 0 | 0 | 0 | 0 |
| docs/CONFIG.md (corregido) | 0 | 0 | 0 | 0 |
| .dev.vars.example (corregido) | 0 | 0 | 0 | 0 |
| deno/README.md (corregido) | 0 | 0 | 0 | 0 |
| ERRORES.md (corregido) | 0 | 0 | 0 | 0 |
| DECISIONES.md (corregido) | 0 | 0 | 0 | 0 |
| docs/DECISIONES.md (corregido) | 0 | 0 | 0 | 0 |
| docs/LISTA-CAMBIOS-FORK.md (corregido) | 0 | 0 | 0 | 0 |
| docs/PRUEBA-STREAMS.md (corregido) | 0 | 0 | 0 | 0 |
| Comentarios del código | 1 | 10 | 11 | 22 |

### 8.1 CLAUDE.md

Corregido el 2026-12-25: las 40 filas se contrastaron con el código y el documento se reescribió. El detalle está en el historial de git.

### 8.2 README.md

Corregido el 2026-12-25: las 26 filas. El detalle está en el historial de git.

### 8.3 docs/FLUJOS.md

Corregido el 2026-12-25: las 26 filas. El detalle está en el historial de git.

### 8.4 docs/ENDPOINTS.md

Corregido el 2026-12-25: las 26 filas. El detalle está en el historial de git.

### 8.5 docs/SERVIDORES.md

Corregido el 2026-12-25: las 8 filas. El detalle está en el historial de git.

### 8.6 docs/CACHE.md

Corregido el 2026-12-25: las 10 filas. El detalle está en el historial de git.

### 8.7 docs/CONFIG.md

Corregido el 2026-12-25, tras contrastar sus filas con el código. El detalle está en el historial de git.

### 8.8 .dev.vars.example

Corregido el 2026-12-25, tras contrastar sus filas con el código. El detalle está en el historial de git.

### 8.9 deno/README.md

Corregido el 2026-12-25, tras contrastar sus filas con el código. El detalle está en el historial de git.

### 8.10 ERRORES.md

Corregido el 2026-12-25: las 10 filas. El detalle está en el historial de git. Se añadió E-25: `/fetch` es un proxy abierto.

### 8.11 DECISIONES.md

Corregido el 2026-12-25: las 3 filas. El detalle está en el historial de git.

### 8.12 docs/DECISIONES.md

Corregido el 2026-12-25: las 8 filas. El detalle está en el historial de git. Las entradas antiguas se conservan con notas de actualización.

### 8.13 docs/LISTA-CAMBIOS-FORK.md

Corregido el 2026-12-25: las 2 filas. El detalle está en el historial de git.

### 8.14 docs/PRUEBA-STREAMS.md

Corregido el 2026-12-25: las 5 filas. El detalle está en el historial de git. Las filas del volcado no se tocaron: el documento queda marcado como histórico.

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
| deno/routes/mp4.ts:24 | baja | referencia-rota | La contraseña en la URL es una decisión explícita: «ver CLAUDE.md / sesión». | CLAUDE.md describe que la contraseña viaja en la URL, pero ni él ni los dos DECISIONES.md recogen la decisión. | CLAUDE.md (sección mediaflow-proxy-light); sin coincidencias en DECISIONES.md ni docs/DECISIONES.md |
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

Política (2026-12-25): solo se actualiza la documentación; el código no se toca. Los documentos deben describir lo que el código hace hoy, incluidos sus fallos (por ejemplo, que /fetch está abierto).

### 9.1 Documentación

1. CLAUDE.md: hecho el 2026-12-25.
2. docs/CONFIG.md, .dev.vars.example (solo comentarios) y deno/README.md: hecho el 2026-12-25.
3. README.md, enlazando a los anteriores en vez de repetirlos: hecho el 2026-12-25.
4. docs/SERVIDORES.md, docs/FLUJOS.md, docs/ENDPOINTS.md y docs/CACHE.md: hecho el 2026-12-25.
5. ERRORES.md, DECISIONES.md, docs/DECISIONES.md, docs/LISTA-CAMBIOS-FORK.md y docs/PRUEBA-STREAMS.md: lo resuelto o sustituido, marcado sin reescribir el historial. Hecho el 2026-12-25.

Si aparece una discrepancia nueva: confirmar la evidencia en el código, corregir el documento y no anotar números de línea ni recuentos que caduquen.

### 9.2 Fuera de alcance: requiere tocar código o configuración

Queda registrado como referencia, por prioridad si algún día se aborda:

1. P1: allowlist de /fetch con la lista completa de dominios (sección 1) y validación de redirecciones. Es la única exposición comprobada en producción y sigue abierta.
2. P2, P4 y P5: quitar la contraseña de la respuesta de /debug-extractor y pedir autenticación en /debug*, /catalog-all* y /cache-clear.
3. N1: aceptar respuestas cortas en la búsqueda de kisskh y kclub.
4. N2: acortar la caché de episodios de las fichas IMDb.
5. T3, si el Worker está en el plan gratuito.
6. P7, P8, P10 y N3, antes de reactivar el relay.
7. T-B: test de sincronía de embeds.
8. T-P: comprobar en /debug si TMDB_KEY llega a producción y, si no, corregir wrangler.toml o el comando de despliegue.
9. T-Q: mover el servicio Deno a otro alojamiento antes de abril de 2027. Es el único con fecha límite.
10. Comentarios del código (sección 8.15): están en archivos .ts, así que no se corrigen.

El resto de hallazgos de las secciones 1 a 5 tampoco se corrige.
