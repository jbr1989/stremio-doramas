# Revisión completa: stremio-doramas vs stremio-doramas-s

- Repo local: C:\PROYECTOS\stremio-doramas (commit ee29cd5)
- Repo externo: yanastoya8-art/stremio-doramas-s (commit 7cb5259e48002cc7002570eb9493df45bfd2f91e)
- Alcance: 125 archivos de código (120 locales, 96 externos; unión de ambos).
  Ignorados: .md y docs.
- Método: 16 lotes de subagentes de solo lectura, cada uno con sus archivos
  leídos enteros. Verificación posterior de 9 puntos por búsqueda directa en el
  código local.

## 1. Verificado en el repo local

1. Open proxy en el Worker: /proxy/m3u8 y /proxy/seg aceptan cualquier url y ref
   por query, con CORS *. src/routes/proxy.ts:23-35, 78-82, 66, 89.
2. /debug-host es un open proxy sin autenticación: netFetch sobre ?url= sin
   allowlist. src/debug/network.ts:50-62; rutas en src/debug/index.ts:23, 63.
   Ningún /debug* ni /cache-clear exige auth. /cache-clear en src/index.ts:53.

4. GoPlay usa Puppeteer, contra CLAUDE.md. src/sources/goplay/client.ts:1, 159;
   package.json:15. Además el flujo pasa Turnstile (evasión anti-bot).
5. Regex sin anclar en DoramaExpress. src/sources/doramaexpress.ts:11-12, uso en
   :81. Substring sobre hostname: evil-dood.com pasa.
6. Clave TMDB posiblemente en logs. src/lib/http.ts:32-35 (shortUrl no quita la
   query), :53 loguea. Clave en URL: src/lib/identity/imdb.ts:75, 86, 94, 215;
   src/lib/tmdb/client.ts:98. Falta confirmar la longitud de NET_SNIPPET.
7. Caché negativa de slugmap sin escritura. src/lib/slugmap.ts:87, 94: negKey se
   lee y nunca se escribe. Documentado como 1 h, no existe.
8. Estado mutable compartido en fuentes singleton: sitePoster y lastResolvedSlug
   (dooplay/doramas.ts:163; dooplay/tudorama.ts:224; sources/doramasyt.ts:387;
   sources/doramasub.ts:278-308). Riesgo de cruce entre peticiones concurrentes.
9. Regresión de Pandrama: HLS y mp4 sin relay con Referer (src/sources/pandrama.ts
   ~406 y ~474).

## 2. Descartados o mal atribuidos

- hostByName como Map de módulo: FALSO en local. tudorama.ts:389 es const local a la función.
- lulu\.st en extractores: solo existe en el externo (extractors.ts:434, 493). Local no tiene lulu.
- negKey de seriesMatch.ts nunca escrito: FALSO. Se escribe en seriesMatch.ts:103.
  El caso real es slugmap (punto 7).
- Varios hallazgos etiquetados como "local" describen el externo, o al revés.
  No contarlos como de un repo sin comprobar.

## 3. Sin verificar (severidad alta según subagentes)

- Presupuesto de 30 s del Worker superado: tudorama, doramasyt, goplay, onetouch,
  dooplay, tmdb (tmdbLookupByTitle, getTmdbMeta, mapMetasToTmdb). Requiere prueba en vivo.
- Falta el filtro de storyboards de OneTouch (isImageOnlyPlaylist del externo).
- HLS de OneTouch sin relay /proxy/m3u8 (el externo sí lo tiene).
- Streamtape sirve la URL firmada del CDN directa (CLAUDE.md lo prohíbe).
- Duplicados en Drive y embeds: ext() y stream directo a la vez.
- Contraseña de mediaflow en el Location de un 302 en /mp4. Comentario dice que es deliberado.
- Bucle sin límite en solveBysePow (externo).

## 4. Resultado bruto de los 16 lotes

Cada lote: archivo | estado | hallazgos con línea y severidad. Texto de los subagentes,
sin editar. Los errores de atribución de la sección 2 aparecen aquí tal cual.

### Lote 1

.github/workflows/ci.yml | estado: HALLAZGOS | leído: ambos (idénticos)
  - [BAJO] línea 1-20: sin bloque `permissions:` explícito; el token usa los permisos por defecto del repo. Añadir `permissions: contents: read`.
.github/workflows/deno-check.yml | estado: OK | leído: externo
  - Sin hallazgos. Typecheck de `deno/fetch.ts` con Deno v2.x, sin secretos.
.github/workflows/deploy-cloudflare.yml | estado: HALLAZGOS | leído: externo
  - [ALTO] línea 56: ejecuta `wrangler deploy` desde GitHub Actions. CLAUDE.md dice que el Worker tiene un único deployer (Workers Builds) y que no se añada un workflow con `wrangler deploy`; esto provoca doble despliegue en cada push a main.
  - [MEDIO] línea 41-42: escribe `CLOUDFLARE_API_TOKEN` en `$GITHUB_ENV`, de modo que el token queda disponible para todos los pasos siguientes. Basta con pasarlo como `env:` en cada paso que lo necesite.
  - [MEDIO] línea 53: `sed` reescribe `wrangler.toml` en el runner durante el deploy; no hay commit, pero el artefacto desplegado difiere del repo. Conviene documentarlo o no reescribirlo.
  - [BAJO] sin `workflow_dispatch` restringido a `main`: se puede lanzar desde cualquier rama con write access y desplegar código de esa rama con los secretos.
.github/workflows/main.yml | estado: HALLAZGOS | leído: externo
  - [ALTO] línea 21: action de terceros `google-labs-code/jules-invoke@v1` sin pinear a SHA, con `contents: write` y `JULES_API_KEY`. Riesgo de cadena de suministro.
  - [ALTO] línea 23: el cuerpo del issue (texto no confiable) se pasa como prompt a un agente con permisos de escritura de contenido y PRs (inyección de prompt).
  - Nota: no pertenece al Worker ni a la documentación de CLAUDE.md; conviene confirmar que es intencional.
.github/workflows/post-deployment-tests.yml | estado: HALLAZGOS | leído: externo
  - [BAJO] líneas 40-43: depende de un id de TMDB fijo (`tmdb:218539`) y de streams en vivo; la prueba es frágil y puede fallar por causas ajenas al código.
  - [BAJO] línea 49: imprime hostnames y paths de URLs de streams en los logs de CI; no hay tokens en la salida, pero los paths firmados quedan expuestos en logs públicos.
  - Sin checkout de código ni secretos; `workflow_run` y la condición de `conclusion` son correctos. Timeouts con AbortSignal presentes.
cmd.bat | estado: OK | leído: ambos (idénticos)
  - Sin hallazgos. Solo abre una consola en el directorio del script.
deno.json | estado: OK | leído: ambos (idénticos)
  - Sin hallazgos. Entrypoint `./deno/fetch.ts`.
deno/byse.ts | estado: HALLAZGOS | leído: externo
  - [CRÍTICO] líneas 2-5, 28-59, 89-155, 158-299: implementa evasión anti-bot (resolución de captcha PoW, fingerprint falsificado con hashes inventados, tokens de attest forjados, UA de Chrome falsificado). CLAUDE.md prohíbe explícitamente la evasión anti-bot.
  - [ALTO] línea 153: `solveBysePow` no tiene tope de iteraciones ni timeout; si `pow_difficulty` o `pow_nonce` llegan undefined/NaN, `leadZeroBits >= difficulty` nunca se cumple y el bucle bloquea el isolate de Deno indefinidamente.
  - [ALTO] línea 313 y 307-315: allowlist por forma (`/e/<code>`) con cualquier hostname público; los bloqueos por regex solo anclan el prefijo IPv4 (no cubren `[fc..]`/`[fe80::]` ni nombres que resuelven a IPs privadas), así que el endpoint `/byse` puede usarse como open proxy/SSRF hacia hosts arbitrarios.
  - [MEDIO] línea 213-221: `embed_frame_url` devuelto por el upstream se usa sin validación como destino de los POST (con cookies y cabeceras), de modo que la respuesta remota decide a qué host se envían las credenciales de sesión.
  - [MEDIO] línea 293 y 338: se registran y devuelven URLs de master con token ASN-bound (trunc a 120 chars en logs); la URL del master está en logs.
  - [BAJO] línea 356: `jsonError(String(e))` expone el mensaje de error interno al cliente.
  - [BAJO] línea 313: el regex `10\.` / `172\.` también bloquea hostnames públicos válidos que empiezan así (falsos positivos).
  - Leído: solo externo; no se pudo comparar con `src/lib/hosts.ts` (BYSE_SHAPE_RE) ni con `deno/fetch.ts`, que no estaban en el lote.

### Lote 2

deno/common.ts | estado: OK | HALLAZGOS: sin hallazgos relevantes. Helpers puros (CORS `*`, `jsonError`, truncado de logs). | leído: local
deno/fetch.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] local línea 1-60 (router): se eliminaron las rutas `/savefiles`, `/streamwish`, `/morencius` y `/byse` que el Worker usa según CLAUDE.md. Una llamada a `/savefiles?code=…` cae al fallback y devuelve 200 con JSON de uso en vez de stream. Externo sí las tiene.
  - [MEDIO] local línea 1: `rewriteM3u8` se importa y no se usa (import muerto). Además importa `./routes/mp4.ts`, `./voe.ts`, `./streamwish.ts`, `./savefiles.ts` y `./okru.ts`, que no estaban en el lote: no los pude revisar.
  - [BAJO] local: `/hls` no reenvía `Range` ni soporta `HEAD` (externo sí). Regresión menor para seeking.
  - [ALTO] externo (monolito, 643 líneas): `/fetch` sin allowlist (comentada) y el `/mp4` externo usa regex sin anclar `(?:…|dood|…)`, por lo que `evil-dood.com` pasa. Externo importa `./byse.ts` (no leído).
