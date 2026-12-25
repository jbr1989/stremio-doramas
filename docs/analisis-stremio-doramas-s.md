# Revisión stremio-doramas vs stremio-doramas-s (verificada en profundidad)

- Repo local: C:\PROYECTOS\stremio-doramas (commit ee29cd5 en el análisis original; verificado sobre el árbol de trabajo actual).
- Repo externo: yanastoya8-art/stremio-doramas-s (commit 7cb5259e48002cc7002570eb9493df45bfd2f91e). Solo referencia: sus hallazgos no son del repo local.
- Método: lectura original en 16 lotes, verificación de cada afirmación contra el código local, y auditoría en profundidad (alcanzabilidad de cada ruta, mitigaciones e impacto práctico) en cuatro áreas: seguridad, contratos y caché, fuentes y Deno, tests y configuración.
- Última revisión: 2026-12-24, sobre d2b30df, con relectura directa del código y comprobaciones en vivo de Deno, Tudorama, OneTouch y Pandrama (sección 10).
- Límites: la mayoría de los veredictos son de lectura de código. No se probó el Worker en producción; no se conoce su configuración ni si Cloudflare Access lo protege.

## Leyenda

- REAL: alcanzable en producción o en un camino normal, sin mitigación suficiente.
- REAL-MITIGADO: existe, pero otra capa limita el impacto (se indica cuál).
- REAL-CONDICIONAL: real solo bajo una condición concreta (se indica).
- TEÓRICO: el código lo permite, pero no hay caso real que lo dispare hoy, o depende de un upstream hostil.
- NO REAL: falso, o el efecto no ocurre.
- REFUTADO: la afirmación del análisis anterior era falsa.
- SIN VERIFICAR: requiere prueba en vivo.

---

## 1. Prioridad

Hallazgos de seguridad:

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| P1 | /fetch del Deno es un open proxy: cualquier URL, en cualquier pathname, con Referer de Google, sin allowlist ni gate de RELAY_ENABLED, respuesta con ACAO * y max-age=300 | REAL, comprobado en vivo el 2026-12-24 (devolvió example.com por /fetch y por una ruta inventada) | deno/fetch.ts:78-85; deno/routes/fetch.ts:13-17 (allowlist comentada), 58-60; RELAY_PATHS (fetch.ts:44) no incluye /fetch |
| P2 | /debug-extractor filtra MEDIAFLOW_API_PASSWORD en el JSON (nuevo, no estaba en el análisis anterior) | REAL (con RELAY_ENABLED=true y mediaflow configurado) | src/debug/extractor.ts:93-96, 121-127 (mediaflowUrl con api_password), 170-176 (spread ...res en la respuesta); src/lib/mediaflow.ts:19-22 |
| P3 | /proxy/m3u8 y /proxy/seg son open proxies en el Worker, sin validación de host. /proxy/seg reenvía el Content-Type del upstream: /proxy/seg?url=<HTML> se sirve como text/html desde el dominio del addon (phishing) | RESUELTO el 2026-12-25: rutas eliminadas (pendiente de desplegar) | Antes: src/routes/proxy.ts:30-46 (sin allowlist), 84-95 (Content-Type upstream, línea 95); src/index.ts:93-94; ACAO * en proxy.ts:73, 96 |
| P4 | /debug-host público: lectura de cualquier URL con CORS (5000 chars). /debug-render también es público, pero solo funciona con Browser Rendering configurado (CF_ACCOUNT_ID está vacío en wrangler.toml); si lo está, consume cuota de la cuenta | REAL (/debug-host); REAL-CONDICIONAL (/debug-render) | src/debug/network.ts:12-48, 51-82; src/debug/index.ts:60-61; wrangler.toml:38 |
| P5 | /cache-clear público: borra cualquier clave o toda la caché (DoS económico, no exfiltra datos) | REAL | src/index.ts:60-74, 105-127 |
| P6 | /debug (muestra set/not set de secretos, FETCH_PROXY_URL y la base LAN de mediaflow) | REAL (bajo) | src/debug/index.ts:44-54 |
| P7 | Contraseña de mediaflow en el Location del 302 de Deno, tanto en /mp4 como en /embed con un host legítimo de mixdrop. El comentario dice "decisión explícita (ver CLAUDE.md / sesión)", pero CLAUDE.md no la documenta | REAL-CONDICIONAL (requiere el relay activo y MEDIAFLOW_URL en Deno; hoy el relay responde 503) | deno/routes/mp4.ts:16-34; deno/routes/mixdrop.ts:5-12; deno/pure.ts:135-147, 162-172 |
| P8 | Contraseña de mediaflow en la query de los streams que llegan al cliente. Decisión declarada en el código ("el cliente Stremio lo ignora"), no verificada en vivo. La base es LAN | REAL-MITIGADO | src/lib/mediaflow.ts:19-22, 26-27, 36, 47; src/lib/extractors.ts:382-390 |
| P9 | TMDB api_key en la URL del log de netFetch (completa en imdb.ts:75; en tmdb/client.ts:98 se corta según el largo del path). Solo visible con acceso a los logs de la cuenta. Si se ha expuesto, rotar | REAL-MITIGADO | src/lib/tmdb/client.ts:98; src/lib/identity/imdb.ts:75, 86, 94, 215; src/lib/http.ts:30-35, 52-59; wrangler.toml:9-14 |

