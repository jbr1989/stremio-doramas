# Addon Stremio de Doramas

Cloudflare Worker que sirve el protocolo de addon de Stremio (`com.doramasweb.stremio`,
v1.0.0) para **fuentes de doramas**: doramaslat.com, doramedplay.net,
kdramasplay.com (WordPress + tema DooPlay), doramasflix.in (GraphQL), tudorama.com, pandrama.vip, doramasyt.com, doramasub.com y doramaexpress.com. Archivo
principal: `src/index.ts` (router HTTP), con la camada de dispatch a fuentes en
`src/services/` (`catalog.ts`, `meta.ts`, `streams.ts`) y `src/services/alldoramas.ts`, las rutas de producción en `src/routes/` (`stremio.ts`,
`install.ts`) y el tooling de diagnóstico en `src/debug/`; más un servicio
auxiliar `deno/fetch.ts` que corre en
**Deno Deploy** (ver notas del proxy abajo; `deno.json` fija su entrypoint). El
Worker se despliega con **Cloudflare Workers Builds** (integración Git del dashboard)
en cada push a `main`; el proxy se despliega con la integración Git de Deno Deploy.
Verificación: `npx tsc --noEmit` (cubre `src/` y `tests/`) y `npm test` (Vitest; suite offline en `tests/`). CI en `.github/workflows/ci.yml` corre ambos en cada push/PR.

## Estructura invariante