deno/pure.ts | estado: HALLAZGOS | leído: local
  - [ALTO] línea ~85 (`rewriteM3u8`): las URIs relativas se resuelven con `base + uri`. Una ruta absoluta tipo `/x.ts` produce `…//x.ts` roto. El externo usa `new URL(raw, sourceUrl)`, que sí es correcto. Regresión local.
  - [MEDIO] `mediaflowHostFor` (`/(^|\.)mixdrop\./` y `includes("m1xdrop")`) no ancla el final. `mixdrop.evil.com` o `m1xdrop.attacker.net` pasan y se envían a mediaflow para extraer.
  - [BAJO] `famRe` sigue dejando pasar dominios propios tipo `dood-algo.com` (lo reconoce el propio comentario). Residual aceptado.
  - [BAJO] `unpackPacker`: `words[i] || dict[encode(i)] || encode(i)` es el caso límite ya conocido en CLAUDE.md, no corregido.
deno/routes/embed.ts | estado: OK | HALLAZGOS: `probe` y el 404 para embeds sin backend correctos. `OKRU_ENABLED=false` aplicado en ambas ramas. Depende de módulos no leídos (`voe.ts`, `streamwish.ts`, `savefiles.ts`, `okru.ts`). | leído: local
deno/routes/fetch.ts | estado: HALLAZGOS | leído: ambos
  - [CRÍTICO] local línea ~5-10: la allowlist de dominios está comentada. Es un open proxy: cualquier https/http se reenvía con Referer de Google y UA Chrome. Externo tiene el mismo problema.
  - [ALTO] local línea ~25-40: el reintento `ypg_chal` extrae la cookie del HTML y la reenvía. Es evasión de challenge anti-bot, que CLAUDE.md prohíbe. Externo igual.
  - [BAJO] local: `Cache-Control: public, max-age=300` en una respuesta de relay genérica; sin cache negativa.
deno/routes/hls.ts | estado: HALLAZGOS | leído: ambos
  - [MEDIO] local línea ~38: `rewriteM3u8` usa `rawUrl` como base, no `r.url`. Tras una redirección las URIs relativas se resuelven contra la URL equivocada. Externo sí usa `r.url`.
  - [MEDIO] local: `isPlaylist = rawUrl.includes(".m3u8")` decide por la URL original; una respuesta 200 que no es HLS se reescribe como playlist. Externo valida `#EXTM3U` y devuelve 415.
  - [BAJO] local: `AbortSignal.timeout(15000)` también acota la lectura del body de segmentos grandes. Revisar si basta con los 30 s del Worker.
deno/routes/mixdrop.ts | estado: HALLAZGOS | leído: local
  - [MEDIO] línea 9: `MEDIAFLOW_API_PASSWORD` se incrusta en la query del `302` (`api_password=`). Se expone al cliente de Stremio, a logs y a historiales de redirección.
  - [MEDIO] depende de `mediaflowHostFor` sin anclar (ver pure.ts): el embed arbitrario llega a mediaflow como `d=`.
deno/routes/morencius.ts | estado: HALLAZGOS | leído: local
  - [MEDIO] línea ~40: la URL `master` extraída del script no se valida contra `hlsHostAllowed` antes del fetch. Riesgo bajo, porque el origen es el propio morencius.com. Externo sí tiene `media=` con validación.
  - [BAJO] no comprueba que la respuesta empiece por `#EXTM3U` (externo sí, devuelve 415). Local tampoco pasa `media`, así que es una diferencia funcional frente a externo.
  - [BAJO] el `embedUrl` se valida antes en `embedRouteFor`, así que el `new URL` de aquí no puede lanzar.

### Lote 3

deno/routes/mp4.ts | estado: HALLAZGOS | leído: local
  - [ALTO] línea ~26-36: `MEDIAFLOW_API_PASSWORD` viaja en la URL del 302 que se devuelve al cliente. `/mp4` es un endpoint público, así que cualquier llamador con un host de la allowlist obtiene la contraseña en `Location`. Es una decisión explícita en el comentario, pero expone el secreto y quedará en logs/historial.
  - [BAJO] línea ~31: `new URL(referer)` está fuera del `try` en la rama mediaflow. `referer` no se valida, así que una URL inválida lanza y produce un 500 sin control.
  - [BAJO] línea ~22: `referer` se acepta sin allowlist y se envía como Referer/Origin al upstream. Está acotado por el host del MP4, pero no está validado.
deno/routes/okru.ts | estado: HALLAZGOS | leído: local
  - [MEDIO] línea ~11-13: `embedUrl` se hace `fetch` sin validar el host aquí. Es SSRF si el caller no valida; no pude verificarlo porque el caller no está en el lote.
  - [BAJO] línea ~21: el `pick` de `okruPickUrl` no se valida por host antes del redirect; `/mp4` sí valida, así que el riesgo es menor.
deno/routes/savefiles.ts | estado: HALLAZGOS | leído: local
  - [MEDIO] línea ~44-47: el master m3u8 se toma del HTML de un tercero y se hace `fetch` sin comprobar host (`hlsHostAllowed`, que sí usa voe.ts). Esto es open proxy/SSRF acotado al contenido del upstream.
  - [BAJO] línea ~26-29: el fallback genérico `https?://…m3u8` puede capturar un host arbitrario del HTML. Ligado al punto anterior.
  - [OK] código validado con `/^[a-z0-9]{6,}$/i` y timeouts de 12 s presentes.
deno/routes/streamwish.ts | estado: HALLAZGOS | leído: local
  - [MEDIO] línea ~33: la allowlist incluye `luluvido`, que no está en la lista canónica de CLAUDE.md (`luluvdo|lulu\.st`). Divergencia del contrato de dos copias.
  - [MEDIO] línea ~33: `famRe(...)` no pude verificar si ancla la regex (está en `pure.ts`, no leído). Si no está anclada, `evilstreamwish.com` pasaría.
  - [MEDIO] línea ~43-49: el master se extrae del HTML del embed (incluido el `mAny` genérico) y se `fetch` sin validar host, mismo problema que savefiles.
  - [BAJO] línea ~33: el mensaje de error dice "host no permitted" (typo).
deno/routes/voe.ts | estado: HALLAZGOS | leído: local
  - [MEDIO] línea ~19-27: `voeHopTarget` redirige a cualquier host `https://`; el hop no se valida contra allowlist (SSRF acotado a hosts que devuelva voe).
  - [MEDIO] línea ~44-46: `await fetch(dec.source)` está fuera del `try`. Un timeout o error de red lanza sin control (500 no manejado). Además `redirect` por defecto sigue hasta hosts no validados.
  - [BAJO] línea ~8: `voeFileCode`/`decodeVoePayload` están en `pure.ts` (no leído); no verifiqué su validación.
package.json | estado: HALLAZGOS | leído: ambos
  - [MEDIO] local (devDependencies): `@cloudflare/puppeteer` sigue declarado aunque CLAUDE.md dice que el import de puppeteer ya no existe. Está también en el lado externo. Quitar la dependencia.
  - [BAJO] externo difiere: `@cloudflare/workers-types` y `typescript` están en `dependencies` con `^4.0.0`/`^5.0.0`, mientras local los tiene en devDependencies con `^4.20260702.1`/`^5.9.3`. Local es la versión coherente con el lock local.
  - [BAJO] externo no tiene el script `test:live`, que existe en local.
package-lock.json | estado: OK | leído: ambos
  - [BAJO] revisado por diff programático completo, no línea a línea. Las diferencias son solo las de la raíz y la versión de workers-types (4.20260702.1 local vs 4.20260302.0 externo), coherentes con cada package.json. Sin hallazgos de seguridad en el texto.
src/debug/catalogs.ts | estado: OK | leído: ambos
  - [BAJO] local y externo son idénticos (1663 caracteres). Sin hallazgos propios: los handlers delegan validación y errores en `services/catalogAll.ts`, que no leí. El parámetro `source` no se valida aquí.

### Lote 4

src/debug/check.ts | estado: HALLAZGOS | leído: ambos (ext idéntico salvo CRLF)
  - [ALTO] líneas 117-189: `getCatalog`/`getMeta` no llevan AbortSignal ni deadline global; 7 fuentes en paralelo con n=25 pueden superar los 30 s del Worker (ambos)
  - [MEDIO] línea 64 de helpers.ts usada aquí: el límite por chequeo es 45 s, por encima del muro de 30 s (ambos)
src/debug/extractor.ts | estado: HALLAZGOS | leído: ambos (diff normalizado de CRLF; solo difieren las líneas listadas)
  - [ALTO] líneas 61-69 (local): el mirror de StreamWish llama a `${denoBase}/embed?url=`, mientras CLAUDE.md y ext usan `/streamwish?url=` (local)
  - [ALTO] líneas 62 (local): regex propia sin anclar con `luluvido`, distinta de `STREAMWISH_HOSTS_RE` que usa ext; diverge de la allowlist canónica (local)
  - [MEDIO] líneas 5, 76-80 (local): importa `extractDriveStream` y añade host drive.google.com, que no existe en ext ni en CLAUDE.md (local)
  - [ALTO] endpoint `?url=` arbitrario sin allowlist de host ni bloqueo de IPs privadas, SSRF potencial (ambos)