P1 está comprobado en producción. P2 a P6 dependen del despliegue del Worker: quedarían rebajados si Cloudflare Access restringe las rutas (no visible en el repo).

Hallazgos sobre datos y streams:

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| D1 | Tudorama: el rescate de slug fuerza temporada 1 (-1x). Para S2 o superior abre el episodio de S1 si existe. Solo afecta al rescate (página pedida vacía o 404), no a todas las peticiones de S2. Se guarda 24 h el mapa de slugs; los streams, 30 min | REAL, comprobado en vivo: en 4 de 5 series la URL forzada existe (signal-s2x7 → signal-s1x7) | src/sources/dooplay/tudorama.ts:373, 36-42; src/lib/slugmap.ts:25-30, 117-128 |
| D2 | Pandrama: results[0] en el rescate por slug no valida el título; solo se comprueba best?.id. Puede devolver el video de otra serie con el mismo SxE | REAL en el código, no reproducido: las series ausentes probadas dieron 0 resultados | src/sources/pandrama.ts:311-329 |
| D3 | Yandispoiler: searchSeries solo consulta variants[0]. titleMatch genera normalmente 1-2 variantes y la segunda no se usa | REAL (impacto bajo-medio) | src/sources/yandispoiler.ts:95-98; src/lib/titleMatch.ts:61-75 |
| D4 | Doramasyt: fallback de 32 episodios (1..32) solo cuando falla el AJAX o no hay cookie/csrf. Si la base del fallback viene de otra serie, apunta a otra serie | REAL-CONDICIONAL | src/sources/doramasyt.ts:194, 200-205, 213-224, 480-511 |
| D5 | Doramasub: siteName va en la URL del feed tras un await. Un cambio de serie concurrente puede mezclar episodios | REAL-CONDICIONAL (ventana = latencia de TMDB/feed) | src/sources/doramasub.ts:189-213, 278-284 |
| D6 | Streamtape: el direct es la URL firmada del CDN, sin relay. Si el token va ligado a IP, Stremio recibe 403. CLAUDE.md prohíbe esta clase de caminos | REAL-CONDICIONAL (sin verificar en vivo) | src/lib/extractors.ts:329-348, 424-427; src/services/streams.ts:237-241; docs/SERVIDORES.md:29 |
| D7 | Drive emite dos streams por episodio: directo y externo. El deduper usa url \|\| externalUrl y las claves difieren, así que no los une. Es diseño, pero produce duplicados visuales | REAL | src/lib/extractors.ts:417-421; src/lib/streams.ts:9-12; src/services/streams.ts:215-216, 251-254 |
| D8 | Kissasia: un error de red en contentEpisodes devuelve [] y el 1x1 cae en la rama película | NO APLICA HOY: fuente desactivada (enabled: false). Revisar si se reactiva | src/registry.ts:62; src/sources/kiss/kissasia.ts:489-511, 569-579 |
| D9 | OneTouch: raw.replace(/-_\./g, "/") busca la cadena literal de tres caracteres | REFUTADO: es el formato real de la API. En vivo, 249 secuencias "-_." y ningún "-", "_" o "." suelto en dos respuestas | src/sources/onetouchtv.ts:143-145 |
| D10 | OneTouch HLS directo sin relay ni Referer. Sin evidencia en el repo de que el CDN lo exija | TEÓRICO | src/sources/onetouchtv.ts:550-554; src/services/streams.ts:202-212; src/lib/streamLinks.ts:21, 126-135 |
| D11 | Pandrama MP4 directo sin Referer. Sin evidencia en el repo de que el CDN lo exija | TEÓRICO | src/sources/pandrama.ts:387-391; src/lib/streamLinks.ts:126-135 |

