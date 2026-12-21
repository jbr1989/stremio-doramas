# Flujos de ejecución por endpoint

Diagramas Mermaid de qué funciones se ejecutan en cada endpoint del Worker y
del servicio Deno (`deno/fetch.ts`). Revisado 2026-12-14 · manifest **1.17.5**.
El inventario de rutas y parámetros está en `docs/ENDPOINTS.md`.

Convención: cada caja es una función/archivo real; los rombos son decisiones;
la etiqueta de la arista es el motivo de la rama.

## 0. Router general — `src/index.ts`

`index.ts` recibe toda petición, descarta `OPTIONS` y despacha por `pathname`
a manifest, logo, debug, cache-clear, health, rutas de Stremio, proxies o 404.
Todas las respuestas salen con CORS.

```mermaid
flowchart TD
  REQ["request"] --> OPT{"method OPTIONS"}
  OPT -->|sí| C["204 + CORS"]
  OPT -->|no| START["handleRequest(request, env)"]
  START --> LOGO{"/logo.png"}
  LOGO -->|sí| PNG["bytes LOGO_PNG_BASE64"]
  START --> MF{"/ o /manifest.json"}
  MF -->|sí| MAN["json(MANIFEST + logo origin)"]
  START --> DBG{"isDebugPath(path)"}
  DBG -->|sí| HD["handleDebug()<br/>src/debug/index.ts"]
  START --> CC{"/cache-clear"}
  CC -->|sí| CC1["env.STREAM_CACHE.delete(key)"]
  START --> HL{"/_health"}
  HL -->|sí| HL1["json status/version/kv"]
  START --> CAT{"/catalog/*/*.json"}
  CAT -->|sí| CR["catalogRoute()"]
  START --> META{"/meta/*/*.json"}
  META -->|sí| MR["metaRoute()"]
  START --> STR{"/stream/*/*.json"}
  STR -->|sí| SR["streamRoute()"]
  START --> PX{"/proxy/m3u8 o /proxy/seg"}
  PX -->|sí| PR["proxyM3u8 / proxySeg"]
  START --> NF["404 Not found"]
```

## 1. `GET /catalog/{type}/{id}/{extra}.json`

Cache-first en `catalog:{id}:{search}:{genre}:{skip}`. Si falta, `getCatalog`
despacha según el `catalogId`: el consolidado hace fan-out round-robin con
dedupe, el de TMDB convierte las novedades a fichas `tmdb:{id}` y los ids
legacy van directos a su fuente. Solo se cachea si hay metas.

```mermaid
flowchart TD
  A["catalogRoute(catalogId, extra, env)"] --> B["cacheGet('catalog:{id}:{search}:{genre}:{skip}')"]
  B -->|hit| B1["json(cached)"]
  B -->|miss| C["getCatalog(id, extra, env)<br/>src/services/catalog.ts"]
  C --> D{"catalogId"}
  D -->|"alldoramas*"| E["getAllAlldoramasCatalog()<br/>src/services/alldoramas.ts"]
  D -->|"tmdb-doramas"| F["getTmdbCatalog()<br/>src/lib/tmdb/catalog.ts"]
  D -->|"fuente-directory (legacy)"| G["SOURCES.find(catalogId)<br/>def.getCatalog(extra, env)"]

  E --> E1{"extra.genre"}
  E1 -->|"filtro Solo fuente"| E2["sourceForGenre() → fetch fuente única"]
  E1 -->|otro| E3["fetchSourceSlice() × SOURCES<br/>→ src.fetch → parseCards"]
  E1 -->|vacío| E3
  E2 --> E4["mergeRoundRobin()<br/>dedupe normKey, tope 100"]
  E3 --> E4

  F --> F1["getAllAlldoramasCatalog(extra)"]
  F1 --> F2["mapMetasToTmdb()<br/>resolveTmdbMeta → tmdbLookupByTitle<br/>máx 40 búsquedas de red"]
  F2 --> F3["dedupe ids tmdb:{id}"]

  G --> G1["BaseSource.getCatalog()<br/>buildSearchUrl/buildGenreUrl/buildListUrl<br/>→ fetchBody → parseCards"]

  E4 --> H["cacheSet 1 h si metas.length > 0"]
  F3 --> H
  G1 --> I["cacheSet TTL.catalog (10 min)"]
  E4 --> R["json(result)"]
  F3 --> R
  G1 --> R
```

