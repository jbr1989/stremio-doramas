# Caché KV — qué se guarda y dónde

Inventario de todo lo que se persiste en `env.STREAM_CACHE` (Cloudflare KV),
con un ejemplo real de casi todas las claves. Revisado el 2026-12-25.
La API está en `docs/ENDPOINTS.md` y los diagramas en `docs/FLUJOS.md`.

En local el KV vive en
`.wrangler/state/v3/kv/miniflare-KVNamespaceObject/*.sqlite` (tabla
`_mf_entries`) y los valores en los `blobs/` hermanos. En producción es el
namespace `STREAM_CACHE`.

## Cómo funciona la capa

| Helper | Comportamiento |
|---|---|
| `cacheGet(key, kv)` (`src/lib/cache.ts`) | `kv.get(key)` → `JSON.parse`. Devuelve `null` si no hay binding, no existe la clave, KV falla o el JSON está roto; los dos últimos casos dejan un aviso `[cache]` en los logs. |
| `cacheSet(key, data, ttlSec, kv)` (`src/lib/cache.ts`) | `kv.put(key, JSON.stringify(data), { expirationTtl })`. Si falla, hace `console.log` y no lanza. |
| `GET /cache-clear?key=<completa>` (`src/index.ts`) | Borra **una** clave. `?all=1[&cursor=]` barre la caché por lotes de 500 y devuelve `{deleted, cursor, done}`. No hay barrido por prefijo. |

Convenciones:

- Formato habitual `ns:vN:...`. No llevan versión `catalog:`, `ka:*` ni `kc:*`.
- Los negativos van en clave aparte, con el infijo `nx`, solo en `seriesmap` y
  `epmap`. En `tmdb:find`, `tmdb:series`, `imdb:v4` y `pandrama:fanout` son un valor
  especial guardado en la misma clave.
- Los TTL están repartidos entre `TTL` de `src/lib/cache.ts` y constantes
  locales de cada módulo (`TTL.catalog` 10 min, `TTL.meta` 2 h,
  `TTL.metaNeg` 10 min, `TTL.stream` 30 min).
- **No hay estado en memoria que crezca**: un `Map` a nivel de módulo creció sin
  límite y provocó crashes 1101. La única variable de módulo es la `CryptoKey` de
  `onetouch` (`src/sources/onetouchtv.ts`), un valor fijo.
- Los valores de ejemplo son recortes reales del KV local (los `...` indican
  corte; los `poster`/`background` largos van abreviados).

## 1. Respuestas del protocolo Stremio (`src/routes/stremio.ts`)

| Clave | Qué guarda | TTL | Cuándo se escribe |
|---|---|---|---|
| `catalog:{catalogId}:{search}:{genre}:{skip}` | `{ metas: [...] }` de `getCatalog` | **1 h** si el id empieza por `alldoramas` o es `tmdb-doramas`; **10 min** (`TTL.catalog`) en el resto | Solo si `metas.length > 0`. Un vacío no se cachea (evita escrituras KV ilimitadas con ids basura). |
| `meta:v3:{id}` | `{ meta: {...} }` (o `{ meta: null }` si falló) | **2 h** (`TTL.meta`) si hay ficha; **10 min** (`TTL.metaNeg`) si `meta` es null o la fuente marca la lista de episodios como incompleta | Siempre que `getMeta` no lance. |
| `stream:v5:{id}` | `{ streams: [...streams reales, ...filas de fuente vacía] }` | **30 min** (`TTL.stream`) | Solo si hay streams reales; un fallo total no queda cacheado como vacío. |

**Ejemplos**

- `catalog:tmdb-doramas:::` →
  `{"metas":[{"id":"tmdb:256726","type":"series","name":"A paso lento e intenso","poster":"https://image.tmdb.org/t/p/w500/uRU07Z0UtyJLXMRej5OPH07cXe.jpg","posterShape":"poster","description":"El mundo de la farándula en Corea..."}, ...]}`
- `catalog:alldoramas-directory:make me tringle::` →
  `{"metas":[{"id":"dflix:melting-me-softly","type":"series","name":"Melting Me Softly","poster":"...","posterShape":"poster"}, ...]}`