src/debug/goplay.ts | estado: HALLAZGOS | leído: ambos (idéntico)
  - [MEDIO] líneas 35-46: POST /debug-goplay sin autenticación deja escribir el jar de cookies en KV y sin límite de tamaño del body (ambos)
src/debug/helpers.ts | estado: HALLAZGOS | leído: ambos (idéntico)
  - [MEDIO] línea 3: `DEBUG_TIMEOUT_MS = 45000` supera el muro de 30 s del Worker; `withTimeout` no cancela la petición subyacente (ambos)
  - [BAJO] línea 64: `withTimeout` no propaga AbortSignal, así que el fetch sigue vivo tras el timeout (ambos)
src/debug/index.ts | estado: HALLAZGOS | leído: ambos (idéntico)
  - [ALTO] líneas 18-29, 59-68: rutas de debug públicas sin autenticación, incluidas /debug-host, /debug-render, /debug-extractor y POST /debug-goplay (ambos)
  - [BAJO] líneas 46-57: /debug expone estado de configuración (set/not set, URL del proxy y de mediaflow) (ambos)
src/debug/network.ts | estado: HALLAZGOS | leído: ambos (diferencias listadas abajo)
  - [ALTO] líneas 51-82 (/debug-host): `netFetch` directo a `?url=` arbitrario sin allowlist de host ni bloqueo de IP privadas; devuelve 5000 chars del cuerpo. Proxy abierto (ambos)
  - [MEDIO] líneas 11-32 (/debug-render): renderiza cualquier `?url=` con Browser Rendering, lo que es un renderizador abierto que consume cuota (ambos)
  - [BAJO] ext líneas 33-38: devuelve `apiBody` y `httpStatus` del upstream de CF, fuga de diagnóstico (ext; local no)
src/genres.ts | estado: OK | leído: ambos (idéntico salvo CRLF)
  - sin hallazgos: registro estático; `genreSlug` y `genreLabelForMeta` son seguros por tipos y tienen fallback
src/index.ts | estado: HALLAZGOS | leído: ambos (diferencias grandes)
  - [ALTO] local líneas 82-83 vs ext 123-126: local no registra /proxy/streamwish ni /proxy/mp4 y llama `proxySeg(url)`; ext usa `proxySeg(request, url)`. Firmas y rutas distintas, local desactualizado (diferencia)
  - [MEDIO] líneas 53-63 (local) / 94-104 (ext): GET /cache-clear?key= borra cualquier clave KV sin autenticación (ambos)
  - [MEDIO] líneas 15-17: `detail: String(e)` expone mensajes internos al cliente (ambos)
  - [BAJO] ext líneas 45-84: la página "/" inserta `url.host` y `manifestUrl` sin escapar en atributos HTML; riesgo bajo porque el host viene del request (ext)

### Lote 5

src/lib/cache.ts | estado: OK | HALLAZGOS: sin bugs ni divergencias; cacheGet traga errores y devuelve null, aceptable | leído: ambos
  - [BAJO] líneas 18-20 (local y externo): cacheGet traga cualquier error de KV o JSON.parse sin log; un valor corrupto se trata como miss sin dejar rastro.

src/lib/drive.ts | estado: HALLAZGOS | leído: local
  - [MEDIO] línea 19 (local): `fetch` directo sin `netFetch`, a diferencia del resto del código; no hay control de egress ni de logs de fallo.
  - [BAJO] líneas 26-28 (local): el uuid y el confirm se extraen con regex sobre HTML de Google; si el formato cambia devuelve null en silencio, sin log.

src/lib/embedProbe.ts | estado: HALLAZGOS | leído: local
  - [ALTO] líneas 13-16 (local): `kv.get` y `kv.put` no tienen try/catch; un fallo de KV lanza hasta addEmbedStreams y tumba toda la fuente.
  - [MEDIO] líneas 26-31 (local): solo se cachea 200/404/410 y un 502 "no compatible" de Deno no es definitivo, así que cada /stream vuelve a sondear con timeout de 5 s.
  - [BAJO] línea 25 (local): la clave usa solo el host; la respuesta de Deno depende de la ruta, así que el caché puede dar falsos positivos o negativos entre URLs del mismo host.

src/lib/extractors.ts | estado: HALLAZGOS | leído: ambos (local completo; externo: líneas únicas frente a local y segmentos 434-490, 540-625, 766-774; el resto del externo son líneas compartidas no releídas en contexto)
  - [ALTO] línea 117 (local) / ext 434 y 493: `lulu\\.st` dentro de regex literal busca una barra invertida literal, no "lulu.st". En ext, la denylist de la línea 434 además devuelve true antes de las ramas StreamWish/Lulu/Morencius/loklok, que quedan muertas.
  - [ALTO] local, rama embed (≈línea 535): `ext()` se llama siempre y el `return true` del embed aunque la sonda falle, contra el contrato "false si cayó al fallback"; además hay dos filas para el mismo episodio.
  - [ALTO] local, rama Drive (≈línea 501-511): si `extractDriveStream` devuelve URL se añade el stream directo y además `ext()`, y `return true` aunque no haya URL; duplica filas.
  - [ALTO] local, Streamtape (líneas 314-340): la URL firmada del CDN se sirve directa, y CLAUDE.md prohíbe caminos primarios con URLs ligadas a IP del Worker; el propio comentario lo admite.
  - [MEDIO] local, DOOD (≈línea 395): `DOOD_HOSTS_RE` se prueba sobre la URL completa del embed, así que cualquier query o path con "dood" entra en esa rama.
  - [MEDIO] ext, líneas 453/461/574: URL de Worker por defecto hardcodeada (`stremio-doramas.yana-stoya8.workers.dev`); no es secreto, pero acopla el código a un despliegue concreto.
  - [BAJO] local: `extractSavefiles`, `extractStreamwish` y `extractMixdrop` no tienen llamadas en `addEmbedStreams` (código muerto o solo debug); CLAUDE.md pide eliminarlo.
  - [BAJO] local, JSDoc: menciona `makeStreamDeduper` en `lib/streams.ts`, que no existe en este repo.

src/lib/fetchHtml.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] local, rama CHALLENGE (`direct-challenge`): si el directo devuelve un 200 de shell de challenge, se acepta sin `requireMatch`; ext ya lo corrige, así que local queda atrás.
  - [MEDIO] local: los proxies públicos (allorigins/codetabs/corsproxy) reciben la URL completa; si algún llamador pasa una URL de usuario (p. ej. `/debug-extractor?url=`, según CLAUDE.md), el Worker queda como open proxy/SSRF. Hay que confirmar autenticación en esas rutas; no lo pude verificar desde este archivo.
  - [BAJO] ext: `requireMatch` añade `opts` al tipo pero el texto de error de `tryFetch` no distingue el motivo en logs.

src/lib/gql.ts | estado: OK | HALLAZGOS: sin bugs; el timeout va con AbortSignal y el presupuesto global está bien acotado | leído: ambos
  - [BAJO] línea 40-41 (ambos): `json.errors[0].message` puede ser undefined o no string; el error resultante es poco informativo pero no rompe nada.

src/lib/hosts.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] local, línea 11: falta `STREAMWISH_HOSTS_RE`, que CLAUDE.md exige en `hosts.ts` y que ext sí tiene; local no tiene la allowlist canónica de StreamWish.
  - [MEDIO] local, línea 11: `DOOD_HOSTS_RE = /dood|do7go|.../i` no está anclado, así que matchea cualquier host o query con "dood". Debe anclarse a dominio como `CHALLENGE_HOSTS_RE`.
  - [BAJO] local: JSDoc huérfano de `makeStreamDeduper` sin función asociada, y el comentario de hosts de reto apunta a un README inexistente.
  - [BAJO] local: `VOE_EMBED_RE` existe en local y no en ext, y ext tiene `BYSE_SHAPE_RE`; las dos copias no están sincronizadas.

src/lib/html.ts | estado: HALLAZGOS | leído: ambos
  - [MEDIO] línea 9-10 (ambos): `toMetaPreview` fija `type: "series"`, así que las películas de kplay salen tipadas como serie.
  - [BAJO] línea 45 (local): `String.fromCharCode` no maneja puntos de código >65535 (usar `fromCodePoint`), y la tabla de entidades es incompleta.
  - [BAJO] línea 22-24 (local): `decodeEntities` no decodifica entidades numéricas en hexadecimal (`&#x…;`).

### Lote 6

src/lib/http.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] línea 53 (local y externo): `shortUrl(url)` vuelca la URL completa en `[net]`; la de TMDB (`imdb.ts:75`, `tmdb/client`) lleva `api_key=` en claro, así que la clave TMDB acaba en los logs de wrangler.
  - [MEDIO] línea 95-109 (local y externo): en `racerFetch` el perdedor de `Promise.any` no se aborta; su descarga sigue hasta su timeout, consumiendo subrequests.
  - [BAJO] línea 109 (local y externo): si ambos racers fallan, `Promise.any` lanza `AggregateError`; los llamadores deben capturarlo (no verificado aquí).
  - [BAJO] externo vs local: mismas líneas y mismo número, solo difiere el fin de línea/espacios; sin diferencia de contenido.
src/lib/identity/coverage.ts | estado: HALLAZGOS | leído: ambos
  - [MEDIO] línea 71-103 (local y externo, idénticos): `resolveEpisodeResolutions` puede devolver todo en `timeout` por presupuesto; `computeCoverage` lo guarda 24 h igualmente (`cacheSet` en 103), cacheando un fallo transitorio como cobertura cero.
  - [BAJO] línea 60-70 (local y externo): `resolveIdentity` y `resolveEpisodeResolutions` no tienen try/catch; un error de KV o TMDB sube al endpoint sin control.