## 2. `GET /meta/{type}/{id}.json`

Cache-first en `meta:v3:{id}`. Según la forma del id: `tmdb:` pide detalle y
episodios a TMDB, `tt` usa IMDb/TMDB y un prefijo de fuente raspa su página de
serie. Guarda la ficha (2 h; 10 min si sale vacía) e indexa `seriesinfo:v1:`
para que `/stream` sepa a qué serie pertenece un episodio suelto.

```mermaid
flowchart TD
  A["metaRoute(id, env)"] --> B["cacheGet('meta:v3:{id}')"]
  B -->|hit| B1["json(cached)"]
  B -->|miss| C["getMeta(id, tmdbKey, env)<br/>src/services/meta.ts"]
  C --> D{"forma del id"}
  D -->|"tmdb:{id}"| E["getTmdbMeta()<br/>KV tmdb:meta:v1:{id} → tmdbTvDetail + tmdbSeason<br/>videos tmdb:{id}:{s}:{e}"]
  D -->|"tt..."| F["getMetaFromImdb()<br/>TMDB → videos tt:{s}:{e}"]
  D -->|"prefijo de fuente"| G["sourceByPrefix(prefix).getMeta()<br/>BaseSource.getMeta → fetchBody(serie) → parsear"]
  E --> H["cacheSet meta:v3:{id}<br/>TTL 2 h / 10 min si meta null"]
  F --> H
  G --> H
  H --> I["indexMetaSeries(meta, env)<br/>src/lib/identity/seriesIdentity.ts"]
  I --> J["writeSeriesInfo()<br/>seriesinfo:v1:{videoBase} 30 d"]
  J --> K["json(result)"]
```

## 3. `GET /stream/{type}/{id}.json` — fan-out

Cache-first en `stream:v5:{id}`. Si falta: identidad canónica → resolución del
id de episodio por fuente (`resolveEpisodeIds`) → fan-out de streams a todas
las fuentes con presupuesto de 18 s → dedupe → filtro de decoys → fila
informativa por cada fuente que devolvió 0 streams.

```mermaid
flowchart TD
  A["streamRoute(id, env)"] --> B["cacheGet('stream:v5:{id}')"]
  B -->|hit| B1["json(cached)"]
  B -->|miss| C["getStreams(id, env)<br/>src/services/streams.ts"]
  C --> D["resolveIdentity(rawId, env)<br/>seriesIdentity.ts"]
  D --> D1["isTmdbId → tmdbSeriesById<br/>isImdbId → getImdbSeries<br/>serieinfo:v1 → readSeriesInfo<br/>o título desde slug"]
  C --> E["parseSeasonEpisode(rawId)"]
  C --> F["def.toEpSlug(rawId) si prefijo de fuente"]
  D --> G{"identity?"}
  G -->|sí| H["resolveEpisodeIds(identity, sxe, env,<br/>skip={origen}, 8-10 s)"]
  G -->|no| H1["Map vacío"]
  H --> H2["resolveEpisodeResolutions()<br/>mapLimit(SOURCES, 8) + withTimeout 6 s"]
  H2 --> H3["resolveSourceEpisode() por fuente<br/>(ver diagrama 3a)"]
  H --> H4["Map prefix → epId"]
  H1 --> K
  H4 --> K["montar tasks por SOURCES<br/>id = rawId propio > resolved > buildId(epSlug)"]
  K --> L["Promise.allSettled(withBudget(..., 18 s))"]
  L --> M["s.getStreams(id, env)<br/>BaseSource.getStreams (ver 3b)"]
  M --> N["makeStreamDeduper() por tarea → dedupe global"]
  N --> O["return streams y sources"]
  O --> P["streamRoute: filtrar isDecoyUrl()"]
  P --> Q["payload = streams + sourceRows(sources)<br/>fila por fuente con count 0"]
  Q --> R["cacheSet stream:v5:{id} 30 min<br/>solo si streams.length > 0"]
  R --> S["json(payload)"]
```