---

## 2. Caché y negativos

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| C1 | epmap:v1nx (negativa de 1 h) documentada en CLAUDE.md y slugmap.ts, nunca escrita. El positivo de 24 h sí se escribe. Coste: 1 búsqueda y listado de serie por petición, hasta 12 s | REAL (coste, no resultado erróneo; raro, solo tras 404) | src/lib/slugmap.ts:87, 94-95 (solo lectura), 110-128, 127 (único cacheSet), 144-145 |
| C2 | getImdbSeries escribe un objeto vacío 30 días cuando falla la red o Cinemeta responde no-ok. No distingue "no es serie" de "error". Un fallo transitorio deja un tt como inexistente 30 días | REAL (raro) | src/lib/identity/imdb.ts:126-128, 133-163, 176-185 (TTL en :43); src/lib/identity/seriesIdentity.ts:117-122 |
| C3 | Títulos sin letras latinas: normTitle devuelve "" y la clave tmdb:find:v2:: se comparte. missing se devuelve sin mirar applies, así que un CJK del mismo año queda 24 h en missing. applies es true con matchTitle vacío | REAL-CONDICIONAL (títulos sin [a-z0-9]) | src/lib/tmdb/match.ts:131-133, 180-184, 234-240; src/lib/tmdb/catalog.ts:67-68; src/lib/titleMatch.ts:26 |
| C4 | {missing} se escribe en todas las claves, incluida la del título base. "X: sub2" queda 24 h en missing si "X: sub1" falló y la base no dio match. ok sí se protege (cachedForTitle recalcula) | REAL (acotado) | src/lib/tmdb/match.ts:131-140, 234-240, 373-377; src/services/catalogAll.ts:177 |
| C5 | Identidad de series sin letras latinas: n:${normTitle(...)} da "n:" compartido. Una negativa no-series de 7 días bloquea a todas las series sin ids y nombre vacío, por fuente. Hallazgo nuevo | REAL-CONDICIONAL (raro) | src/lib/identity/seriesIdentity.ts:95, 105; src/lib/identity/seriesMatch.ts:88-103 |
| C6 | computeCoverage guarda 24 h incluso si el resultado es timeout. Solo afecta al diagnóstico de /catalog-all-tmdb, no a /stream | REAL (solo diagnóstico) | src/lib/identity/coverage.ts:22, 82-103; src/services/catalogAll.ts:328, 392 |
| C7 | tmdbSeriesById no cachea negativos (404/null); cada llamada repite la petición | REAL (bajo) | src/lib/tmdb/client.ts:155-157 |
| C8 | embedProbe: kv.get y kv.put fuera del try. Un fallo de KV no tumba la fuente: el llamador tiene try/catch y withBudget (6 s) que degrada ese embed a externo | REFUTADO (absorbido por el llamador) | src/lib/embedProbe.ts:19, 35; src/lib/extractors.ts:433; src/services/streams.ts:178-190 |
| C9 | cacheGet traga errores de KV y de JSON sin log | REAL (bajo) | src/lib/cache.ts:15-20 |
| C10 | Pandrama guarda fallos de red como "la serie no existe" durante 7 días. fetchPandramaData convierte cualquier error en null, la búsqueda devuelve una lista vacía, findSeriesId la cuenta como respuesta válida y se escribe seriesmap:v2nx. Hallazgo nuevo | REAL | src/sources/pandrama.ts:50-65, 153-156; src/lib/identity/seriesMatch.ts:46-49, 70, 101-104 |