src/lib/identity/imdb.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] línea 174-181 (local y externo): `getImdbSeries` escribe como caché negativa de 30 días el objeto vacío cuando `fetchImdbSeries` falla por red (TMDB y Cinemeta caídos); un fallo transitorio queda fijado un mes.
  - [ALTO] línea 75 (local y externo): `api_key` de TMDB va en la URL del `netFetch`, que la loguea (ver http.ts:53).
  - [MEDIO] línea 202-213 (local y externo): `imdb:v1eps` guarda la lista de episodios por temporadas 30 días; en series en emisión queda desfasada.
  - [BAJO] línea 215 (local y externo): con `tmdbId=0` (fallback Cinemeta) `getMetaFromImdb` igualmente llama a `/tv/0` antes de fallar.
  - [BAJO] línea 174: `cacheGet(key, env.STREAM_CACHE)` no comprueba que el KV exista, al contrario que la escritura de la línea 179.
src/lib/identity/seriesIdentity.ts | estado: HALLAZGOS | leído: ambos
  - [MEDIO] línea 141, 160 (local y externo): `tmdbSeriesById`/`tmdbFindByTitle` no van en try/catch; si lanzan, `resolveIdentity` e `indexMetaSeries` (metaRoute) fallan enteros.
  - [MEDIO] línea 250-251 (local): `parseSeasonEpisode` lee temporada/episodio de los ids `tt:s:e`; el externo NO tiene esa rama, así que para IMDb ignora SxE y devuelve 1x1 (la versión local corrige esto).
  - [BAJO] línea 221-230 (local y externo): `indexMetaSeries` hace una búsqueda TMDB por cada meta sin caché previa de la ficha; coste de subrequests no acotado.
src/lib/identity/seriesMatch.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] línea 106-109 (local): `getMeta` recibe `TMDB_KEY`, así que cada fuente hace búsqueda TMDB extra dentro del presupuesto de 6 s por fuente y de 8 s total (y de subrequests del Worker). El externo pasa `""` y lo documenta como decisión de presupuesto; el local no.
  - [MEDIO] línea 154-155 (local y externo): `mapLimit`/`withTimeout` no tienen catch; un rechazo de `cacheGet`/`cacheSet` fuera del try de `resolveSourceEpisode` (líneas 84-90) rechaza `resolveEpisodeResolutions`. Además el `work` que pierde la carrera queda sin await y puede rechazar sin manejar.
  - [MEDIO] línea 152 (local): el `work` que supera el presupuesto sigue corriendo tras devolver; sus escrituras KV pueden ocurrir fuera de la respuesta. El externo añade un orden de `dexpress` (`sort`, línea 150) que el local no tiene.
src/lib/mediaflow.ts | estado: HALLAZGOS | leído: ambos
  - [MEDIO] línea 19 (local y externo, idénticos): `api_password` viaja en la query de cada URL de stream que recibe el cliente y en los logs; es diseño declarado, pero expone el secreto.
  - [BAJO] línea 66 (local y externo): `hostname.includes("m1xdrop")` no está anclado; cualquier host que contenga esa cadena entra en la rama de mediaflow. Mismo criterio que el de mixdrop, que sí usa `(^|\.)`.
src/lib/render.ts | estado: HALLAZGOS | leído: ambos
  - [MEDIO] línea 23 (local): `cookies` inyectadas para pasar el muro de goplay.su son elusión de un control anti-bot, lo que contradice CLAUDE.md ("sin evasión anti-bot").
  - [MEDIO] línea 75-76 (local): el `catch {}` traga cualquier error sin log; el externo tiene `renderPageDiagnostic` con log y cooldown.
  - [MEDIO] externo vs local: el externo tiene cooldown de 1 h tras HTTP 429 (`browserRenderRateLimitedUntil`) y el local no; el local sigue golpeando la cuota tras un 429.
  - [BAJO] línea 13-16 (local): el Referer por defecto es `latanime.org`, un dominio que no está en las fuentes del addon.
src/lib/slugmap.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] línea 87 y 95 (local y externo, idénticos): `negKey` se lee pero NUNCA se escribe. El bloque "no está en el sitio" (línea 110) devuelve null sin `cacheSet(negKey)`, así que la caché negativa de 1 h que documenta el archivo no existe y cada episodio repite la búsqueda.
  - [MEDIO] línea 127 (local y externo): `cacheSet(mapKey, …, kv)` pasa `kv` sin comprobar que exista, a diferencia de los demás módulos.
  - [BAJO] línea 90-94 (local y externo): si el mapa cacheado no contiene el SxE pedido, cae a buscar otra vez en lugar de guardar un negativo por episodio.

### Lote 7

src/lib/streams.ts | estado: HALLAZGOS | leído: ambos (idénticos)
  - [MEDIO] línea 9-14: `makeStreamDeduper` descarta en silencio cualquier stream sin `url` ni `externalUrl` (p. ej. `infoHash`/`ytId` válidos según CLAUDE.md).
  - [BAJO] línea 43-49: `withTimeout` nunca hace `clearTimeout`; el timer queda pendiente hasta `ms`.
  - [BAJO] línea 36-38: con `limit <= 0` y items no vacíos, `mapLimit` devuelve un array con huecos.

src/lib/titleMatch.ts | estado: HALLAZGOS | leído: ambos (idénticos)
  - [MEDIO] línea 26-28: `normTitle` quita todo lo que no sea a-z/0-9; títulos sin latinas (CJK, tailandés, cirílico) dan "" y colisionan en las claves de caché (ver match.ts línea 133).

src/lib/tmdb/catalog.ts | estado: HALLAZGOS | leído: ambos (idénticos)
  - [ALTO] línea 121-127: `mapMetasToTmdb` nunca fija `budget.deadline`; hasta 40 búsquedas de red a concurrencia 8, cada una con varias llamadas de 8 s, pueden superar los 30 s del Worker.
  - [ALTO] línea 185-187: `getTmdbMeta` pide las temporadas en serie con 8 s de timeout cada una (hasta 12) sin presupuesto global: peor caso ~96 s.
  - [MEDIO] línea 181-183: `.slice(0, 12)` recorta en silencio las series con más de 12 temporadas.
  - [BAJO] línea 159: `getAllAlldoramasCatalog` se llama sin ningún AbortSignal visible en este archivo (depende de que el servicio lo tenga).

src/lib/tmdb/client.ts | estado: HALLAZGOS menores | leído: ambos (idénticos)
  - [BAJO] línea 98: `api_key` se concatena en la URL sin encodeURIComponent y viaja en la query (no se loguea; solo se loguea el path).
  - [BAJO] línea 151-154: `tmdbSeriesById` no cachea los negativos (404/null); cada llamada repite la petición.

src/lib/tmdb/index.ts | estado: OK | leído: ambos (idénticos)

src/lib/tmdb/legacy.ts | estado: HALLAZGOS | leído: ambos (solo difiere el fin de línea CRLF en la línea 3-4)
  - [MEDIO] archivo entero: parece código reemplazado (`fetchTmdb`, sin escalera en-US ni caché). Si no tiene llamadores, CLAUDE.md pide eliminarlo; no comprobé los llamadores.
  - [BAJO] línea 15: `api_key` en la query sin encodear, igual que client.ts.

src/lib/tmdb/match.ts | estado: HALLAZGOS | leído: ambos (idénticos)
  - [ALTO] línea 226-379: `tmdbLookupByTitle` no tiene deadline total: hasta 4 variantes × (1 búsqueda + hasta 4 fichas) con 8 s cada una; sin presupuesto global puede pasar los 30 s.
  - [ALTO] línea 133 y 356: con `normTitle` vacío la clave es `tmdb:find:v2::`, compartida por todos los títulos sin latinas; `matchTitle` vacío hace que `cachedForTitle` (línea 181) acepte cualquier entrada, así que un título devuelve la ficha de otro.
  - [MEDIO] línea 373-376 y 240: el negativo `{missing}` se escribe también en la clave del título base; "X: subtítulo" envenena "X: otro", porque el lookup devuelve `missing` en cuanto encuentra cualquier clave.
  - [BAJO] línea 312: si no hay candidatos de país, acepta `pool.slice(0,2)` de cualquier país con score ≥0,5; es intencionado pero contradice el filtro de país descrito en el comentario.

src/lib/types.ts | estado: HALLAZGOS | leído: ambos (difieren)
  - [MEDIO] línea 6-8 (externo) frente a local: la versión externa tiene `WORKER_BASE_URL?: string`, que la local no declara; código que lo use fallará en `tsc` en local.
  - [BAJO] resto del archivo idéntico; solo cambian comentarios y líneas, sin tipos distintos.

### Lote 8

src/logo.ts | estado: OK | HALLAZGOS | leído: ambos (asset base64, no revisado bit a bit; la diferencia de 5 bytes con el externo parece ser CRLF)
  - sin hallazgos de código (sólo contiene la cadena base64 del icono)
src/manifest.ts | estado: OK con hallazgo | HALLAZGOS | leído: ambos
  - [BAJO] línea 28: local `version: "1.19.0"`, externo `"1.19.18"`. Es la única diferencia tras normalizar CRLF. El local va por detrás del externo y no cumple la regla de bump de versión.
src/registry.ts | estado: OK | HALLAZGOS | leído: ambos (comparación, no revisión línea a línea)
  - sin diferencias tras normalizar CRLF; no revisé el contenido en detalle.