- `meta:v3:tmdb:291496` →
  `{"meta":{"id":"tmdb:291496","type":"series","name":"Acaramelados","poster":"...","background":"...","description":"Una fiscal ambiciosa pierde la memoria...","releaseInfo":"2026","genres":["Drama","Comedia"],"videos":[{"id":"tmdb:291496:1:1","name":"Episodio 1","season":1,"episode":1,"released":"..."}, ...]}}`
- `stream:v5:dflix:tantara-1x1` →
  `{"streams":[{"externalUrl":"https://primeload.co/embed/30HsNNnwptNV","name":"Doramasflix 🌐","title":"🌐 primeload — Doramasflix"},{"url":"http://localhost:8000/mp4?url=https%3A%2F%2Ffd304l.cloudatacdn.com%2F...&r=https%3A%2F%2Fdo7go.com","name":"Doramasflix MP4","title":"▶ dood — Doramasflix","behaviorHints":{"notWebReady":false,"filename":"tantara-1x1.mp4","bingeGroup":"dflix:..."}}, ...]}`

## 2. Identidad y resolución entre fuentes

| Clave | Qué guarda | TTL | Escrita en | Notas |
|---|---|---|---|---|
| `seriesinfo:v1:{videoBase}` | `{ seriesId, name, names?, year?, imdbId?, tmdbId? }` | **30 d** (`SERIES_INFO_TTL`) | `indexMetaSeries` → `writeSeriesInfo` (`src/lib/identity/seriesIdentity.ts`), llamado desde `metaRoute` | `videoBase` = id sin `-SxE`. Es lo que permite a `/stream` de un episodio suelto conocer su serie. `names` son los nombres de TMDB, incluidos los alternativos, con los que se busca en las demás fuentes. |
| `seriesmap:v2:{prefix}:{identity.key}` | `{ "1x1": "dlat:slug-1x1", "1x2": "..." }` | **24 h** (`MAP_TTL`) | `resolveSourceEpisode` (`src/lib/identity/seriesMatch.ts`) si el mapa no está vacío ni la lista de episodios es incompleta | El mapa completo de la serie en esa fuente. `identity.key` = `tt:...` / `tmdb:...` / `n:...`. |
| `seriesmap:v3nx:{prefix}:{identity.key}` | `true` (la fuente no tiene la serie) | **7 d** (`NEG_TTL`) | Igual, solo cuando todas las búsquedas respondieron y no hubo candidato ≥ 0,75 | No se escribe si alguna búsqueda lanzó error/timeout. |
| `epmap:v1:{site}:{title}` | `{ "1x1": "ep-slug", ... }` | **24 h** (`EP_MAP_TTL`) | `resolveEpisodeSlug` (`src/lib/slugmap.ts`) si hay mapa y episodio pedido | Rescate por título cuando el slug del origen da 404. |
| `epmap:v1nx:{site}:{title}` | `true` (el sitio no tiene la serie) | **1 h** (`EP_NEG_TTL`) | `resolveEpisodeSlug`, si todas las búsquedas respondieron y no hubo candidato ≥ 0,75 | No se escribe con error de red. |
| `epmap:v1nx:{site}:{title}:{SxE}` | `true` (tiene la serie, pero no ese episodio) | **1 h** (`EP_NEG_TTL`) | `resolveEpisodeSlug`, si la lista de episodios vino completa | No se escribe si la lista está vacía o incompleta (en `dsub`, nunca). |

**Ejemplos**

- `seriesinfo:v1:tmdb:291496` →
  `{"seriesId":"tmdb:291496","name":"Acaramelados","year":"2026","imdbId":"tt36955608","tmdbId":291496}`
- `seriesmap:v2:dyt:tt:tt36955608` →
  `{"1x1":"dyt:acaramelados-latino-1x1","1x2":"dyt:acaramelados-latino-1x2",...,"1x12":"dyt:acaramelados-latino-1x12"}`
- `seriesmap:v3nx:dflix:tt:tt8242904` → `true`
- `epmap:v1:{site}:{title}` → `{"1x1":"light-shop-1x1","1x2":"light-shop-1x2",...}`.
  En `dsub` los valores son la ruta del post: `2026/10/{serie}-capitulo-1`