Refutado: "void cacheSet sin catch" (cache.ts:30-32 captura); "cacheGet no comprueba KV" (cache.ts:14 sí); "slugmap.ts:127 sin comprobar kv" (cacheSet ya comprueba).

---

## 3. Presupuestos de tiempo y subrequests

Estimaciones por lectura del código, sin medir en vivo. Cloudflare no limita la duración de una petición HTTP mientras el cliente siga conectado: pasar de 30 s es un problema de latencia (el cliente puede abandonar), no un corte del Worker. El límite que sí aplica es el de subrequests (T6).

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| T1 | services/streams: resolveIdentity y toEpSlug no tienen presupuesto propio. Con resolución 8 s, fan-out 18 s y mínimo de extracción 1,5 s, la respuesta pasa de 30 s si identidad + toEpSlug superan unos 2,5 s (0,5 s sin slug, porque la resolución sube a 10 s) y una fuente se cuelga | REAL en el peor caso (latencia, no corte del Worker) | src/services/streams.ts:27-35, 52-65, 81-91, 106-107, 139-142 |
| T2 | catalogAll: colector 20 s y cover 22 s desde su llamada. El plazo de TMDB (12 s) cuenta desde t0, así que no se suma; solo añade la cola de las búsquedas ya arrancadas. Peor caso: unos 42 s, más colas | REAL en el peor caso (latencia, solo diagnóstico) | src/services/catalogAll.ts:33, 41, 170, 295, 387, 405-428 |
| T3 | tmdb/catalog: el budget de 40 cuenta búsquedas, no subrequests. En frío, unos 80 subrequests (búsqueda + ficha), más los del catálogo. Supera los 50 del plan gratuito. Además, la ficha tmdb: hace hasta 13 llamadas en serie, cacheadas 7 días | REAL; prioridad alta en plan gratuito, baja en el de pago | src/lib/tmdb/catalog.ts:31-32, 121-128, 181-187; src/lib/tmdb/match.ts:261-262, 317-320 |
| T4 | tmdbLookupByTitle encadena variantes sin deadline total (4 variantes × 4 fichas × 8 s) | REAL | src/lib/tmdb/match.ts:226-262 |
| T5 | doramasyt.getMeta: varias llamadas en serie sin plazo total. kissasia queda fuera por estar desactivada | REAL (latencia estimada) | src/sources/doramasyt.ts:428-463; src/registry.ts:62 |
| T6 | Límite de subrequests externos por petición: 50 en el plan gratuito y 10.000 en el de pago. Falta saber qué plan usa el Worker | RESUELTO (documentación de Cloudflare) | https://developers.cloudflare.com/workers/platform/limits/ |

---

## 4. Concurrencia (estado mutable)

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| S1 | sitePoster en singletons compartidos entre peticiones (registry.ts instancia las fuentes una vez). Escritura y lectura con await entre medias: póster de fallback de otra serie | REAL (cosmético salvo D5) | src/sources/dooplay/doramas.ts:163-190; tudorama.ts:224-251, 320; doramasyt.ts:387-414, 487-508; kiss/kisskh.ts:95-137; src/registry.ts:14-27 |
| S2 | hostByName: Map de módulo, limpiado en cada extractEmbeds. El clear y el set son síncronos tras el await, así que la ventana es mínima. Peor caso: la etiqueta de servidor cae al hostname | REAL-MITIGADO | src/sources/dooplay/tudorama.ts:148-157, 389; base.ts:164-168; services/streams.ts:254 |
| S3 | winner.poster mutado sobre el objeto que devuelve la fuente | REAL (bajo) | src/services/alldoramas.ts:127 |

---