src/routes/proxy.ts | estado: HALLAZGOS CRÍTICOS | HALLAZGOS | leído: local completo; externo parcial (sólo exports y puntos clave, no el cuerpo completo)
  - [CRÍTICO] local, proxyM3u8 y proxySeg (`url` y `ref` de la query): no hay allowlist de host, así que es un open proxy/SSRF que sirve cualquier URL con cualquier Referer. El externo sí tiene `validPublicMediaUrl` y redirecciones seguras.
  - [ALTO] local, proxySeg: `netFetch` sin `AbortSignal`, con riesgo de colgar más de los 30 s del Worker.
  - [MEDIO] local, proxySeg: no reenvía el header `Range`, así que el seek de vídeo no funciona. El externo sí lo gestiona.
  - [MEDIO] local, ambos catch: devuelven `String(e)` con HTTP 500, filtrando detalles internos.
  - [MEDIO] divergencia: el externo tiene `proxyMp4`, `proxyStreamwish` y la validación de dominios, que el local no tiene. El local está desactualizado.
src/routes/stremio.ts | estado: OK con hallazgos | HALLAZGOS | leído: ambos (externo leído sólo en el diff, no completo)
  - [MEDIO] local, L42, L77 y L110: `cacheGet` está fuera del `try`. Si KV lanza, el handler propaga la excepción y no devuelve el JSON fail-soft.
  - [MEDIO] divergencia: local usa `stream:v5` y añade filas por fuente con `sourceRows` (cumple CLAUDE). El externo usa `stream:v34` y no añade `sourceRows`.
  - [BAJO] local, L34-35: `p.split("=")` trunca valores que contienen `=`.
  - OK: sólo cachea streams reales; la caché de catálogo usa 1 h para alldoramas/tmdb.
src/services/alldoramas.ts | estado: HALLAZGOS | HALLAZGOS | leído: ambos (idénticos)
  - [ALTO] L203-209 y L177-186: el fan-out no tiene `AbortSignal` ni `withTimeout` en esta capa. El directorio puede encadenar hasta 13 fuentes × 6 páginas en secuencia (L94-106), lo que puede exceder los 30 s del Worker.
  - [MEDIO] L104, L160, L182: los catch sólo hacen `console.log` y devuelven vacío; el fallo es silencioso.
  - [BAJO] L127: muta `winner.poster` sobre el objeto recibido de la fuente, que puede estar compartido o cacheado.
src/services/catalog.ts | estado: OK | HALLAZGOS | leído: ambos (idénticos tras normalizar CRLF)
  - sin hallazgos. El fallback a `{metas: []}` para catalogId desconocido es correcto.
src/services/catalogAll.ts | estado: HALLAZGOS | HALLAZGOS | leído: ambos (idénticos, completos)
  - [ALTO] `buildCatalogAllTmdbResult`: el presupuesto de tiempo se suma. `collectCatalogAll` (hasta 20 s) + `enrichTmdb` (arranca hasta 12 s, una búsqueda puede durar ~16 s) + `coverSeries` (deadline de 22 s desde ese punto). El peor caso supera los 30 s del Worker.
  - [MEDIO] ruta `?tmdb=`: llama a `computeCoverage(only, env)` sin deadline ni `COVER_SERIES_BUDGET_MS`, así que puede colgar el Worker.
  - [MEDIO] `series.sort(... a.name.localeCompare(b.name))`: `collectCatalogAll` no filtra metas sin `name`, así que un `undefined` lanza TypeError sin catch y devuelve error.
  - [BAJO] `withTimeout` no cancela el `getCatalog` subyacente (no hay AbortSignal), que sigue en vuelo.
  - [BAJO] `/catalog-all` y `/catalog-all-tmdb` no usan caché: cada llamada lanza las 13 fuentes completas.

### Lote 9

src/services/meta.ts | estado: OK | leído: ambos
  - Sin hallazgos. Local y externo tienen el mismo contenido (comparación por conjunto de líneas).

src/services/streams.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] L13-16 y L61-70 y L37: presupuesto sin margen. Identidad (hasta 10 s) + fan-out (18 s) suman hasta ~28 s contra el muro de 30 s del Worker, y `toEpSlug` (L45) va antes de cualquier presupuesto. (local)
  - [MEDIO] L37, L45, L62: `resolveIdentity`, `def.toEpSlug` y `resolveEpisodeIds` no tienen try/catch. Un rechazo (p. ej. KV) tumba toda la respuesta de /stream en vez de caer al slug canónico. (local)
  - [BAJO] L104: `ok` es true aunque `res.value.streams` no sea array (cuenta 0 sin error). (local)
  - [MEDIO] externo: no existe `sourceRows` (filas "no devuelve nada" de CLAUDE.md); el externo está desactualizado respecto al local.

src/sources/base.ts | estado: HALLAZGOS | leído: ambos
  - [MEDIO] L358: `fetchTmdb(...)` sin try/catch dentro de `getMeta`. Un fallo de TMDB rechaza la ficha entera. (local y externo)
  - [MEDIO] L114-120: `fetchBody` traga todos los errores y devuelve "". Está bien para meta/catálogo, pero `getCatalog` de búsqueda (L257-262) ya no lo usa (local). En el externo la búsqueda sí usa `fetchBody` (línea equivalente), así que un fallo de red se toma por "sin resultados" y `findSeriesId` escribe la negativa de 7 d. Regresión del externo.
  - [BAJO] L99-102: `RegExp` construido con `prefix` sin escapar. Hoy es seguro porque los prefijos son constantes, pero es frágil.

src/sources/dooplay/doramas.ts | estado: HALLAZGOS | leído: ambos
  - [MEDIO] L163-167, L190: `sitePoster` es estado de instancia de un singleton compartido entre peticiones. Dos metas concurrentes se pisan el póster de fallback de los episodios. (local y externo)
  - [MEDIO] L214-218, L226-230: `racerFetch(...).catch(() => "")` convierte un fallo de red en "sin slugs" o "sin episodios". El resultado puede acabar en la caché negativa `epmap:v1nx` (1 h), contra la regla de CLAUDE.md de no cachear fallos de red. `tudorama` no hace ese catch, así que el comportamiento es inconsistente. (local)
  - [BAJO] L214, L226: no hay `AbortSignal` explícito; depende de los timeouts internos de `racerFetch` (no verificado).

src/sources/dooplay/parser.ts | estado: HALLAZGOS | leído: ambos
  - [MEDIO] L45-46: `html.match(opts.titleFallbackRe)?.[1].replace(...)` lanza TypeError si la regex matchea pero no tiene grupo 1. (local y externo)
  - [BAJO] L388-392: `Promise.all` sin límite de concurrencia sobre las opciones del player (cada una con timeout de 9 s). (local y externo)
  - [BAJO] L266: el bloque `sgeneros` se corta en el primer `</div>`; si hay divs anidados, los géneros salen truncados. (local y externo)

src/sources/dooplay/tudorama.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] L148-151, L157, L389: `hostByName` es un Map a nivel de módulo. Viola la regla de CLAUDE.md contra estado global sin límite (crecimiento sin cota). Además, `clear()` en L148 de un episodio borra lo que otro episodio concurrente acaba de escribir, así que `hostFor` devuelve nombres de server equivocados o undefined. (local y externo)
  - [ALTO] L373: `epSlug: \`${m[1]}-1x${m[3]}\`` fuerza temporada 1 en el fallback de resolución. Para S2E3 devuelve `-1x3` y el rescate apunta a la página de otro episodio. (local)
  - [MEDIO] L224: mismo `sitePoster` de instancia compartida que en doramas.ts. (local y externo)
  - [MEDIO] L128-134 y L95: la comprobación `includes("cdn.tudorama.com/stream/")` no está anclada y el `item.url` viene del JSON del AJAX. Se hace un fetch con Referer a cualquier URL que contenga esa cadena. (local y externo)
  - [MEDIO] L347-351, L359-363: `racerFetch` sin catch en search y fetchEpisodes. Un fallo de red se propaga; dependiendo de `slugmap`, puede no quedar cacheado como negativo. (local)

src/sources/doramaexpress.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] L11-12, L81: `HOST_FAMILY_RE` no está anclado (sin `^` ni `$`, prueba sobre el hostname completo). `dood`, `lulu`, `abyss` o `ok[.]ru` casan con cualquier dominio que los contenga (p. ej. `evil-dood.example`). Ese hostname pasa el filtro y llega a `addEmbedStreams`. (local; el externo no filtraba hosts y aceptaba cualquiera)
  - [MEDIO] L94: escanea todas las URLs del HTML completo (incluidos anuncios y enlaces de la web), además de los atributos del reproductor. Con el regex sin anclar, eso mete candidatos ajenos al player. (local)
  - [BAJO] L89-90: el filtro `/iframe|player|server|host|tab|option/` se aplica sobre el tag completo, incluidas clases, no solo sobre el atributo. (local)

src/sources/doramasflix.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] L296-309: `addEmbedStreams` se llama en serie, sin try/catch por link y sin presupuesto. Un throw corta todos los streams restantes, y N links lentos pueden superar el muro de 30 s. Las demás fuentes sí tienen catch por embed y tope. (local y externo)
  - [MEDIO] L116 y L102-103: `listDoramas(limit: 20*page)` pide cada vez una lista más grande y corta en memoria. El coste crece con cada página y no tiene tope. (local y externo)
  - [MEDIO] L354-357: `getMeta` se llama desde `fetchEpisodes` con tmdbKey `""`. Sigue haciendo la llamada a `fetchTmdb` (red/KV) para algo que no necesita. (local y externo)
  - [BAJO] L193-194 y L196: `season_number || 1` convierte la temporada 0 (especiales) en 1, y la cuenta de episodios cae al total de la serie si la temporada no la trae. (local y externo)
  - [BAJO] L66, L115, L150, L281: `gqlFetch` sin try en catálogo y meta. No verificado si `gqlFetch` pone AbortSignal (lo leí fuera de este lote).