Contratos estables. Cambiarlos es trabajo de protocolo y debe cumplir la spec
(https://github.com/Stremio/stremio-addon-sdk/tree/master/docs):

- **Rutas**: `/manifest.json`, `/install` (página HTML; `/` redirige a ella solo si el cliente acepta `text/html`), `/catalog/...`, `/meta/...`, `/stream/...`, más
  `/catalog-all`
  (primera página del catálogo de cada fuente del registry, `?source=` opcional)
  y `/catalog-all-tmdb` (lo mismo + `tmdbId`/`tmdb`/`tmdbScore`/
  `tmdbStatus`/`tmdbVia` por meta; cache-first `tmdb:find:v2:` con negativos
  `{missing}` de 24 h y la escalera de `tmdbLookupByTitle`),
  `/catalog-all-tmdb-result` (lo mismo + la cobertura de cada serie: qué
  fuentes tienen su episodio 1x1) y los endpoints `/debug*`.
  Toda respuesta JSON pasa por `json()` y lleva cabeceras CORS.
  El inventario completo (Worker + servicio Deno, con caché y presupuestos)
  está en `docs/ENDPOINTS.md`, los diagramas de ejecución en `docs/FLUJOS.md`
  y el inventario de la caché KV en `docs/CACHE.md`.
- **Dos catálogos en el board**: `alldoramas-directory` («Todos los
  Doramas», `src/services/alldoramas.ts`: consolida las 13 fuentes activas en round-robin con
  dedupe y tope de 100 ítems/página; dropdown de géneros maestros + `"Solo
  <fuente>"`) y `tmdb-doramas` («Doramas (TMDB)», `src/lib/tmdb/catalog.ts`:
  novedades de las fuentes —mismo fan-out y misma ventana que el
  consolidado— convertidas a ficha TMDB por búsqueda de título → ids
  `tmdb:{id}`; máx. 40 búsquedas de red por petición (solo cuentan los fallos
  de KV, así la página se completa en 2-3 visitas) y se descarta lo que no
  tenga ficha o cuyo score sea <0,5). Los ids
  `<fuente>-directory` ya no se declaran, pero `src/services/catalog.ts` los sigue
  resolviendo para clientes con el manifest cacheado; `/debug-all` usa los
  `catalogId` de `SOURCES`.
- **Identidad canónica de serie**: `src/lib/identity/seriesIdentity.ts` resuelve
  `{ tt, tmdbId, nombres ES/original, año }` desde un id IMDb, un `tmdb:` o el
  índice `seriesinfo:v1:{videoBase}` que escribe `metaRoute` (el slug del
  episodio NO siempre contiene el de la serie: dyt `…-latino-1x1` vs
  `…-latino-sub-espanol`). El fan-out de `src/services/streams.ts` pide a cada fuente
  que busque la serie con esos nombres (`getCatalog({search})`), puntúa con
  `src/lib/titleMatch.ts` y saca el id del episodio de su `getMeta`;
  `src/lib/identity/seriesMatch.ts` cachea `seriesmap:v2:{prefix}:{tt|tmdb}` (24 h) y
  una negativa de 7 d. Si no hay identidad o la resolución falla se cae al slug
  canónico de siempre. Todo el matching (títulos visibles y slugs) vive en
  `titleMatch.ts`: una sola copia de stopwords/tokenizado/scoring.
- **Matching TMDB** (`src/lib/tmdb/client.ts` + `match.ts`, `tmdbLookupByTitle`): la
  escalera, en orden y solo mientras el paso anterior no resuelva —
  1) `/search/tv` en `en-US` (el título de los sitios suele ser el inglés;
  con es-ES TMDB devuelve el nombre doblado y el score contra
  `name`/`original_name` daba 0 — "Our Sticky Love" vs "Acaramelados");
  2) score contra todos los `names` de la ficha (es-ES, original y
  `alternative_titles`, que `tmdbSeriesById` pide con `append_to_response`)
  sobre los 10 primeros resultados; 3) si ninguno puntúa, ficha de los 4
  primeros candidatos **de país del addon** (KR/CN/JP/TW/TH/HK/…) — ahí están
  los nombres doblados; 4) si la búsqueda devuelve 1-2 resultados y ninguno
  puntúa se acepta el primero (TMDB ya hizo el match bilingüe: "Grupo de
  Estudio" → "Study Group"); 5) título base (`X: subtítulo` → `X`,
  `Temporada/Season N` y `(YYYY)` fuera) y título sin el número final, que
  debe ser una temporada real de la ficha ("Shadow Detective 2" → "Shadow
  Detective"); 6) pista de slug (`tmdbSlugHint(meta.id)`: "yunchus-vengeance"
  → "Yunchu's Vengeance") con score tolerante al posesivo.
  Los pasos 4, 5-número y 6 son heurísticas: se aceptan sin score pero solo
  sobre fichas de país del addon, y se registran en `matchVia`
  (`single`/`slug`/`score`) para que el fallo sea visible en
  `/catalog-all-tmdb`. El score y el título contra el que se calculó se
  guardan con la ficha (`matchScore`/`matchTitle`/`matchVia`); claves
  `tmdb:find:v2:` (ficha 30 d, negativo 24 h, o 1 h si se descartó un candidato con 404) y
  `tmdb:series:v2:` (ficha 30 d, 404 1 h). Un fallo
  de red no se cachea. `normTitle` quita el posesivo inglés ("Yunchu's" →
  "yunchu") para que el slug y TMDB casen.
- **Cobertura por serie TMDB** (`src/lib/identity/coverage.ts`):
  `/catalog-all-tmdb-result` **pivota** el volcado: una fila por serie TMDB
  (top-level `series`, ordenada por fuentes encontradas) y dentro
  `sources: {prefijo: id del episodio 1x1}` con lo que sí la tiene, más
  `absent: {prefijo: motivo}` (`no-series`/`no-episode`/`error`/`timeout`)
  y `from: [ids de catálogo]` que apuntan a esa serie; los metas sin TMDB van
  aparte en `unmatched`. No toca
  extractores — usa `resolveEpisodeResolutions` (`src/lib/identity/seriesMatch.ts`,
  la fan-out de `/stream` que `resolveEpisodeIds` filtra a los aciertos) →
  `resolveSourceEpisode` por fuente (búsqueda por título + `getMeta`), así
  que cada pasada calienta `seriesmap:v2:` y la siguiente resolución real de
  `/stream` sale de KV. El resumen se guarda entero en
  `tmdb:cover:v1:{tmdbId}` (24 h, alineado con `seriesmap`, o 1 h si alguna
  fuente dio `timeout`/`error`; los negativos
  por fuente ya viven 7 d en `seriesmap:v2nx`). Presupuestos en la ruta:
  `?cover=` series nuevas por petición (6 por defecto, máx 40, `0` = solo
  KV), deadline de 22 s y concurrencia 3, porque cada serie cuesta 1 búsqueda
  + 1 `getMeta` por fuente (≈24-36 subrequests con 12 fuentes): cubrir el
  catálogo son ~15-20 visitas con `?cover=20` y luego 0 red. `?tmdb=<id>`
  cubre una sola serie sin volcar el catálogo y `?limit=` recorta metas por
  fuente antes del pivote (el detalle por fuente pesa ~1,4 KB por meta). Es
  diagnóstico: nada de esto se declara en el manifest.