## 5. Fuentes y extractores

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| F1 | Streamwish: famRe acepta dominios registrables por terceros (streamwish-loquesea.com), y el master que indique ese HTML se pide sin hlsHostAllowed. Morencius y savefiles sí requieren un upstream hostil. Las variantes y segmentos pasan por /hls con allowlist | REAL-CONDICIONAL en streamwish (relay activo; hoy 503); TEÓRICO en morencius y savefiles | shared/hosts.ts:13-16; deno/pure.ts:121; deno/routes/streamwish.ts:27-35, 53, 68; morencius.ts:27, 37; savefiles.ts:23-31, 52 |
| F2 | voeHopTarget sigue saltos a cualquier https sin allowlist; el origen final sí se valida, pero el fetch del master sigue redirecciones sin revalidar | TEÓRICO (requiere control del HTML de voe y el relay activo; hoy 503) | deno/routes/voe.ts:24-27, 43, 48-51 |
| F3 | /hls no reenvía Range | TEÓRICO | deno/routes/hls.ts:25, 30; en producción /hls solo recibe .m3u8 (kisskh.ts:273-274, kisskhclub.ts:372, kisskhorg.ts:299, kissasia.ts:620-621); los MP4 van por /mp4, que sí reenvía Range (mp4.ts:44-45, 61) |
| F4 | /hls: el timeout de 15 s cubre el body streameado. Puede cortar segmentos de alto bitrate o enlaces lentos | REAL-CONDICIONAL (relay activo; hoy 503). No probado en vivo | deno/routes/hls.ts:25, 30, 50 |
| F5 | OK.ru: inalcanzable (OKRU_ENABLED=false y el Worker lo devuelve como externo) | TEÓRICO | deno/routes/embed.ts:14, 23, 30; src/lib/extractors.ts:368; shared/stream-hosts.ts:76 |
| F6 | ypg_chal: la cookie sale del body del upstream, no del cliente. No hay inyección | NO REAL | deno/routes/fetch.ts:31-50 |
| F7 | unpackPacker: el término del medio de words[i] \|\| dict[encode(i)] \|\| encode(i) es siempre undefined. Código muerto, sin efecto | REAL (sin efecto) | deno/pure.ts:20; src/lib/extractors.ts:27 |
| F8 | Divergencia de allowlist entre Worker y Deno. Do7go, playmogo, dsvplay y ds2play nunca llegan a /embed: el Worker los resuelve antes (CDN a /mp4, o fetchHtml challenge, o proxies). luluvido sí funciona vía /embed. Divergencia documental, sin caso real que la dispare | NO REAL como riesgo de embed | src/lib/extractors.ts:361-386, 414; shared/stream-hosts.ts:50-54, 135; shared/hosts.ts:48; deno/pure.ts:121 |
| F9 | fetchHtml acepta un 200 de challenge sin validar contenido. Solo se activa para dsvplay, do7go y playmogo; sin pass_md5 acaba como externo | NO REAL (efecto) | src/lib/fetchHtml.ts:73-98; src/lib/extractors.ts:147-150; src/services/streams.ts:184 |
| F10 | /debug-extractor pasa la URL del usuario a fetchHtml y de ahí a proxies públicos. Solo URLs públicas de Dood, con filtro de familia | REAL-MITIGADO | src/lib/fetchHtml.ts:146-150; src/debug/extractor.ts:103-106, 150; shared/stream-hosts.ts:118-131 |
| F11 | debug/extractor.ts:70 genera denoUrl con /embed (informativo) | REAL, solo debug | src/debug/extractor.ts:70 |
| F12 | doramaexpress: HOST_FAMILY_RE sin anclar. Dos frenos: entryForHost (anclado por dominio) y el probe de Deno. Peor caso: una fila externalUrl con host ajeno | REAL-MITIGADO (bajo) | src/sources/doramaexpress.ts:11-12, 81; shared/stream-hosts.ts:88-95; src/lib/extractors.ts:432-439 |
| F13 | doramaexpress escanea todas las URLs del HTML. Amplía candidatos del punto anterior, sin impacto propio | NO REAL (ruido) | src/sources/doramaexpress.ts:80-82, 93-94 |
| F14 | tudorama.ts:126 usa includes sin anclar sobre item.url. El valor viene de la respuesta AJAX del propio sitio, no de un usuario. Requiere comprometer tudorama.com | NO REAL (no explotable desde fuera) | src/sources/dooplay/tudorama.ts:101-105, 116, 126-128 |
| F15 | doramasflix: la iteración de links fuera de try. El único throw posible está cubierto por allSettled en streams.ts:106 | NO REAL | src/lib/extractors.ts:253-268; src/services/streams.ts:106 |
| F16 | Yandi, Pandrama y Kissasia: ver D2, D3 y D8 | ver sección 1 | — |
| F17 | Mediaflow: mixdrop.evil.com y cualquier host con "m1xdrop" pasan el filtro de /embed y llegan a mediaflow. Anclar el filtro no evita la fuga de la contraseña: también sale con un host legítimo (ver P7) | REAL-CONDICIONAL (relay activo y MEDIAFLOW_URL; hoy 503). SSRF a LAN no demostrado | deno/pure.ts:120, 150-159; deno/routes/mixdrop.ts:5-12 |