### 3a. `resolveSourceEpisode` — identidad → episodio por fuente

Resuelve el episodio de UNA fuente sin tocar extractores: mira `seriesmap:v1`
(24 h) y el negativo `v1nx` (7 d) en KV; si no hay nada, busca la serie con
los nombres de la identidad y `scoreTitle`, pide su `getMeta` y construye el
mapa `{SxE: id}` que cachea.

```mermaid
flowchart TD
  A["resolveSourceEpisode(def, identity, sxe, env)"] --> B["cacheGet seriesmap:v1:{prefix}:{key}"]
  B -->|hit| B1["(id: map[sxe], reason ok / no-episode)"]
  B -->|miss| C["cacheGet seriesmap:v1nx:{prefix}:{key}"]
  C -->|hit| C1["(id: null, reason: no-series)"]
  C -->|miss| D["findSeriesId(def, identity, env)"]
  D --> D1["foreach identity.names × searchVariants(name)"]
  D1 --> D2["def.getCatalog({search}) → fetchHtml"]
  D2 --> D3["scoreTitle(nombre, meta.name)<br/>mejor candidato, corte si ≥ 0.99"]
  D3 --> E{"seriesId?"}
  E -->|no| E1["cacheSet v1nx 7 d → no-series"]
  E -->|sí| F["def.getMeta(seriesId) → videos[]"]
  F --> G["map SxE → video.id (temporada > 0)"]
  G --> H{"map con episodios?"}
  H -->|sí| H1["cacheSet seriesmap:v1 24 h<br/>return id = map[sxe] o null"]
  H -->|no| H2["no-episode"]
  D -->|"todas las búsquedas lanzan"| X["reason: error<br/>no se cachea negativo"]
```

### 3b. `BaseSource.getStreams` — página → embeds → extractores

Pide la página del episodio, extrae los embeds propios de la fuente y los
pasa (en paralelo, límite 2) por `addEmbedStreams`: cada host se traduce a una
URL local del servicio Deno (IP-bound) o, si no hay extractor, a `externalUrl`.

```mermaid
flowchart TD
  A["s.getStreams(rawId, env)"] --> B["parseId(rawId) → slug"]
  B --> C["fetchEpisodePage(slug) → fetchBody → fetchHtml"]
  C --> D{"html?"}
  D -->|no| D1["return streams vacío"]
  D -->|sí| E["extractEmbeds(html, slug, env)<br/>por fuente: DooPlay admin-ajax doo_player_ajax<br/>GraphQL (dflix) / JSON / HTML"]
  E --> F["mapLimit(embeds, 2, addEmbedStreams)"]
  F --> G["addEmbedStreams(embed, ...)"]
  G --> G1{"host del embed"}
  G1 -->|STREAMWISH_HOSTS_RE| G2["denoBase/streamwish?url=embed"]
  G1 -->|DOOD_HOSTS_RE| G3["extractDood()<br/>denoBase/mp4?url=...&r=origin"]
  G1 -->|savefiles / streamhls| G4["extractSavefiles()<br/>denoBase/savefiles?code=..."]
  G1 -->|byse / yandispoiler| G5["denoBase/byse?url=embed"]
  G1 -->|mp4upload / hexload| G6["extractMp4upload / extractHexload"]
  G1 -->|otro o fallo| G7["externalUrl = embed"]
  G2 --> H["dedupe por embed"]
  G3 --> H
  G4 --> H
  G5 --> H
  G6 --> H
  G7 --> H
  H --> I["dedupe global → streams"]
```

### 3c. `fetchHtml` — cascada de captura

Cascada para conseguir el HTML de cualquier página: los hosts con challenge de
Cloudflare van por un camino corto (`renderPage` o directo 4 s); el resto
racea directo (8 s) contra el relay Deno (12 s), y si ambos fallan prueba
Browser Rendering y luego proxies CORS públicos. Un 404/410 corta sin fallbacks.