- `epmap:v1nx:dsub:light shop entre la vida y la muerte` → `true`
- `epmap:v1nx:dyt:light shop entre la vida y la muerte:1x9` → `true`

## 3. TMDB (`src/lib/tmdb/client.ts`, `src/lib/tmdb/match.ts`, `src/lib/tmdb/catalog.ts`)

| Clave | Qué guarda | TTL | Escrita en | Notas |
|---|---|---|---|---|
| `tmdb:find:v2:{titleKey(titulo)}:{year}` | Ficha `TmdbSeries` con `matchScore`/`matchTitle`/`matchVia`, o `{ missing: true }` | **30 d** acierto / **24 h** missing (**1 h** si se descartó un candidato con 404) | `tmdbLookupByTitle` | Si el título base difiere, el acierto se guarda también en la clave del base; el `missing`, solo en la del título exacto. `titleKey` = `normTitle` en latino, pero conserva otros alfabetos (`도깨비`); sin letras ni números no se cachea. Un fallo de red/timeout **no** se cachea. |
| `tmdb:series:v2:{id}` | `TmdbSeries`: `tmdbId`, `imdbId`, `name`, `originalName`, `names[]` (es-ES + original + `alternative_titles`), `year`, `poster`, `background`, `description`, `genres[]`, `seasonsCount`; o `{ missing: true }` | **30 d** ficha / **1 h** 404 | `tmdbSeriesLookup` | Red, timeout u otro HTTP **no** se cachean. |
| `tmdb:detail:v1:{id}` | JSON crudo de `/tv/{id}?language=es-ES` (incluye `seasons[]`) | **7 d** | `tmdbTvDetail` | |
| `tmdb:season:v1:{id}:{season}` | Array de episodios de la temporada (es-ES) | **7 d** | `tmdbSeason` | Solo si la temporada trae episodios. |
| `tmdb:meta:v1:{id}` | `{ meta }` con `videos` `tmdb:{id}:{s}:{e}` | **7 d** | `getTmdbMeta` | Solo si `meta.name` tiene valor y no falló ninguna temporada. |
| `tmdb:cover:v1:{tmdbId}` | `SeriesCoverage`: `{ tmdbId, key, sxe: "1x1", at, found, checked, sources: { prefijo: { id } o { reason } } }` | **24 h** (`COVER_TTL`) / **1 h** si alguna fuente dio `timeout` o `error` (`COVER_PARTIAL_TTL`) | `computeCoverage` (`src/lib/identity/coverage.ts`) | Lo lee `/catalog-all-tmdb-result`. |

**Ejemplos**

- `tmdb:find:v2:acaramelados:` →
  `{"tmdbId":291496,"imdbId":"tt36955608","name":"Acaramelados","originalName":"이런 엿같은 사랑","names":["Acaramelados","이런 엿같은 사랑",...,"Our Sticky Love"],"year":"2026","poster":"...","background":"...","description":"Una fiscal ambiciosa pierde la memoria...","genres":["Drama","Comedia"],"matchScore":1,"matchTitle":"acaramelados","matchVia":"score"}`
- `tmdb:find:v2:signal part 2:` → `{"missing":true}`
- `tmdb:series:v2:291496` →
  `{"tmdbId":291496,"imdbId":"tt36955608","name":"Acaramelados","originalName":"이런 엿같은 사랑","names":["Acaramelados","이런 엿같은 사랑",...,"Our Sticky Love"],"year":"2026","poster":"...","background":"...","description":"...","genres":["Drama","Comedia"]}`
- `tmdb:detail:v1:22980` →
  `{"adult":false,"backdrop_path":"/hINekSpbcBxjnjGqmIm6I4bz2ab.jpg","first_air_date":"2009-07-16","genres":[{"id":10767,"name":"Talk"}],"id":22980,"name":"Watch What Happens Live with Andy Cohen","seasons":[...]}`
- `tmdb:season:v1:22980:1` →
  `[{"air_date":"2009-07-16","episode_number":1,"id":617769,"name":"Episodio 1","season_number":1,"still_path":null,...}, ...]`