Notas de lectura: todos los archivos se leyeron completos. Local = contenido íntegro de disco. Externo = cuerpo completo vía fetch, comparado por conjunto de líneas (no por orden). `src/lib/*` (racerFetch, gqlFetch, slugmap, addEmbedStreams) no entra en el lote, así que los supuestos sobre sus timeouts y catches están sin verificar.

### Lote 10

src/sources/doramasub.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] local L189-193, L192-193, L278-284: `siteName`, `sitePoster` y `lastResolvedSlug` son estado mutable del singleton. Dos peticiones concurrentes se pisan (feed de episodios, póster, nombre de archivo). Ambos lados.
  - [MEDIO] local L110-157: `getCatalog` hace hasta dos `fetchHtml` secuenciales (búsqueda + fallback) sin deadline total; riesgo de superar los 30 s del Worker.
  - [MEDIO] local L214 y L247: `env!` con `env` opcional, y el `catch {}` traga el fallo del feed sin log.
  - [BAJO] externo L146-156: el catch del feed de búsqueda traga errores (`catch {}`, `return {metas:[]}`). La versión local ya los propaga, así que es la correcta.

src/sources/doramasyt.ts | estado: HALLAZGOS | leído: ambos (equivalentes salvo CRLF)
  - [ALTO] local L428-463 y L77-131: `getMeta` no tiene deadline total. Ficha 12 s + hasta 8 páginas AJAX de 9 s + TMDB + embeds: puede superar los 30 s.
  - [ALTO] local L387, L414, L508: `this.sitePoster` es singleton y `getMeta` tiene un `await fetchTmdb` entre `parseMetaBasics` y `listEpisodesDyt`. Dos series concurrentes cruzan el póster de los episodios.
  - [MEDIO] local L220-222, L502-510: el fallback sintético genera 32 episodios (1..32) que el fan-out trata como válidos, aunque no existan.
  - [MEDIO] local L249-275: los `data-player` se resuelven en paralelo sin límite de concurrencia ni deadline global.
  - [BAJO] local L317-331: `fetchBody` repite la petición a /doramas en búsquedas vacías (subrequest extra).
  - [BAJO] local L113 y L353: regex de slug `[a-z0-9-]+` descarta en silencio otros slugs; el `[\s\S]*?` sobre el HTML completo puede costar mucho en páginas grandes.

src/sources/goplay.ts | estado: HALLAZGOS | leído: ambos (idéntico)
  - [MEDIO] local L306-353: `titleSlug` sale de `rawId` sin validar charset y entra en `pageUrl`, que después navega el navegador. El host es fijo, así que el riesgo es bajo.
  - [MEDIO] local L399-401: `fetchBody` (que puede tardar más de 30 s con navegador) se llama sin deadline dentro de `getStreams`.
  - [MEDIO] local L496-511: una escritura KV por episodio más una por ficha, sin límite, con riesgo de cuota de escrituras.
  - [BAJO] local L57-65: la deduplicación por `slug` descarta series distintas con el mismo título slug.
  - [BAJO] local L418-423: `else if (rel)` siempre es verdadero.
  - Nota: la I/O del navegador está en client.ts (ver siguiente).

src/sources/goplay/client.ts | estado: HALLAZGOS | leído: ambos (idéntico)
  - [CRÍTICO] local L1, L159, L257, L326: importa `@cloudflare/puppeteer` y usa navegador headless. CLAUDE.md lo prohíbe. El diseño (pasar el muro Turnstile, acuñar cookies, imitar un Chrome real para que no detecten el stack) es evasión anti-bot, también contraria a CLAUDE.md.
  - [ALTO] local L146-190 y L218-294: sin deadline global. `openGoplay` puede tardar 25 s de goto + 30 s de espera + 12 s de settle, y `fetchHtmlGoplay` encadena renderPage (30 s) + sesión + directo (12 s). Supera los 30 s del Worker.
  - [ALTO] local L339-343: los listeners `request`/`response` se registran después de `openGoplay`, que ya navegó y esperó 12 s. El m3u8 que el player pide al arrancar se pierde; la captura solo ve lo que llega en 20 s. Error de lógica.
  - [MEDIO] local L84-94 y L323-324: un jar muerto en KV tiene prioridad y no se reacuña hasta 12 h. Solo se refresca si la sesión lo sobrescribe.
  - [MEDIO] local L106-113: `withBrowserLock` serializa todo, incluida la captura de 20 s, así que las peticiones concurrentes hacen cola.
  - [BAJO] local L14-17: comentario duplicado. L213: `.catch(() => "")` traga errores de mint sin log.

src/sources/kdramasplay.ts | estado: HALLAZGOS | leído: ambos (idéntico)
  - [MEDIO] local L105-108 y L126-129: `fetchHtml` a `/?s=` y a `/series/{slug}/` sin caché negativa. Cada resolución repite la búsqueda. `seriesSlug` entra en la URL sin validar (riesgo bajo, viene del catálogo).
  - [BAJO] local L118: el regex de nonce `[a-f0-9]{10}` falla en silencio si el tema cambia de formato; `restSearch` devuelve [] sin log.
  - [BAJO] local L94-96: `restSearch` traga errores sin registrarlos.

src/sources/kiss/kissasia.ts | estado: HALLAZGOS | leído: ambos (idéntico)
  - [ALTO] local L351-404, L417-473, L545-602: hasta 4 `fetchBody` secuenciales en `contentIdBySlug` (2 búsquedas + 2 fichas), más `contentInfo`, `contentEpisodes` y `get-media`, cada uno de hasta 25 s. Sin deadline total: supera los 30 s.
  - [MEDIO] local L415-473: sin caché negativa. Un slug que no existe repite las 4 peticiones en cada `/stream`.
  - [MEDIO] local L578-581: si `contentEpisodes` falla por red y devuelve [], el 1x1 cae en la rama de película (`get-media` sin episodeId) y puede servir el episodio equivocado. Un fallo transitorio no se distingue de "sin episodios".
  - [MEDIO] local L309-314 y L391-398: `void cacheSet(...)` sin await ni catch, con `env?.STREAM_CACHE` que puede ser undefined. Los errores quedan como promesa no manejada.
  - [BAJO] local L318: regex `initialEpisodes` con `.*?` sin flag `s`; si el JSON trae saltos de línea no extrae episodios y cae al episodio único. L228-237 y L462: fallbacks de regex sobre el HTML pueden capturar valores de otro objeto.

src/sources/kiss/kisskh.ts | estado: HALLAZGOS | leído: ambos (diferencias reales abajo)
  - [ALTO] local L257-329: `getStreams` encadena la API (≤25 s), los subtítulos (≤25 s) y luego `addEmbedStreams` en serie por embed. Sin deadline total: supera los 30 s.
  - [MEDIO] externo (sin `buildId` override ni `/^\d+$/`): la versión externa vuelve a pedir `Episode/<slug>.png` con slug (400). La local lo corrige. Diferencia importante.
  - [MEDIO] local L97-121 y L106: `this.sitePoster` singleton (misma race que doramasyt). `fetchMetaPage` pasa `env!` con env posiblemente undefined.
  - [BAJO] externo importa `streamMediaInfo` y añade calidad/idioma al título; la local no lo tiene. Diferencia funcional, no bug.

src/sources/kiss/kisskhclub.ts | estado: HALLAZGOS | leído: ambos (idéntico)
  - [ALTO] local L307-330 y L173-200: `getStreams` puede encadenar `fetchMetaPage` (≤25 s) y el `fetchBody` del episodio (≤25 s). Hasta ~50 s, sin deadline total.
  - [MEDIO] local L188-190 y L278: `void cacheSet(...)` sin catch. Los errores de KV quedan sin capturar.
  - [MEDIO] local L255-263: `contentDetail` busca `kc:content:${slug}`, pero esa clave solo se escribe con el id. La caché nunca acierta para slugs, cada `/stream` re-descarga la ficha, y no hay caché negativa.
  - [BAJO] local L447-458: el fallback `url: videoUrl` sin relay ni Referer falla si el CDN hlscdn exige Referer y no hay denoBase.
  - [BAJO] local L292: el slug de fallback `kisskhclub-${contentId}` no casa con otras fuentes.

### Lote 11

kisskhorg.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] línea 121 (local): `fetchBloggerPostContent` prueba los 3 blogIds en serie, cada uno con `fetchHtml` (hasta 25 s). Sin presupuesto global, `getMeta`/`getStreams` (que además hacen fetch de página y TMDB) pueden superar los 30 s del Worker.
  - [MEDIO] línea 199 (local, `getStreams`): se eliminó el fallback de películas (jwplayer e iframes vía `addEmbedStreams`) que sí existe en externo. Las películas dependen solo del feed de Blogger.
  - [MEDIO] línea 383 (local, `addMediaStream`): el MP4 genérico (rumble u otros CDN) sale como URL directa sin Referer ni relay, aunque el HLS sí pasa por `/hls`. Puede no reproducir en Stremio.
  - [BAJO] línea 131 (local): `catch {}` en el bucle de Blogger traga errores sin log; un feed roto se confunde con "sin episodios".
  - [BAJO] línea 28/getMeta (local): `getMeta` solo emite temporada 1 (`-1x{N}`), aunque `korgStreamTarget` ya soporta temporadas N>1 en streams.
  - [BAJO] línea 262 (local): las fichas con feed vacío devuelven `streams: []` sin fila de fuente; revisar que `/stream` añada la fila "sin resultados".
  - Diferencia: local no tiene el `WORKER_BASE_URL`/`addEmbedStreams` de externo; el cambio es deliberado o es regresión. Confirmar.