---

## 6. Otros hallazgos locales

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| O1 | normTitle quita todo lo que no sea a-z0-9 (CJK y cirílico dan "") | REAL (ver C3 y C5) | src/lib/titleMatch.ts:26 |
| O2 | makeStreamDeduper descarta streams sin url ni externalUrl. Ninguna fuente emite infoHash ni ytId hoy | NO REAL (teórico) | src/lib/streams.ts:9-12; src/services/streams.ts:118, 202-222, 262 |
| O3 | withTimeout sin clearTimeout; mapLimit con limit <= 0 deja huecos | REAL (bajo) | src/lib/streams.ts:43-49, 28, 36 |
| O4 | toMetaPreview fija type "series"; las películas de yandi salen como series en el catálogo. kplay está desactivada | REAL | src/lib/html.ts:10; src/sources/yandispoiler.ts:258-264; src/registry.ts:53-54 |
| O5 | decodeEntities no soporta &#x...; y fromCharCode no maneja puntos de código > 65535 | REAL (bajo) | src/lib/html.ts:45 |
| O6 | stremio.ts: split("=") trunca valores con "=" crudo. safeDecode se aplica tras el split. Stremio no verificado en vivo | TEÓRICO | src/routes/stremio.ts:32-36 |
| O7 | services/streams: ok usa res.value != null, no Array.isArray | REAL (bajo) | src/services/streams.ts:134 |
| O8 | catalogAll: series.sort con name.localeCompare sin filtrar name | NO REAL: sin name no hay título, el lookup devuelve not_found y la fila va a unmatched, no al sort | src/services/catalogAll.ts:453-461, 497; src/lib/tmdb/catalog.ts:67-68; src/lib/tmdb/match.ts:31-38 |
| O9 | seriesIdentity: indexMetaSeries hace una búsqueda TMDB por meta | REFUTADO: tmdbFindByTitle lee antes la caché por título (ficha 30 días, negativo 24 h) | src/lib/identity/seriesIdentity.ts:225; src/lib/tmdb/match.ts:232-253, 382-390 |
| O10 | gql.ts: json.errors[0].message sin comprobar que exista | REAL (bajo) | src/lib/gql.ts:40-41 |
| O11 | Errores internos al cliente: String(e) en stremio; detail: String(e) en index.ts | REAL | src/routes/stremio.ts:62, 96, 129-130; src/index.ts:18 |
| O12 | legacy.ts no es código muerto: 6 llamadores, try/catch y timeout de 6 s | REFUTADO | src/lib/tmdb/legacy.ts:12-35; base.ts:321, doramasflix.ts:216, doramasyt.ts:440, kisskhorg.ts:156, pandrama.ts:268, yandispoiler.ts:333 |

---

## 7. Tests y configuración