```mermaid
flowchart TD
  A["fetchHtml(url, env, opts)"] --> B["timer global 25 s, MIN_LEN 500 (0 con allowShort)"]
  B --> C{"CHALLENGE_HOSTS_RE<br/>dsvplay / do7go / playmogo"}
  C -->|sí| C1["browserRenderingReady? → renderPage() 16 s"]
  C1 -->|html válido| Z["return html"]
  C1 -->|falla| C2["netFetch direct 4 s CHROME_HEADERS"]
  C2 -->|ok| Z
  C2 -->|falla| X["throw"]
  C -->|no| D["racers en paralelo:<br/>direct 8 s + FETCH_PROXY_URL/fetch 12 s"]
  D --> E["Promise.any(racers)"]
  E -->|html válido| Z
  E -->|404/410 SiteNotFoundError| X2["throw sin fallbacks"]
  E -->|todos fallan| F["browserRenderingReady? → renderPage(/content)"]
  F -->|html| Z
  F -->|null| G["proxies públicos: allorigins, codetabs, corsproxy"]
  G -->|html| Z
  G -->|fallan| X
```

## 4. `/proxy/m3u8` y `/proxy/seg`

Proxy de reproducción (vía **heredada** del Worker: hoy los streams de
producción apuntan al servicio Deno y solo `/debug-extractor` emite URLs de
`/proxy/m3u8`): `/proxy/m3u8` descarga la playlist y reescribe cada segmento,
sub-playlist y `URI="..."` para que vuelvan a pasar por el Worker;
`/proxy/seg` streamea el binario tal cual (no copia `Range`; eso lo hace el
relay Deno `/mp4`). Ambos mandan UA móvil y el Referer de `?ref=`.

```mermaid
flowchart TD
  A["GET /proxy/m3u8?url=&ref="] --> B["proxyM3u8"]
  B --> C["netFetch direct, headers móviles + Referer, 15 s"]
  C --> D["rewrite: URI en #EXT-X-KEY/MAP/MEDIA<br/>segmentos y sub-playlists relativos → absolutos"]
  D --> E["devolver m3u8 reescrito con<br/>/proxy/m3u8?url=... o /proxy/seg?url=...&ref=..."]
  A2["GET /proxy/seg?url=&ref="] --> B2["proxySeg"]
  B2 --> B3["netFetch direct con headers<br/>móviles/Referer"]
  B3 --> B4["streamear body binario"]
```

## 5. Diagnóstico

Rutas de soporte aisladas de producción: estado de configuración, extracción
cruda, chequeo por fuente, render, host directo, extractor por familia y jar
de cookies de GoPlay. Cada subgrafo es un endpoint independiente.

```mermaid
flowchart TD
  subgraph D1["/debug"]
    A1["json: tmdbKey, kvBinding, fetchProxy, browserRendering"]
  end
  subgraph D2["/debug-extract?id="]
    B1["debugExtract"] --> B2["getStreams(id, env)<br/>sin KV, sin filtro isDecoyUrl"]
  end
  subgraph D3["/debug-all?n=&ids="]
    C1["debugAll(sources)"] --> C2["por fuente: getCatalog(catalogId, {})"]
    C2 --> C3["filtrar series (debugIsEpisodeId=false)"]
    C3 --> C4["getMeta(serie) → expandir videos"]
    C4 --> C5["debugCheckFor → def.getStreams(id)"]
    C5 --> C6["debugRunOne: streams + debugServerOf + debugTipoOf<br/>mapLimit concurrency 3, timeout 45 s"]
  end
  subgraph D4["/debug-render"]
    E1["debugRender → renderPage(url, env, wait/selector)"]
    E1 --> E2["json: htmlLen, isChallenge, media, snippet"]
  end
  subgraph D5["/debug-host"]
    F1["debugHost → netFetch direct 10 s"]
    F1 --> F2["regex mp4/mkv/m3u8/ts en HTML"]
  end
  subgraph D6["/debug-extractor?url="]
    G1["debugExtractor → DEBUG_EXTRACTORS.match(url)"] --> G2["savefiles / streamwish / mixdrop / dood .run()"]
  end
  subgraph D7["/debug-goplay"]
    H1["GET: estado jar + secret GOPLAY_COOKIES"]
    H2["GET ?probe=1: gplayProbe() /browse"]
    H3["POST: saveCookieJar() + probe"]
  end
```