- `tmdb:meta:v1:291496` →
  `{"meta":{"id":"tmdb:291496","type":"series","name":"Acaramelados","poster":"...","background":"...","description":"...","releaseInfo":"2026","genres":["Drama","Comedia"],"videos":[{"id":"tmdb:291496:1:1","name":"Episodio 1","season":1,"episode":1,"released":"..."}, ...]}}`
- `tmdb:cover:v1:291496` →
  `{"tmdbId":291496,"key":"tt:tt36955608","sxe":"1x1","at":1797281637525,"found":4,"checked":13,"sources":{"dlat":{"id":"dlat:acaramelados-1x1"},"dplay":{"reason":"no-series"},"yandi":{"id":"yandi:ep:our-sticky-love-1x1"},"dflix":{"reason":"no-series"},"tudorama":{"id":"tudorama:our-sticky-love-1x1"},"pandrama":{"reason":"no-series"},"dyt":{"id":"dyt:acaramelados-latino-1x1"},"dsub":{"reason":"no-series"},"kisskh":{"reason":"no-series"},"onetouch":{"reason":"no-series"},"korg":{"reason":"no-series"},"kclub":{"reason":"no-series"},"dexpress":{"reason":"no-series"}}}`
  (`checked` es el número de fuentes activas)

## 4. IMDb (`src/lib/identity/imdb.ts`)

| Clave | Qué guarda | TTL | Notas |
|---|---|---|---|
| `imdb:v4:{tt}` | `ImdbSeriesInfo` (`imdbId`, `tmdbId`, `name`, `names?` si la ficha viene de TMDB, `originalName`, `poster`, `background`, `description`, `year`, `cinemetaVideos?`) o un objeto vacío con `name: ""` como negativo | **30 d** (`IMDB_INFO_TTL`) / **1 h** si TMDB falló (ficha de Cinemeta, o de TMDB sin algún detalle) / **24 h** negativo | El negativo se devuelve como `null` al leer. Un fallo de red o HTTP sin ficha no se cachea. |
| `imdb:v1eps:{tt}` | `videos[]`: `{ id: "tt:s:e", name, season, episode }` | **30 d** | Se genera desde Cinemeta o desde `/tv/{id}` de TMDB en `getMetaFromImdb`. |

**Ejemplos**

- `imdb:v4:tt20877972` →
  `{"imdbId":"tt20877972","tmdbId":0,"name":"The Office (SA)","originalName":"The Office (SA)","poster":"https://live.metahub.space/poster/small/tt20877972/img","background":"...","description":"In a postal service company in Riyadh...","year":"2022","cinemetaVideos":[{"id":"tt20877972:1:1","name":"The Office (SA) · Episodio 1","season":1,"episode":1}, ...]}`
- `imdb:v1eps:tt20877972` →
  `[{"id":"tt20877972:1:1","name":"The Office (SA) · Episodio 1","season":1,"episode":1},{"id":"tt20877972:1:2","name":"The Office (SA) · Episodio 2","season":1,"episode":2}, ...]`

## 5. Cachés propias de fuentes

| Clave | Qué guarda | TTL | Fuente | Notas |
|---|---|---|---|---|
| `pandrama:fanout:v1:{videoId}` | `{ slug: "titulo-SxE" }` (o `{ slug: "" }`) | **24 h** acierto / **15 min** fallo | `pandrama` | `resolveVideoSlug` vía `/ver/{videoId}`. |
| `ka:content:{contentId}` | Ficha de `/api/content?id=` (slug, título, géneros...) | **24 h** | `kissasia` (desactivada) | Entradas antiguas pueden ser solo el slug (string). |
| `ka:slug:{slug}` | `contentId` (string) | **24 h** | `kissasia` | |
| `ka:eps:{contentId}` | `[{ id, seasonNum, episodeNum }]` | **24 h** | `kissasia` | |
| `kc:content:{id}` | Detalle de la serie/capítulo | **24 h** | `kisskhclub` | |
| `kc:slug:{slug}` | `id` (string) | **24 h** | `kisskhclub` | |

**Ejemplos**