- **Filas "no devuelve nada" en streams**: `/stream` termina con una fila
  por fuente consultada que devolvió 0 streams (`sourceRows` en
  `src/services/streams.ts`; `getStreams` devuelve `{streams, sources}` con
  `count`/`ok`/`label`/`siteUrl` por prefijo). Stremio exige una fuente
  válida en cada stream (stremio-core deserializa `StreamSource` con un enum
  untagged), así que la fila es `{name, title, externalUrl: siteUrl}` — nunca
  un objeto sin url/infoHash/ytId, que invalida la lista entera — y lleva
  **solo** `title`. `siteUrl` es atributo de `SourceBase`. La caché
  `stream:v5:` solo se escribe si hay streams reales, para que un fallo total
  no quede 30 min cacheado como "vacío".
- **Esquema de IDs** (prefijos `idPrefixes: ["dlat:", "dplay:", "kplay:", "dflix:", "tudorama:", "pandrama:", "dyt:", "dsub:", "dexpress:"]`):
  - `dlat:{slug}` / `dplay:{slug}` — meta de serie.
  - `dlat:{slug}-1x{N}` / `dplay:{slug}-1x{N}` — streams de episodio
    (validado con `/-\d+x\d+$/`, página fuente `/episodes/{slug}-1xN/`).
  - `kplay:series:{slug}` / `kplay:movie:{slug}` — meta (páginas `/series/` y `/peliculas/`).
  - `kplay:ep:{epSlug}` / `kplay:movie:{slug}` — streams de episodio/película
    (páginas `/episodios/{epSlug}/` y `/peliculas/{slug}/`).
  - `dflix:{slug}` — meta; `dflix:{slug}-1x{N}` — streams/episodios.
  - `tudorama:{slug}` — meta; `tudorama:{slug}-s{S}x{E}` — streams de episodio.
  - `pandrama:{id}:{slug}` — meta; `pandrama:{titleId}:ep:{videoId}` — streams de episodio.
  - `dyt:{slug}` — meta/streams.
  - `dsub:{slug}` — meta/streams.
  - `dexpress:{slug}` — meta; `dexpress:{slug}-1x{N}` — streams de episodio (página `/episodio/{slug}-1xN/`).
- **Los objetos stream llevan `title` O `description`, nunca ambos**: stremio-core
  (el núcleo Rust detrás de Android + Web) deserializa `title` como alias serde de
  `description`, así que un objeto con ambos falla como campo duplicado y el cliente
  descarta en silencio todos esos streams ("No streams were found" mientras curl
  muestra la respuesta completa). Verificado en vivo contra web.stremio.com.
- **Cache**: solo KV (`STREAM_CACHE`), nunca estado en memoria — un `Map` a nivel
  de módulo creció sin límite y causó crashes 1101. Los TTLs viven en `TTL`.
- **Presupuesto de tiempo**: el Worker tiene 30s de muro; `fetchHtml` impone 25s.
  Toda llamada de red nueva necesita un `AbortSignal.timeout` explícito.