| # | Hallazgo | Veredicto | Evidencia |
|---|---|---|---|
| T-A | tests/lib/hosts.test.ts reimplementa famRe. La regex de producción sí se prueba en pure.test.ts | REAL-MITIGADO | tests/lib/hosts.test.ts:2-6, 36-46; tests/deno/pure.test.ts:22-30 |
| T-B | Sincronía Worker/Deno: relayInvariant cubre CDN (cdn + hls/mp4), no embeds. Drift presente: luluvido en deno/pure.ts:121 | REAL (parcial) | tests/lib/relayInvariant.test.ts:14-28; tests/lib/streamHosts.test.ts:1-48; deno/pure.ts:121 |
| T-C | tests/lib/extractors.test.ts usa toEqual y no tiene ok.ru ni packer (sí están en pure.test.ts). Uqload no aparece en ningún test | REAL (parcial) | tests/lib/extractors.test.ts:39-60; tests/deno/pure.test.ts:58-63, 195-231 |
| T-D | tests/routes/stremio.test.ts fija error: "Error: boom" en fail-soft, es decir, filtra el mensaje interno como contrato | REAL | tests/routes/stremio.test.ts:232-237 |
| T-E | tests/routes/proxy.test.ts no cubre allowlist (no existe) ni open proxy | RESUELTO el 2026-12-25: rutas y test eliminados | tests/routes/removedProxy.test.ts comprueba el 404 sin red |
| T-F | kisskh: buildId devuelve "" a propósito, pero kisskh.ts:28-29 dice que los ids de serie son kisskh:{dramaId} y :157 los trata como episodio si son numéricos. Hueco sin test | REAL (hueco) | src/sources/kiss/kisskh.ts:28-37, 152-162; tests/sources/kisskhIds.test.ts:9-19 |
| T-G | cards.test.ts: spy de console.error sin finally. Sin vitest.config global, el riesgo solo aparece si falla el expect | REAL-MITIGADO | tests/sources/cards.test.ts:125-129; package.json:1-21 |
| T-H | getStreams.test.ts:86-91: el nombre no coincide con la aserción | REAL | tests/services/getStreams.test.ts:86-91 |
| T-I | URL temporal real de Streamtape en tests/lib/streamtape.test.ts:4-6. Es un enlace caducado, no una credencial. Conviene usar valores sintéticos por limpieza | REAL (bajo) | tests/lib/streamtape.test.ts:4-6, 11 |
| T-J | Hay 43 archivos *.test.ts (más tests/helpers/fakeEnv.ts). Ver lista de no mencionados en la sección 9 | REAL (inventario) | tests/** |
| T-K | wrangler.toml sin routes, workers_dev, preview ni access. Sin gate en /debug* ni /cache-clear desde el repo | REAL (desde el repo) | wrangler.toml:1-54 |
| T-L | ci.yml sin bloque permissions. Riesgo bajo: el job solo hace tsc y test, sin secretos | REAL-MITIGADO (bajo) | .github/workflows/ci.yml:1-19 |
| T-M | package.json: version 1.10.0; sin @cloudflare/puppeteer; devDependencies | CONFIRMADO | package.json:3, 14-20 |
| T-N | src/manifest.ts: version 1.20.0. CLAUDE.md pide bump solo en cambios visibles al usuario. Desincronizado con package.json | CONFIRMADO | src/manifest.ts:28; CLAUDE.md:333 |
| T-O | tsconfig lib incluye DOM. No hay uso real de APIs DOM en TS | TEÓRICO | tsconfig.json:6-9; src/routes/install.ts:121-130 (dentro de plantilla HTML) |

---

## 8. Refutado o no aplica en local

Refutado (la afirmación del análisis anterior era falsa):

- hostByName como Map de módulo "falso": es un Map de módulo (tudorama.ts:389).
- lulu\\.st en extractors.ts:117: la regex es lulu\.st, y no está en extractors.ts.
- DOOD_HOSTS_RE y STREAMWISH_HOSTS_RE en src/lib/hosts.ts: no existen; las allowlists están en shared/.
- CHALLENGE_HOSTS_RE: no existe; la lógica es isChallengeHost.
- legacy.ts como código muerto: tiene 6 llamadores.
- @cloudflare/puppeteer en package.json: no está.
- tt1234567:1:5 en ids.test.ts: el caso es tt1234567:2:5.
- Rutas /proxy/streamwish y /proxy/mp4 en src/index.ts: no existen (tampoco ya /proxy/m3u8 y /proxy/seg, eliminadas el 2026-12-25).
- Rutas /savefiles, /streamwish, /morencius como rutas propias del Deno: son módulos llamados desde /embed.
- Versión del manifest 1.19.0: es 1.20.0.
- Ruta de fetch.ts con rawUrl en hls.ts: usa r.url || rawUrl.
- isPlaylist con includes(".m3u8"): usa isPlaylistUrl y valida #EXTM3U.
- Concatenación base + uri en rewriteM3u8: usa new URL.
- Negativa de 7 días por fallo de red en la búsqueda de base.ts: la búsqueda usa fetchSearchBody, que propaga el error y no escribe la negativa. Solo vale para las fuentes que usan esa búsqueda; Pandrama la sobrescribe y sí tiene el fallo (C10).
- Inyección de ypg_chal: no existe.
- Test de goplay y goplayCookies: no existen en local.
- DOM en tsconfig como riesgo real: teórico.

No aplica en local (solo en el repo externo):

- Workflows deploy-cloudflare.yml, main.yml, post-deployment-tests.yml, deno-check.yml.
- deno/byse.ts (anti-bot, PoW, attest forjado). CRÍTICO en el externo.
- src/sources/goplay.ts, src/sources/goplay/client.ts, src/debug/goplay.ts (puppeteer, listeners tardíos, jar de cookies).
- src/lib/render.ts: cookies de goplay, cooldown 429.
- WORKER_BASE_URL, la URL stremio-doramas.yana-stoya8.workers.dev y lulu\\.st en la denylist del externo.
- BYSE_SHAPE_RE, stream:v34, sort de dexpress, streamMediaInfo: diferencias de versión.

---

## 9. Tests no mencionados en el análisis anterior

tests/bingeGroup.test.ts, tests/deno/hlsPlaylistValid.test.ts, tests/install.test.ts, tests/isPlaylistUrl.test.ts, tests/lib/isFinalMediaUrl.test.ts, tests/lib/relayFlag.test.ts, tests/lib/relayInvariant.test.ts, tests/lib/streamHosts.test.ts, tests/routes/cacheClear.test.ts, tests/services/streamLinks.test.ts.

---

## 10. Comprobado en vivo y pendiente

Comprobado el 2026-12-24:

- El Deno desplegado sirve cualquier URL sin restricción (P1).
- El relay de Deno está apagado: /hls y /embed responden 503. P7, F1, F2, F4 y F17 no son explotables mientras siga así.
- Tudorama: en 4 de 5 series de temporada 2, la URL forzada a -s1x existe (D1).
- OneTouch: el formato "-_." es correcto (D9).
- tsc sin errores; 232 tests pasan y 13 se omiten.
- Tests en vivo: 11 de 13 fuentes pasan. dexpress no devolvió catálogo (error 521 a través de un proxy) y yandi no devolvió la ficha de "sentencing". Una sola ejecución: puede ser transitorio.

Pendiente:

- Configuración del Worker en producción (RELAY_ENABLED, mediaflow, Browser Rendering, Cloudflare Access). Su URL no está en el repo. De ella depende P2 y la gravedad de P3 a P6.
- Plan de Cloudflare del Worker (T3, T6).
- Si los CDN de OneTouch y Pandrama exigen Referer (D10, D11).
- Si Streamtape liga la URL firmada a la IP (D6).
- Comportamiento de Stremio con = crudo en extras (O6).
- Latencias reales de T1 y T2.

Documentación por corregir:

- CLAUDE.md dice que la allowlist de /fetch está activa; está comentada. También lo dicen deno/README.md, docs/ENDPOINTS.md:234 y la cabecera de deno/fetch.ts.
- CLAUDE.md dice que el Worker tiene 30 s de muro. Cloudflare no fija límite de duración en peticiones HTTP mientras el cliente siga conectado.
- CLAUDE.md describe epmap:v1nx como activa; nunca se escribe (docs/CACHE.md:59 ya lo indica).

## 11. Orden de trabajo recomendado

1. P1: restaurar la allowlist de /fetch. Es la única exposición comprobada en producción. Debe incluir todas las fuentes activas y devcorp.me (API de OneTouch).
2. P2, P4 y P5, en el Worker (P3 ya resuelto): quitar la contraseña de la respuesta de /debug-extractor y autenticación en /debug* y /cache-clear.
3. D1 (temporada real en el rescate de Tudorama) y C10 (Pandrama no debe convertir fallos de red en "sin resultados"). Limpiar después epmap:v1:tudorama:* y seriesmap:v2nx:pandrama:*.
4. C2 (no cachear 30 días un fallo de red) y D2 (validar el título en Pandrama).
5. T3, si el Worker está en el plan gratuito.
6. P7, F1 y F17, antes de reactivar el relay.
7. D3, C3 y C5.
8. T-B (test de sincronía de embeds), S1 y T-I.
9. Corregir la documentación indicada en la sección 10.