- `pandrama:fanout:v1:150284` → `{"slug":"doctora-x-la-mafia-de-blanco-1x1"}`
- `ka:content:1758` →
  `{"id":1758,"tmdbId":307106,"slug":"between-steps","title":"Between Steps (2026)","originalTitle":"연애박사","type":"tv","overview":"Minjae, a former swimmer, lost a leg to illness...","posterPath":"/pGqcErS76y8bcvZZSFUefdZOg2x.jpg","genres":"[\"Drama\",\"Comedy\"]","releaseDate":"2026-10-05","country":"KR","status":"ongoing","currentEpisode":10,"totalEpisodes":12,...}` (y en el KV local quedaba `ka:content:1771` → `"the-lament-of-autumn"`, formato legacy)
- `ka:slug:between-steps` → `"1758"`
- `ka:eps:1758` →
  `[{"id":"22997","seasonNum":1,"episodeNum":1},{"id":"22998","seasonNum":1,"episodeNum":2},{"id":"23230","seasonNum":1,"episodeNum":3}, ...]`
- `kc:content:1725` →
  `{"status":"ok","id":"1725","slug":"the-remarried-empress","title":"The Remarried Empress","description":"When Navier, the flawless Empress, is blindsided...","...": ...}`
- `kc:slug:the-remarried-empress` → `"1725"`

### Sonda de embeds

| Clave | Qué guarda | TTL | Escrita en |
|---|---|---|---|
| `embedprobe:v1:{host}` | `1` si el `/embed` de Deno tiene backend para ese host, `0` si no | **24 h** si respondió 200 / **1 h** si respondió 404 o 410 | `embedProbe` (`src/lib/embedProbe.ts`), llamado desde `resolveEmbed` |

Otros códigos, un timeout o un error de red no se cachean. Solo se escribe con
`RELAY_ENABLED=true`. Es por host, no por vídeo: tras añadir un backend en Deno, un `0`
puede tardar hasta 1 h en caducar.

### Diagnóstico

| Clave | Qué guarda | TTL | Escrita en |
|---|---|---|---|
| `debug:check:v1` | `{ at, tmdb, deno }`: resultado de las pruebas de red | **60 s** | `/debug?check=1` (`src/debug/status.ts`) |

## 6. Reglas de los negativos

- `tmdb:find:v2`: `{ missing: true }` solo si TMDB respondió y no había match
  aceptable. Error de red ⇒ no se cachea. Solo vale para el título exacto: se
  ignora si se lee desde la clave del título base.
- `tmdb:series:v2`: `{ missing: true }` 1 h, solo con un 404 de TMDB.
- `seriesmap:v3nx`: `true` solo en `no-series` limpio (todas las búsquedas
  respondieron y ninguna llegó a 0,75). Error/timeout ⇒ no.
- `imdb:v4`: objeto vacío con `name: ""`, 24 h, solo si TMDB (con clave) y
  Cinemeta respondieron sin la serie. Error de red o HTTP → no se cachea.
- `stream:v5`: no se escribe si no hay streams reales.
- `catalog:`: no se escribe si no hay metas.
- `epmap:v1nx`: `true` 1 h, por serie o por episodio, solo con ausencia
  confirmada. Error, timeout o lista vacía/incompleta → no.

## 7. Invalidez y diagnóstico

- Una clave caduca sola por `expirationTtl`; para forzar la recarga antes de
  tiempo: `GET /cache-clear?key=<clave completa>`.
- `tmdb:meta:v1:{id}` no depende de `meta:v3:`; si se cambia el ensamblado de
  la ficha TMDB hay que limpiar las dos.
- `/catalog-all-tmdb-result?cover=0&budget=0` muestra la cobertura que hay en KV sin
  calcular ninguna nueva ni buscar en TMDB, y `/catalog-all-tmdb?budget=0` hace lo
  mismo con `tmdb:find:v2:`. Ambas siguen descargando el catálogo de cada fuente: no
  son gratis en red. Sin `budget=0`, `cover=0` todavía busca títulos en TMDB.
- Con `?tmdb=<id>` se ignora `cover`: si falta la clave, se calcula en red.