- **Ruta de fetch de HTML**: los sitios de doramas bloquean el egress del Worker
  a level de red, así que el `fetch` directo desde el Worker no es fiable.
  `fetchHtml` **racea** el directo contra `FETCH_PROXY_URL` (el proxy de Deno
  Deploy `deno/fetch.ts`, la ruta fiable) y toma el primer HTML válido; después
  cae a Browser Rendering (si está configurado) → proxies CORS gratuitos (casi
  todos muertos). Si direct o el relay obtienen **404/410** del upstream
  (`SiteNotFoundError`), `fetchHtml` no prueba ni render ni proxies: la página no
  existe y reintentarla solo quemaría ~16s (esto es el común en streams con slug
  de episodio inexistente en un sitio). Los 403/5xx sí reintentan (bloqueo de CF
  que un proxy puede salvar). El proxy permite solo los dominios de dorama
  integrados (allowlist en `deno/fetch.ts`).
- **Slug mapping entre sitios** (`src/lib/slugmap.ts`): el fan-out de
  `getStreams` reutiliza el epSlug del sitio origen en los otros, pero cada
  sitio nombra sus episodios con su propio slug. Si a doramaslat.com,
  kdramasplay.com o doramedplay.net les da 404, se resuelve el slug correcto:
  buscar la serie por título (`?s=`, scoring de tokens ≥ 0.75 con exigencia de
  ≥2 hits para títulos multi-palabra, stopwords en limpio) → raspar la lista
  de episodios de la página de serie → tomar el slug del SxE pedido; los DOS
  prefijos DooPlay resuelven (`dlat`/`dplay` en `doramas.ts`) — p.ej. un id
  de kplay también puede encontrar su episodio en doramaslat. Se reusa
  con `getKplayStreams`/`getDoramaStreams`. Cache: `epmap:v1:{site}:{titleKey}`
  (mapa `{SxE: epSlug}` de toda la serie, TTL 24h — episodios siguientes salen
  de una lectura de KV) y cache negativa de 1h: `epmap:v1nx:{site}:{titleKey}`
  si el sitio no tiene la serie y `…:{SxE}` si solo falta ese episodio (error de
  red, timeout o lista vacía/incompleta NO la escriben; los adapters avisan de
  los fallos parciales con `onFail`). Presupuesto: el resolve entero va
  en carrera contra 12s y solo corre en el camino de fallo (404), así que el
  camino feliz no paga nada. doramasflix (`dflix`) SÍ participa, con un adapter
  propio NO-DooPlay: la búsqueda es su GraphQL `searchFullDoramas` (por nombre,
  variable `String!`) en vez de HTML, y su `fetchEpisodes` reusa
  `getDoramasflixMeta` (sin TMDB) porque sus slugs de episodio se recomponen
  aritméticamente como `{serieSlug}-{s}x{e}` (detalle: `detailEpisode` valida
  la existencia real después del resolve). Espejo de cabeceras: `fetchGql`
  prueba `Origin/Referer` de doramasflix.in y, ante fallo (red/timeout/HTTP),
  reintenta secuencialmente con doramasia.com, doramasflix.io y
  doramasmp4.io — los 4 son la misma plataforma con el mismo backend
  (`user-api.seriesapi.co`, verificado in-vivo: misma BD, mismos `_id`),
  así que el fallback es de cabeceras, no de URL.
- **Extracción manual-first**: fetch HTTP directo más parse/unpack dentro del
  Worker — sin puente de navegador headless (el puente Render y el import de
  `@cloudflare/puppeteer` causaron caídas/crashes 1101 y ya no existen). La única
  escalada opcional es **Cloudflare Browser Rendering** vía la API REST `/content`
  (`renderPage`), activada por `CF_ACCOUNT_ID` + `CF_API_TOKEN`; renderiza la
  página en el edge de Cloudflare (sin import de puppeteer) como fallback de
  `fetchHtml` cuando el challenge de Cloudflare bloquea el egress directo, y para
  hosts que necesitan JS. Sin variables ⇒ extracción 100% manual; un host sin
  resolver se expone como `externalUrl` (lo abre el cliente del usuario).

## Capa volátil (cambio esperado)

Todo lo que toca el markup de los sitios o un host de video es código de scrape
y se rompe cuando el upstream cambia. Cuando se rompa, arréglalo in situ — no
dejes la variante vieja detrás:

- `parseDoramaCards` / `parseKplayCards` — scrape HTML por regex (catálogo DooPlay).
  `tudorama` se parsea **por bloque `<article>`**, no con un regex global: su
  carta repite el `<a href="/serie/{slug}/">` en el `<h3>`, y un regex global
  volvía a enganchar ese href tras consumir el `alt` de la imagen, dejando el
  slug con el título de la carta siguiente (todo el listado corrido uno).
  El patrón de episodios es idéntico en los 3 sitios WordPress:
  `<li class="dooplay_player_option" data-post data-nume data-type>` → POST a
  `admin-ajax.php` con `action=doo_player_ajax` → `{"embed_url": "…"}` → resolver
  el host del embed (`resolveDoramaEmbed` / `resolveKplayEmbed`).
- **Pandrama**: el sitio es `pandrama.vip` (el `/fetch` de `deno/fetch.ts`
  mantiene `pandrama.vip` y el viejo `pandrama.tv` en su allowlist). Sus
  `alternative_videos` llegan con `src: ""` y un `sealed_src` firmado
  (`/api/v1/videos/{id}/source?expires=…&signature=…`) que devuelve
  `{id, src, type}`: `getStreams` lo resuelve en paralelo con `racerFetch`
  (`minLen: 10`) antes de clasificar cada server (si no, todos los servers se
  saltan y la fuente da 0 streams).
- Extractores por host en `src/lib/extractors.ts` (`extractMp4upload`, `extractHexload`,
  `extractSavefiles`, `extractMixdrop`, `extractStreamwish`, `extractDood`).
  Añade un host nuevo escribiendo otro extractor manual, no buscando un navegador.
  Streamtape no tiene extractor a propósito: su URL final solo sirve en la red que
  la pidió, así que sale como `externalUrl` (ver `DECISIONES.md`).
  **Ojo**: los extractores Worker-side de hosts IP-bound (`extractSavefiles`,
  `extractStreamwish`, `extractMixdrop`) existen SOLO para el endpoint
  `/debug-extractor?url=<embed>` (autodetecta la familia por hostname). Nunca los uses como
  camino primario de streams — producen streams muertos (las URLs firmadas que
  acuñan quedan atadas a la IP del Worker y Stremio, con otra IP, recibe 403).
- **Hosts IP-bound**: savefiles/streamhls y StreamWish se resuelven y se sirven
  íntegramente desde el Deno service (`/savefiles`, `/streamwish`, `/hls` en
  `deno/fetch.ts`), así la extracción y cada segmento comparten la única IP estable
  de Deno; el Worker solo apunta a Stremio hacia `${denoBase}/savefiles?code=…` o
  `${denoBase}/streamwish?url=…` (`denoBase` se deriva recortando `/fetch` del
  final de `FETCH_PROXY_URL`). El CDN HLS de StreamWish (`premilkyway.com`) ya está
  en la allowlist de `/hls`.
- **Interruptor `RELAY_ENABLED` (desactivado por defecto)**: solo `"true"` activa los
  relays de media. Worker: `relayEnabledFromEnv` / `relayBaseFromEnv` (`src/lib/hosts.ts`)
  y `mediaflowFromEnv` devuelven vacío/null sin él, así que Dood, VOE, embeds genéricos
  y KissKH/KissAsia salen como `externalUrl` (KissKH/KissAsia devuelven la página del
  sitio, que `isFinalMediaUrl` clasifica como embed). Deno: `/embed`, `/mp4` y `/hls`
  responden 503 `relay disabled` sin tocar el proveedor; `/fetch` (HTML) sigue activo.
  `denoBaseFromEnv` NO se gatea: lo usa el scraping de HTML vía `/fetch`. Decisión
  del 2026-12-24: el relay sale apagado por defecto; en producción hay que definir
  `RELAY_ENABLED=true` en Worker y Deno antes de desplegar, o los streams de relay
  dejan de reproducirse.