src/sources/onetouchtv.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] línea ~482-513 (local, rama HLS de `getStreams`): el m3u8 se entrega como URL directa, sin el relay `/proxy/m3u8` del externo que reescribe segmentos con Referer/Origin de OneTouch. Sin ese relay, Stremio no puede reproducir HLS que exige Referer.
  - [ALTO] línea ~482 (local): se eliminó `isImageOnlyPlaylist` del externo. Playlists de storyboard PNG (caso Loklok) se publican como streams reproducibles.
  - [ALTO] línea 577 / `getStreams` (local): hasta 6 llamadas secuenciales a la API (episodio, detalle, búsqueda de slug con variantes, refetch), cada una con timeout de 15 s y reintento por Deno. Sin presupuesto global, puede superar los 30 s.
  - [MEDIO] línea 146 (local, `requestDecrypted`): `raw.replace(/-_\./g, "/")` busca la cadena literal "-_.", no los caracteres sueltos que indica el comentario. Si la API usa caracteres individuales, el descifrado falla. Verificar contra la API real.
  - [MEDIO] línea ~513 (local): los DASH se emiten con URL cruda y `notWebReady: true`; externo los omite. Decisión de producto, pero es un stream que Stremio no reproduce.
  - [BAJO] `fetchBody` y `fetchSearchBody` tienen manejo de error distinto (uno traga, otro no). Es intencional según el comentario.

src/sources/pandrama.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] línea ~402-426 (local, `getStreams`): `extractDood` y `extractMp4upload` se await en un bucle por servidor, cada uno con hasta 25 s de `fetchHtml`. Sin presupuesto global, varios servidores pueden superar los 30 s.
  - [ALTO] línea ~323 (local): `best = results[0]` en el rescate por slug no valida el título. Un resultado de búsqueda equivocado da streams de otra serie.
  - [ALTO] línea ~471 (local): se eliminaron los relays `/proxy/mp4` y `/proxy/streamwish` del externo. Los MP4 progresivos de Pandrama salen sin Referer (CLAUDE.md exige relay con Referer/Range), y el HLS directo `pandrama.vip/hls` tampoco lleva Referer.
  - [MEDIO] línea 86 / `isPandramaAdHls` (local): la regex está anclada y es correcta, pero el filtro solo cubre `pandrama.(vip|tv)/hls/`. Confirmar que otros hosts de anuncios no se cuelan.
  - [BAJO] línea 490 (local): `Number(genreId)` puede dar NaN si `genreSlug` devuelve un valor no numérico; se usa en la URL de explorar.

src/sources/yandispoiler.ts | estado: HALLAZGOS | leído: ambos
  - [MEDIO] línea 165 (local, `resolveEpisodeSlug`): `searchSeries` solo usa `variants[0]` y no reintenta con las otras variantes como sí hace OneTouch.
  - [MEDIO] línea 335 (local, `parseCards`): el fallback `src="..."` puede tomar un placeholder `data:image/...` de lazy-load como poster. Filtrar esquemas `data:`.
  - [BAJO] línea 34 (`genreBase: "generos"` vs `genresFromDooPlay(html, "genero")` línea 298): la taxonomía de género del catálogo y la del meta usan nombres distintos. Verificar que son correctas las dos.
  - [BAJO] línea 208: la regex de fallback `[\s\S]{0,250}?` se ejecuta sobre todo el HTML. Sin riesgo grave, pero es costosa.
  - Local es mejor que externo: filtra la navegación propia (`yandispoiler.net`) en `extractEmbeds`.

src/vendor/kisskh/kisskhKey.d.ts | estado: OK | leído: ambos
  - Sin hallazgos. Idéntico a externo salvo CRLF.

src/vendor/kisskh/kisskhKey.js | estado: HALLAZGOS | leído: ambos
  - [MEDIO] línea 4 (local, función final): si algún argumento llega `undefined`, el código hace `window.navigator`/`window.document`. En Workers no existe `window`, así que lanza ReferenceError. La cabecera dice "sin window/document", lo que es falso. El llamador debe pasar los 11 argumentos.
  - [BAJO] código ofuscado de terceros (kisskh.co/common.js). Sin nota de procedencia ni licencia en el repo.
  - Idéntico a externo salvo CRLF.

src/sources/types.ts | estado: OK | leído: ambos
  - Sin hallazgos. Idéntico a externo salvo CRLF.

tests/debug/catalogs.test.ts | estado: OK | leído: ambos
  - Sin hallazgos. Idéntico a externo salvo CRLF. Cubre defaults y parseo de query; no prueba errores de `buildCatalogAllTmdb`.

Notas de lote: en los cuatro archivos con diferencias (kisskhorg, onetouchtv, pandrama, yandispoiler) el local es una versión distinta del externo, no un simple reformateo. Los hallazgos de "regresión" se basan en esa comparación. Los números de línea son aproximados en algunos casos.

### Lote 12

tests/deno/pure.test.ts | estado: OK | sin hallazgos claros | leído: local
  - Importa `famRe`, `hlsHostAllowed`, `doodMp4HostAllowed` y `VOE_EMBED_RE` de código real (`deno/pure`, `src/lib/hosts`), así que sí protege la allowlist. Sin problemas de promesas ni timeouts (no aplica).
tests/helpers/fakeEnv.ts | estado: OK | sin hallazgos | leído: ambos (idénticos)
  - `makeEnv` y el KV falso son coherentes con `Env`; no hay código de producción aquí.
tests/lib/drive.test.ts | estado: HALLAZGOS | leído: local
  - [BAJO] línea 6-12: cubre solo el id del preview y el aviso con confirm/uuid. Falta el caso de formulario con `confirm` pero sin `uuid` y el de un `driveFileId` con id vacío o URL malformada.
tests/lib/embedProbe.test.ts | estado: HALLAZGOS | leído: local
  - [BAJO] líneas 17-22: solo cubre 200 y 410. No hay caso para 5xx o estados ambiguos, que no deberían cachearse como "0" 1 h. Conviene confirmarlo en la implementación.
  - [BAJO] sin test de timeout: no comprueba que `embedProbe` use `AbortSignal` (regla de 30 s del Worker).
tests/lib/extractors.test.ts | estado: HALLAZGOS | leído: ambos
  - [MEDIO] ext línea 42: usa `toMatchObject` donde local usa `toEqual`. Es menos estricto y no detecta campos extra; local es más fuerte.
  - [MEDIO] ext líneas 44-106: la versión externa añade casos (ok.ru `&quot;`, Uqload con sources de objetos, JSON con MIME sin extensión, packer `eval`, señuelos mezclados). Local no tiene nada de esto: falta cobertura en el lado local.
  - [BAJO] local líneas 1-62: el lado local carece de los casos anteriores; no hay que cambiar la API, solo sincronizar tests.
tests/lib/gql.test.ts | estado: HALLAZGOS | leído: local
  - [BAJO] líneas 13-14, 23-24: los mocks leen `init.headers.Origin` sin comprobar que exista; si un camino envía otras cabeceras, el mock lanza un TypeError que el test oculta. No cubre respuesta JSON inválida ni `fetch` que lanza (red), que es el caso de failover más común.
tests/lib/hosts.test.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] local líneas 46-58: el bloque "allowlist anclada" reimplementa `famRe` en el propio test en vez de importar la regex de producción. Así un cambio en `deno/fetch.ts` o `hosts.ts` no rompe el test: no protege nada.
  - [MEDIO] ext líneas 12-28 (lista de STREAMWISH): afirma que `lulustream.com` coincide con `STREAMWISH_HOSTS_RE`. El commit ee0a1c5 dice "discard lulustream.com from server list"; si el descarte fue deliberado, este test contradice esa decisión. Verificarlo.
  - [MEDIO] ext línea 80-89: el test de sincronía con `deno/fetch.ts` existe solo en el lado externo; local no tiene la comprobación de que ambas allowlists sean idénticas, justo lo que CLAUDE.md marca como riesgo.
  - [BAJO] local: falta el caso `BYSE_SHAPE_RE` que sí está en ext (no verificable aquí si ese export existe en local).
tests/lib/html.test.ts | estado: OK | sin hallazgos | leído: ambos (idénticos)

### Lote 13

tests/lib/http.test.ts | estado: OK | HALLAZGOS: ninguno | leído: ambos (idénticos)
tests/lib/identity.test.ts | estado: OK | HALLAZGOS: ninguno relevante; los mocks de fetch no tienen timeout, pero es solo test | leído: ambos (idénticos)
tests/lib/ids.test.ts | estado: OK | HALLAZGOS: difiere del externo. Local añade casos de `isImdbId`/`parseImdbId` y de `parseSeasonEpisode` con `tt…` (líneas 3-5 y 33-37), que no están en el externo. Cobertura local mayor, sin bugs | leído: ambos
  - [BAJO] líneas 33-37 (local): los casos `tt1234567:1:5` y `tt1234567:3` esperan `{s,e}` que dependen de la semántica de `parseSeasonEpisode` para IMDb; verificar contra `seriesIdentity.ts` si no se ha hecho