## 6. `/catalog-all*`

Los tres volcados comparten `collectCatalogAll` (primera página de cada fuente,
20 s por fuente). `/catalog-all-tmdb` añade el enriquecimiento TMDB con memo y
presupuesto; `/catalog-all-tmdb-result` añade la cobertura 1x1 por serie
(cacheada en `tmdb:cover:v1`) y pivota la respuesta por serie.

```mermaid
flowchart TD
  A["collectCatalogAll(url, env)"] --> B{"?source="}
  B -->|vacío o all| C["SOURCES completo"]
  B -->|prefix/catalogId/label| C2["fuente filtrada (o 400)"]
  C --> D["por fuente: withTimeout(s.getCatalog({}, env), 20 s)"]
  C2 --> D
  D --> E["sources[]: source, label, ok, count, ms, metas crudos"]
  E --> F1["/catalog-all: json directo"]
  E --> F2["/catalog-all-tmdb"]
  E --> F3["/catalog-all-tmdb-result"]

  F2 --> G["enrichTmdb()"]
  G --> G1["memo por normTitle(tmdbBaseTitle(title)):year"]
  G1 --> G2["resolveTmdbMeta()"]
  G2 --> G3["KV tmdb:find:v2 / título<br/>si falta → tmdbLookupByTitle()<br/>presupuesto 60/máx 90, deadline 12 s"]
  G3 --> G4["metas + tmdbId/tmdb/tmdbScore/tmdbVia/tmdbStatus"]

  F3 --> H["enrichTmdb()"]
  H --> H1["coverSeries(ids, ?cover=, deadline 22 s)"]
  H1 --> H2["readCoverage() KV tmdb:cover:v1 / id"]
  H2 -->|falta y queda presupuesto| H3["computeCoverage(id, env)"]
  H3 --> H4["resolveIdentity('tmdb:id')"]
  H4 --> H5["resolveEpisodeResolutions(..., 1x1)<br/>resolveSourceEpisode → seriesmap / getCatalog / getMeta"]
  H5 --> H6["cacheSet tmdb:cover:v1 / id 24 h"]
  H2 --> I["pivote: una fila por serie TMDB<br/>sources / absent / from / unmatched"]
  H6 --> I
```

## 7. Servicio Deno — `deno/fetch.ts`

El servicio auxiliar en Deno Deploy: un router por `pathname` que resuelve y
sirve los hosts IP-bound (savefiles, StreamWish, Byse, MP4 Dood con `Range`) y
hace de relay HTML con allowlist de dominios.

```mermaid
flowchart TD
  H["Deno.serve handler(req)"] --> K1{"/savefiles"}
  K1 -->|sí| S1["handleSavefiles(code)<br/>resolve + rewrite → /hls"]
  H --> K2{"/streamwish"}
  K2 -->|sí| S2["handleStreamwish(url)<br/>unpackPacker + resolve → /hls"]
  H --> K3{"/byse"}
  K3 -->|sí| S3["handleByse(url) → rewrite m3u8"]
  H --> K4{"/mp4"}
  K4 -->|sí| S4["handleDoodMp4(url, r, req)<br/>range relay, Referer obligatorio"]
  H --> K5{"/hls"}
  K5 -->|sí| S5["handleHls(u, r, gp)<br/>allowlist hosts + Referer + fallback UA Chrome"]
  H --> K6{"/fetch?url="}
  K6 -->|sí| S6["handleFetch(url)<br/>allowlist dominios dorama"]
  K6 -->|sin url| S7["json usage"]
```