- **Relay mediaflow-proxy-light (opcional, `MEDIAFLOW_URL` + `MEDIAFLOW_API_PASSWORD`, requiere `RELAY_ENABLED=true`)**:
  `src/lib/mediaflow.ts` construye URLs hacia un Docker self-hosted (por ahora en
  LAN, `http://192.168.6.6:8888`). Sin `MEDIAFLOW_URL` todo cae a `denoBase`/
  `externalUrl` como antes. Cuando está configurado: (1) los MP4 de la familia Dood
  (tras `extractDood` del Worker) se relayan por `/proxy/stream` con
  `h_referer`/`h_origin`/`h_user-agent` (Range/206 verificado) en vez de
  `${denoBase}/mp4`; (2) los embeds mixdrop reconocidos por
  `mediaflowHostForEmbed` (probado con `mixdrop.top` y `m1xdrop.bz`) se sirven vía
  `/extractor/video.mp4?host=Mixdrop&…&redirect_stream=true`, antes de la rama
  una regla genérica `/e/<code>` (ya eliminada); (3) fallback de
  StreamWish si no hay Deno. Solo se exponen extractores verificados en vivo:
  Voe/Okru/Streamtape/FileLions fallaron en la prueba local (no añadirlos sin
  re-verificar). `/debug` muestra `mediaflow` y `/debug-extractor` devuelve
  `mediaflowUrl` para mixdrop/dood.
- `unpackPacker` revierte el packing `eval(function(p,a,c,k,e,d){…})` de Dean
  Edwards — reúsalo para cualquier host que mande su config así. Existe una copia
  en `deno/fetch.ts` para StreamWish; las dos copias hoy no resuelven el diccionario
  igual (uno usa `words[i] || k`, el otro encadena fallbacks) — unificarlas antes
  de fiarse del caso límite.
- `findMediaUrl` + `decodeVoe` + `isDecoyUrl` — detección de MP4/HLS directo y de
  enlaces señuelo dentro del HTML de un embed; los usan `/debug-host` y el filtro
  de streams de `src/routes/stremio.ts` (la extracción vive en `src/services/streams.ts` y `src/lib/extractors.ts`).
- `/debug-extract?id=…` corre el fan-out completo de streams para un id concreto,
  y `/debug-extractor?url=` sondea un embed concreto (autodetectando extractor) —
  úsalos para diagnosticar fallos de extracción en el Worker desplegado.
- `/debug-all` (src/debug/check.ts, `DEBUG_SOURCES`) es el chequeo dinámico de las 7
  fuentes: por fuente toma las series recientes de su propio catálogo
  (`getCatalog`), las expande a episodios vía `getMeta` (los catálogos traen
  ids de serie; `debugIsEpisodeId` valida el formato por fuente) y llama al
  getter de esa fuente con esos IDs reales — a diferencia de
  `/debug-extract`, que mezcla el fan-out de todas. Default `n=10`
  episodios/fuente (≈5 series × 2 eps), expansión y checks con tope de
  concurrencia (`DEBUG_CONCURRENCY=3`) y techo de 45 s por chequeo. Salida
  plana: una fila por episodio con `sample` (`debugServerOf`: `title` →
  `externalUrl` → hostname de `url`; `debugTipoOf`) siempre; `?ids=` hace
  override manual. Cuidado en CF Workers free: ~100 subrequests/invocación de
  este chequeo. Los hosts de la familia Cloudflare-challenge
  (`CHALLENGE_HOSTS_RE` en src/lib/hosts.ts: dsvplay/do7go/playmogo) van por fast
  path directo sin cascada de proxies; `extractMp4upload` descarta sin fetch
  los `embed-undef.html` (archivo borrado upstream).
  `/debug-extractor?url=<embed dood>` sondea la rama Dood de `extractDood`.

## Familia Dood (do7go/playmogo/dood.*) — NO es StreamWish