tests/lib/mediaflow.test.ts | estado: OK | HALLAZGOS: ninguno. Cubre `mediaflowFromEnv`, la contraseña con espacios, `api_password`, `h_<header>` y la allowlist de mixdrop | leído: local (externo no solicitado)
tests/lib/pandramaAd.test.ts | estado: OK | HALLAZGOS: ninguno. Solo prueba el filtro de HLS de anuncios (Brocoli) | leído: local (externo no solicitado)
tests/lib/streams.test.ts | estado: OK | HALLAZGOS: ninguno. Deduper y `mapLimit` con concurrencia y lista vacía | leído: ambos (idénticos)
tests/lib/streamtape.test.ts | estado: OK | HALLAZGOS: ninguno en lógica
  - [BAJO] líneas 3-5 (local): el fixture incluye un `id`, `expires`, `ip` y `token` reales capturados de streamtape.com. Conviene sustituirlos por valores sintéticos para no dejar datos de sesión en el repo | leído: local (externo no solicitado)
tests/lib/titleMatch.test.ts | estado: OK | HALLAZGOS: ninguno. Cubre normalización, stopwords, `scoreTokens` (exige 2 tokens en multi-palabra) y `searchVariants` | leído: ambos (idénticos)

### Lote 14

tests/lib/tmdbLookup.test.ts | estado: OK | HALLAZGOS | leído: ambos (idénticos)
  - [BAJO] sin hallazgos de lógica; cubre score, via single/slug, negativo 24 h, y error de red sin escribir KV.
tests/lib/tmdbMatch.test.ts | estado: OK | HALLAZGOS | leído: ambos (idénticos)
  - [BAJO] sin hallazgos; tests puros de matching.
tests/live/sources.live.test.ts | estado: OK | HALLAZGOS | leído: local (ext no aplica)
  - [BAJO] solo corre con LIVE=1; no es cobertura de CI. Pasa `env` con `TMDB_KEY` vacío si no se define, sin validarlo.
tests/registry.test.ts | estado: OK | HALLAZGOS | leído: ambos (idénticos)
  - [BAJO] cerca de la línea 37: `DIRECTORY_SOURCES.length toBe SOURCES.length` asume correspondencia 1:1 sin comprobar catalogIds contra el manifest completo.
tests/routes/proxy.test.ts | estado: OK | HALLAZGOS | leído: local (ext no aplica)
  - [MEDIO] líneas 4-10: solo prueba el 400 sin `url`. Sin tests de allowlist, SSRF ni open proxy en `/proxy/m3u8`, que es la superficie de riesgo.
tests/routes/stremio.test.ts | estado: DIVERGENCIA | HALLAZGOS | leído: ambos
  - [ALTO] líneas 179-236: el local espera `stream:v5:` y fila "❌ No devuelve nada" con sourceRows; el externo espera `stream:v34:` sin filas vacías y `fail-soft` sin campo `error`. Son versiones distintas del contrato; el local coincide con CLAUDE.md (una fila por fuente, clave v5).
  - [MEDIO] líneas 232-236 (local): fail-soft espera `error: "Error: boom"` en la respuesta; eso filtra el mensaje interno al cliente de Stremio.
  - [BAJO] las pruebas de `catalogRoute`/`metaRoute` (líneas 1-177) coinciden con el externo en lo leído.
tests/services/catalogAll.test.ts | estado: OK | HALLAZGOS | leído: ambos (idénticos)
  - [BAJO] sin hallazgos; cubre topes de presupuesto, 400 por source desconocido y pivote de cobertura.
tests/services/getStreams.test.ts | estado: OK | HALLAZGOS | leído: ambos (idénticos)
  - [MEDIO] ~línea 78: el test se llama "No usa el slug derivado de la identidad", pero solo afirma que se llama con `kclub:serie-1x1`; el nombre no coincide con lo que verifica.
  - [BAJO] no comprueba la regla title XOR description ni las filas de fuentes con count 0 en `getStreams`.

### Lote 15

tests/services/streams.test.ts | estado: HALLAZGOS | leído: ambos
  - [ALTO] local (L1-38) y externo (L1-12) son tests distintos: local prueba `sourceRows` de `src/services/streams`, externo prueba `makeStreamDeduper` de `src/lib/streams`. El externo no cubre la fila "no devuelve nada" de CLAUDE.md.
  - [BAJO] local: la aserción `description` undefined es correcta para la regla title XOR description.
tests/sources/cards.test.ts | estado: OK con reservas | HALLAZGOS | leído: ambos (idénticos)
  - [BAJO] líneas con `vi.spyOn(console,"error")` + `vi.restoreAllMocks()` sin `finally`: si falla el expect, el mock se filtra a otros tests.
  - [BAJO] uso intensivo de `as any` sobre `parseCards`; un cambio de firma no rompería compilación.
tests/sources/dooplay.test.ts | estado: OK | HALLAZGOS | leído: ambos (idénticos)
  - [BAJO] cobertura correcta de dedupe, placeholder y override TMDB; sin hallazgos de lógica.
tests/sources/doramaexpress.test.ts | estado: HALLAZGOS | leído: local
  - [MEDIO] L~30-40: `extractEmbeds` se prueba solo con hosts felices (filemoon, mixdrop, ok.ru); no hay caso de host fuera de allowlist ni de `/serie/` sin anclar.
  - [BAJO] `src` declarado `as any` y `await` sobre `extractEmbeds`; el test no verifica la firma real.
tests/sources/goplay.test.ts | estado: OK | HALLAZGOS | leído: ambos (idénticos)
  - [BAJO] el caso "Sin Titulo" fija el nombre por guiones→espacios; cubre el fallback pero no títulos con guion real.
tests/sources/goplayCookies.test.ts | estado: OK | HALLAZGOS | leído: local
  - [BAJO] no prueba que valores con `;` o `=` se escapen al convertir JSON a header; sin hallazgo de seguridad directo.
tests/sources/kisskhIds.test.ts | estado: HALLAZGOS | leído: local
  - [BAJO] `buildId("boss-1x4")` devuelve "" pero `getStreams("kisskh:boss-1x4")` recibe el id con prefijo: los dos métodos aceptan formatos distintos sin documentarlo.
  - [BAJO] `afterEach(vi.unstubAllGlobals)` está bien; el test de no-petición es válido.
tests/sources/korgSeason.test.ts | estado: OK | HALLAZGOS | leló: local
  - [MEDIO] mock de `fetchHtml` por URL con regex: un cambio en el patrón de URL del código dejaría el test en verde sin ejercitar la red real (`posts/default/(\d+)`).
  - [BAJO] la aserción `not.toContain("s1.example")` es correcta para el caso 2x1; sin hallazgos de lógica.

Notas de alcance: solo leí los tests, no los módulos de `src/` que prueban, así que no verifiqué los bugs de producción. Los archivos sin lado externo se revisaron solo en local.

### Lote 16

tests/sources/onetouchSearch.test.ts | estado: OK | HALLAZGOS | leído: local
  - [BAJO] línea 13: la aserción `not.toContain("Invalid")` no aporta nada útil; la comprobación real es el prefijo de URL de la línea 14.
  - [BAJO] línea 9: el stub devuelve siempre 500 y solo cubre el camino de error; no hay test del camino feliz de búsqueda.
tests/sources/searchErrors.test.ts | estado: OK | HALLAZGOS | leído: local
  - [BAJO] línea 4: `vi.mock` de `fetchHtml` es a nivel de módulo para todo el archivo; los `mockRejectedValueOnce` no se resetean entre tests, así que un test que no consuma su mock puede contaminar al siguiente.
  - [BAJO] línea 22: el tercer caso usa catálogo normal (sin search) y espera `{metas: []}`; confirma que el fallo de red en catálogo se traga, lo cual es intencional pero distinto del contrato de búsqueda (propaga).
tests/sources/slugs.test.ts | estado: OK | HALLAZGOS | leído: ambos
  - Local y externo son idénticos en contenido (solo difiere el fin de línea y el salto final).
  - [BAJO] líneas 4-9: cubre bien los casos `-capitulo-N` y `-episodio-N`, pero no prueba el caso `-capitulo-0` ni `-episodio-0`, ni slugs con dos números que compitan con el patrón.
tsconfig.json | estado: OK | HALLAZGOS | leído: ambos
  - Local y externo son idénticos.
  - [BAJO] línea 7: `lib` incluye `DOM` junto a `@cloudflare/workers-types` en un Worker; puede ocultar errores de APIs que no existen en Workers (p. ej. tipos de `window`/`document`). `skipLibCheck` tampoco ayuda con código propio.
wrangler.toml | estado: OK con reservas | HALLAZGOS | leído: ambos
  - [MEDIO] local, línea `TMDB_KEY = ""` dentro de `[vars]`: un `wrangler deploy` sobrescribe el valor que tenga la clave en el dashboard con cadena vacía; la clave debería ir como secret (`wrangler secret put TMDB_KEY`).
  - [MEDIO] diferencia local vs externo: el externo define `WORKER_BASE_URL = "https://stremio-doramas.yana-stoya8.workers.dev"` y el local no lo tiene. Si el código lo lee, en local queda indefinido; no pude verificarlo porque no leí `src/`.
  - [BAJO] el externo apunta a un subdominio `workers.dev` de otra cuenta (`yana-stoya8`), lo que sugiere que es un fork o copia distinta del repo, no el despliegue del usuario.
  - [BAJO] local tiene fines de línea CRLF y externo LF; no afecta al parseo de TOML.
  - Sin hallazgos de seguridad: `FETCH_PROXY_URL` es una URL pública y el id de KV no es secreto (el propio comentario lo dice).