Son MP4 progresivos, no HLS. Verificado con el embed `/e/iw92kudnsi8r`:
el HTML server-side del embed trae en claro la llamada
`$.get('/pass_md5/<hash>/<code>')` (con expiry horneado); ese GET devuelve
texto plano con la base del CDN (ej. `https://xx.cloudatacdn.com/path/foo~`) y
el player le concatena 10 chars random + `?token=<code>&expiry=<ms>` (función
`makePlay()`). El MP4 final **exige `Referer` del propio host del embed y NO
es IP-bound** (con Referer responde 206 sin token query). Flujo:
`extractDood` (src/lib/extractors.ts, usa `fetchHtml` que cae a Browser Rendering
si hay challenge) → rama `DOOD_HOSTS_RE` en `addEmbedStreams` y en el loop de
pandrama → stream `url = ${denoBase}/mp4?url=…&r=<origin>` → relay `/mp4` en
deno/fetch.ts (pasa el `Range` del cliente, sin timeout para no cortar el
body; allowlist `doodMp4HostAllowed`). Si `MEDIAFLOW_URL` está configurado, el
relay es `${MEDIAFLOW_URL}/proxy/stream?d=…&h_referer=<origin>&h_origin=<origin>&h_user-agent=<UA>`
(`mediaflowStreamUrl`, 206 con Range verificado); sin denoBase ni mediaflow
queda como externalUrl. Sincronizado con la allowlist de /mp4 en deno/fetch.ts.

## Allowlist de StreamWish (un contrato, 2 copias)

La regex canónica vive en `STREAMWISH_HOSTS_RE` (`src/lib/hosts.ts`) y las fuentes
la comparten (directamente `pandrama.ts` o vía `addEmbedStreams`). Debe
quedarse idéntica a la allowlist de `/streamwish` en `deno/fetch.ts`:

```
streamwish|embedwish|wishfast|sfastwish|swishsrv|streamaly|streamis|flaswish|luluvdo|lulu\.st
```

(`do7go|playmogo` salieron — son familia Dood, van por `/mp4` con
`DOOD_HOSTS_RE`; `dsvplay` también es Dood.)

Un host que el Worker enruta al proxy pero que Deno rechace muere con un 403
silencioso (stream muerto sin log en el Worker) — históricamente pasó con
`streamaly|streamis|flaswish` y fue la causa del bug de `kplay`. Si añades un
host, complétalo en las 2 copias en el mismo commit (el Worker y el Proxy se
despliegan por separado).

**Gates de la familia filelions (lulu)**, verificados con sondas reales:
el master m3u8 vive en `cdn-tnmr.*` (también permitido en `hlsHostAllowed`
del `/hls` de Deno), y variantes/segmentos exigen **Referer = la URL del
embed exacta** (`https://luluvdo.com/e/<code>`) con **UA Chrome desktop** —
por eso `handleStreamwish` pasa `r=<embed>` en el rewrite y `handleHls`
reintenta con UA Chrome si el móvil recibe 403. Los espejos "clásicos" de
StreamWish siguen con `Referer: streamwish.top` y UA móvil.

## Problema conocido (no "arreglar" a ciegas)

**[Resuelto el Código oct. 2026]**: el antiguo bug de `kplay` sin streams
(`do7go.com` → `playmogo.com`, espejo de StreamWish con challenge de Cloudflare,
ausente en ambas allowlists) se cerró unificando las 4 copias de la allowlist
(los 3 sites + Deno Proxy ya aceptan `do7go|playmogo` junto a
`streamaly|streamis|flaswish`). **Aún falta validar en producción** tras ambas
redespecies (Worker + Deno Deploy): si el edge de Deno recibe el challenge
Cloudflare de do7go/playmogo, la playlist no se resolverá y hará falta
Browser Rendering como último recurso. Y limpiar la caché afectada con
`/cache-clear?key=stream:v3:kplay:ep:{slug}` (las entradas viejas guardan el
fallback `externalUrl`).

## Reglas

- Un solo deployer: Cloudflare Workers Builds (integración Git del dashboard).
  No añadir un workflow de GitHub Actions con `wrangler deploy` — haría
  doble-deploy en cada push a `main`.
- Sin archivos de backup commiteados (`*.bak`); el historial de git es el backup.
- Eliminar el código reemplazado — extractores muertos y variables de entorno sin
  uso son ruido, no redes de seguridad.
- Bump de `MANIFEST.version` en cambios visibles para el usuario.
