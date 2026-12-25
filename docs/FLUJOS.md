# Flujos de ejecución por endpoint

Diagramas Mermaid de qué funciones se ejecutan en cada endpoint del Worker y
del servicio Deno (`deno/fetch.ts`). Revisado el 2026-12-25.
El inventario de rutas y parámetros está en `docs/ENDPOINTS.md`.

Convención: cada caja es una función/archivo real; los rombos son decisiones;
la etiqueta de la arista es el motivo de la rama.

## 0. Router general — `src/index.ts`

`index.ts` recibe toda petición, descarta `OPTIONS` y despacha por `pathname`
a manifest, instalación, logo, debug, cache-clear, health, rutas de Stremio o 404.
Las respuestas JSON y el 404 salen con CORS; `/logo.png`, `/install`, la redirección de
`/` y el 400 de `/debug-host` sin `url`, no.

```mermaid
flowchart TD
  REQ["request"] --> OPT{"method OPTIONS"}
  OPT -->|sí| C["200 vacío + CORS"]
  OPT -->|no| START["handleRequest(request, env)"]
  START --> LOGO{"/logo.png"}
  LOGO -->|sí| PNG["bytes LOGO_PNG_BASE64"]
  START --> INS{"/install, o / con Accept: text/html"}
  INS -->|"/"| INS1["302 a /install"]
  INS -->|"/install"| INS2["installPage() HTML"]
  START --> MF{"/ (resto de clientes)<br/>o /manifest.json"}
  MF -->|sí| MAN["json(MANIFEST + logo origin)"]
  START --> DBG{"isDebugPath(path)"}
  DBG -->|sí| HD["handleDebug()<br/>src/debug/index.ts"]
  START --> CC{"/cache-clear"}
  CC -->|sí| CC1["?key= borra una clave<br/>?all=1 borra lotes de 500 con cursor"]
  START --> HL{"/_health"}
  HL -->|sí| HL1["json status/version/kv"]
  START --> CAT{"/catalog/*/*.json"}
  CAT -->|sí| CR["catalogRoute()"]
  START --> META{"/meta/*/*.json"}
  META -->|sí| MR["metaRoute()"]
  START --> STR{"/stream/*/*.json"}
  STR -->|sí| SR["streamRoute()"]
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
  E1 -->|"filtro Solo fuente"| E2["sourceForGenre() → getCatalog de esa fuente"]
  E1 -->|"género maestro"| E3["fetchSourceSlice() → source.getCatalog({skip, genre})<br/>solo las fuentes con slug para ese género"]
  E1 -->|"vacío"| E5["fetchSourceSlice() × SOURCES<br/>→ source.getCatalog({skip})"]
  E1 -->|"vacío, con search"| E6["source.getCatalog({search}) × SOURCES<br/>sin paginar"]
  E2 --> E4["mergeRoundRobin()<br/>dedupe normKey, tope 100"]
  E3 --> E4
  E5 --> E4
  E6 --> E4

  F --> F1["getAllAlldoramasCatalog(extra)"]
  F1 --> F2["mapMetasToTmdb()<br/>resolveTmdbMeta → tmdbLookupByTitle<br/>máx 40 búsquedas de red"]
  F2 --> F3["dedupe ids tmdb:{id}"]

  G --> G1["SourceBase.getCatalog()<br/>buildSearchUrl/buildGenreUrl/buildListUrl<br/>→ fetchBody → parseCards"]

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
serie. Guarda la ficha (2 h; 10 min si sale vacía o con la lista de episodios incompleta) e indexa `seriesinfo:v1:`
para que `/stream` sepa a qué serie pertenece un episodio suelto.

```mermaid
flowchart TD
  A["metaRoute(id, env)"] --> B["cacheGet('meta:v3:{id}')"]
  B -->|hit| B1["json(cached)"]
  B -->|miss| C["getMeta(id, tmdbKey, env)<br/>src/services/meta.ts"]
  C --> D{"forma del id"}
  D -->|"tmdb:{id}"| E["getTmdbMeta()<br/>KV tmdb:meta:v1:{id} → tmdbTvDetail + tmdbSeason<br/>videos tmdb:{id}:{s}:{e}"]
  D -->|"tt..."| F["getMetaFromImdb()<br/>TMDB → videos tt:{s}:{e}"]
  D -->|"prefijo de fuente"| G["sourceByPrefix(prefix).getMeta()<br/>SourceBase.getMeta → fetchBody(serie) → parsear"]
  E --> H["cacheSet meta:v3:{id}<br/>TTL 2 h / 10 min si meta null o incompleta"]
  F --> H
  G --> H
  H --> I["indexMetaSeries(meta, env)<br/>src/lib/identity/seriesIdentity.ts"]
  I --> J["writeSeriesInfo()<br/>seriesinfo:v1:{videoBase} 30 d"]
  J --> K["json(result)"]
```

## 3. `GET /stream/{type}/{id}.json` — fan-out

Cache-first en `stream:v5:{id}`. Si falta: identidad canónica → resolución del id de
episodio por fuente (`resolveEpisodeIds`) → fan-out a todas las fuentes activas (18 s),
que solo recoge **enlaces** → paso común que deduplica y extrae cada embed una vez
(`resolveStreamLinks`) → filtro de señuelos → una fila informativa por cada fuente
consultada que devolvió 0 enlaces.

```mermaid
flowchart TD
  A["streamRoute(id, env)"] --> B["cacheGet('stream:v5:{id}')"]
  B -->|hit| B1["json(cached)"]
  B -->|miss| C["getStreams(id, env)<br/>src/services/streams.ts"]
  C --> D["resolveIdentity(rawId, env)<br/>seriesIdentity.ts"]
  D --> D1["isTmdbId → tmdbSeriesById<br/>isImdbId → getImdbSeries<br/>seriesinfo:v1 → readSeriesInfo<br/>o título desde slug"]
  D --> E["parseSeasonEpisode(rawId)"]
  E --> F["epSlug de respaldo:<br/>def.toEpSlug(rawId) si hay prefijo de fuente<br/>primer nombre con slug válido si es tt/tmdb"]
  F --> G{"identity?"}
  G -->|sí| H["resolveEpisodeIds(identity, sxe, env,<br/>skip={origen}, 8 s; 10 s sin epSlug)"]
  G -->|no| H1["Map vacío"]
  H --> H2["resolveEpisodeResolutions()<br/>mapLimit(SOURCES, 8) + withTimeout 6 s"]
  H2 --> H3["resolveSourceEpisode() por fuente<br/>(ver diagrama 3a)"]
  H3 --> H4["Map prefix → epId"]
  H1 --> K
  H4 --> K["montar tasks por SOURCES<br/>id = rawId propio > resolved > buildId(epSlug)<br/>sin id, la fuente se salta"]
  K --> L["Promise.allSettled(withBudget(s.getStreams, 18 s))<br/>(ver 3b)"]
  L --> M["StreamLink[] por fuente<br/>+ count y ok para las filas finales"]
  M --> N["resolveStreamLinks()<br/>8 s, recortado para acabar a los 29 s, mínimo 1,5 s<br/>(ver 3c)"]
  N --> O["return streams y sources"]
  O --> P["streamRoute: filtrar isDecoyUrl()"]
  P --> Q["payload = streams + sourceRows(sources)<br/>fila por fuente con 0 enlaces"]
  Q --> R["cacheSet stream:v5:{id} 30 min<br/>solo si streams.length > 0"]
  R --> S["json(payload)"]
```

### 3a. `resolveSourceEpisode` — identidad → episodio por fuente

Resuelve el episodio de UNA fuente sin tocar extractores: mira `seriesmap:v2`
(24 h) y el negativo `seriesmap:v3nx` (7 d) en KV; si no hay nada, busca la serie con
los nombres de la identidad y `scoreTitle`, pide su `getMeta` y construye el
mapa `{SxE: id}` que cachea.

Basta con que falle **una** búsqueda, sin un candidato con score suficiente, para que el
resultado sea `error` y no se cachee el negativo.

```mermaid
flowchart TD
  A["resolveSourceEpisode(def, identity, sxe, env)"] --> B["cacheGet seriesmap:v2:{prefix}:{key}"]
  B -->|hit| B1["(id: map[sxe], reason ok / no-episode)"]
  B -->|miss| C["cacheGet seriesmap:v3nx:{prefix}:{key}"]
  C -->|hit| C1["(id: null, reason: no-series)"]
  C -->|miss| D["findSeriesId(def, identity, env)"]
  D --> D1["foreach identity.names × searchVariants(name)"]
  D1 --> D2["def.getCatalog({search})"]
  D2 --> D3["scoreTitle(nombre, meta.name)<br/>mejor candidato, corte si ≥ 0.99"]
  D3 --> E{"candidato ≥ 0.75?"}
  E -->|"no, y todas respondieron"| E1["cacheSet seriesmap:v3nx 7 d → no-series"]
  E -->|"no, y alguna falló"| X["reason: error<br/>no se cachea nada"]
  E -->|sí| F["def.getMeta(seriesId) → videos[]"]
  F -->|lanza| X
  F --> G["map SxE → video.id (temporada > 0)"]
  G --> I{"lista incompleta?"}
  I -->|sí| I1["ok si está el episodio; si no, error<br/>el mapa no se cachea"]
  I -->|no| H{"map con episodios?"}
  H -->|sí| H1["cacheSet seriesmap:v2 24 h<br/>return id = map[sxe] o null"]
  H -->|no| H2["no-episode"]
```

### 3b. `getStreams` de una fuente — página → enlaces

Cada fuente devuelve `StreamLink[]` sin extraer nada. `SourceBase.getStreams` es el
camino de las fuentes HTML; `dflix`, `pandrama`, `kisskh`, `korg`, `kclub` y `onetouch`
sobrescriben el método entero y obtienen los enlaces de sus APIs.

```mermaid
flowchart TD
  A["s.getStreams(rawId, env)"] --> T{"la fuente lo sobrescribe?"}
  T -->|sí| T1["su API: GraphQL, JSON, cifrada<br/>o feeds de Blogger"]
  T -->|no| B["SourceBase: parseId(rawId) → slug"]
  B --> C["fetchEpisodePage(slug)<br/>con rescate de slug en las fuentes que lo implementan"]
  C --> D{"html?"}
  D -->|no| D1["lista vacía"]
  D -->|sí| E["extractEmbeds(html, slug, env) por fuente<br/>DooPlay admin-ajax, corvus, botones, HTML"]
  E --> F["StreamLink[]: source, url, server"]
  T1 --> F
```

### 3c. `resolveStreamLinks` — enlaces → streams de Stremio

El paso común deduplica entre fuentes (gana la primera), separa los enlaces que ya son
media final y pasa cada embed único por `resolveEmbed`, de dos en dos y con 6 s por embed.
Un embed que lanza o agota sus 6 s sale como `externalUrl`; los que aún no se han
resuelto cuando se acaba el presupuesto total no aparecen.

Las ramas que dicen «Deno» o «relay» exigen `RELAY_ENABLED=true` en el Worker y en Deno.
Sin él, la base del relay está vacía y esos embeds salen como `externalUrl`.

```mermaid
flowchart TD
  A["resolveStreamLinks(groups)"] --> B["dedupeLinks()<br/>media por URL, embeds por host + código"]
  B --> C{"tipo de enlace"}
  C -->|media final| C1["finalMediaObject()"]
  C -->|embed| D["mapLimit(embeds, 2) → resolveEmbed()<br/>src/lib/extractors.ts"]
  D --> G1{"host del embed"}
  G1 -->|"descartado, o página de pandrama"| X["externalUrl = embed"]
  G1 -->|"isDoodHost"| G2["extractDood()"]
  G2 -->|"mediaflow configurado"| G3["mediaflow /proxy/stream"]
  G2 -->|"solo Deno"| G4["denoBase/mp4?url=…&r=origin"]
  G2 -->|"sin relay o sin MP4"| X
  G1 -->|"mp4upload / hexload / pixeldrain"| G5["URL directa del MP4"]
  G5 -->|"no se obtiene"| X
  G1 -->|"voe.sx, con relay"| G6["denoBase/embed?url=…<br/>sin sonda"]
  G1 -->|"Google Drive"| G7["extractDriveStream()<br/>+ externalUrl"]
  G1 -->|"otro con forma /e/, /embed/ o /videoembed/, con relay"| P{"embedProbe:<br/>¿Deno tiene backend?"}
  P -->|sí| P1["denoBase/embed?url=…<br/>+ externalUrl"]
  P -->|no| X
  G1 -->|"cualquier otro caso"| X
  C1 --> H["makeStreamDeduper() → streams"]
  G3 --> H
  G4 --> H
  G5 --> H
  G6 --> H
  G7 --> H
  P1 --> H
  X --> H
```

### 3d. `fetchHtml` — cascada de captura

Cascada por defecto para conseguir el HTML de una página: los hosts con challenge de
Cloudflare van por un camino corto (`renderPage` y después un directo de 4 s); el resto
racea directo (8 s) contra el relay Deno (12 s), y si ambos fallan prueba
Browser Rendering y luego proxies CORS públicos. Un 404/410 corta sin fallbacks.
Un challenge de Cloudflare servido con 200 (`isCfChallenge`) cuenta como fallo de esa vía.

No la usan todas las fuentes: `dlat`, `dplay`, `tudorama` y `pandrama` piden sus páginas
con `racerFetch` (`src/lib/http.ts`), que solo racea directo contra Deno, sin render, sin
proxies públicos y sin detectar challenges.

```mermaid
flowchart TD
  A["fetchHtml(url, env, opts)"] --> B["timer global 25 s, MIN_LEN 500 (0 con allowShort)"]
  B --> C{"isChallengeHost()<br/>dsvplay / do7go / playmogo"}
  C -->|sí| C1["browserRenderingReady? → renderPage() 16 s"]
  C1 -->|html válido| Z["return html"]
  C1 -->|falla| C2["netFetch direct 4 s CHROME_HEADERS"]
  C2 -->|ok| Z
  C2 -->|falla| X["throw"]
  C -->|no| D["racers en paralelo:<br/>direct 8 s + FETCH_PROXY_URL?url=… 12 s<br/>(la variable ya acaba en /fetch)"]
  D --> E["Promise.any(racers)"]
  E -->|html válido| Z
  E -->|404/410 SiteNotFoundError| X2["throw sin fallbacks"]
  E -->|todos fallan| F["browserRenderingReady? → renderPage(/content)"]
  F -->|html| Z
  F -->|null| G["proxies públicos: allorigins, codetabs, corsproxy"]
  G -->|html| Z
  G -->|fallan| X
```

## 4. Diagnóstico

Rutas de soporte aisladas de producción: estado de configuración, extracción
cruda, chequeo por fuente, render, host directo y extractor por familia. Cada
subgrafo es un endpoint independiente.

```mermaid
flowchart TD
  subgraph D1["/debug"]
    A1["debugStatus → json: configuración + warnings"]
    A1 -->|"?check=1"| A2["KV, TMDB y Deno<br/>5 s por prueba, caché 60 s"]
  end
  subgraph D2["/debug-extract?id="]
    B1["debugExtract"] --> B2["getStreams(id, env)<br/>sin caché stream:v5 ni filtro isDecoyUrl<br/>(el resto de KV se usa)"]
  end
  subgraph D3["/debug-all?n=&ids="]
    C1["debugAll(sources)"] --> C2["por fuente: getCatalog(catalogId, {})"]
    C2 --> C3["filtrar series (debugIsEpisodeId=false)"]
    C3 --> C4["getMeta(serie) → expandir videos"]
    C4 --> C5["debugCheckFor → def.getStreams(id)<br/>→ resolveStreamLinks() 20 s"]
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
    G1["debugExtractor → DEBUG_EXTRACTORS.match(url)"] --> G2["savefiles / streamwish / drive / mixdrop / dood .run()"]
  end
```

## 5. `/catalog-all*`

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
  G --> G1["memo por titleKey(title):year"]
  G1 --> G2["resolveTmdbMeta()"]
  G2 --> G3["KV tmdb:find:v2 / título<br/>si falta → tmdbLookupByTitle()<br/>presupuesto 60/máx 90, deadline 12 s"]
  G3 --> G4["metas + tmdbId/tmdb/tmdbScore/tmdbVia/tmdbStatus"]

  F3 --> H["enrichTmdb()"]
  H --> H1["coverSeries(ids, ?cover=, deadline 22 s)"]
  H1 --> H2["readCoverage() KV tmdb:cover:v1 / id"]
  H2 -->|falta y queda presupuesto| H3["computeCoverage(id, env)"]
  H3 --> H4["resolveIdentity('tmdb:id')"]
  H4 --> H5["resolveEpisodeResolutions(..., 1x1)<br/>resolveSourceEpisode → seriesmap / getCatalog / getMeta"]
  H5 --> H6["cacheSet tmdb:cover:v1 / id 24 h<br/>(1 h si hubo timeout o error)"]
  H2 --> I["pivote: una fila por serie TMDB<br/>sources / absent / from / unmatched"]
  H6 --> I
```

## 6. Servicio Deno — `deno/handler.ts`

El servicio auxiliar en Deno Deploy (`deno/fetch.ts` solo arranca el servidor):
un router por `pathname` que sirve los relays de media y el relay HTML. Una ruta
desconocida da 404 y no toca la red.

```mermaid
flowchart TD
  H["handler(req, relayEnabled)"] --> K1{"pathname"}
  K1 -->|"/embed, /mp4, /hls"| R{"RELAY_ENABLED"}
  R -->|no| R0["503 relay disabled"]
  R -->|"sí: /embed"| S1["handleEmbed(url)<br/>embedRouteFor → backend"]
  R -->|"sí: /mp4"| S4["handleDoodMp4(url, r, req)<br/>302 a mediaflow si hay MEDIAFLOW_URL (salvo okcdn.ru)<br/>si no, relay con Range; r por defecto playmogo.com"]
  R -->|"sí: /hls"| S5["handleHls(u, r)<br/>allowlist hosts + Referer + fallback UA Chrome"]
  K1 -->|"/fetch?url="| S6["handleFetch(url)<br/>sin allowlist activa"]
  K1 -->|"/fetch sin url"| S7["400 missing url"]
  K1 -->|"/"| S8["json usage"]
  K1 -->|otra| S9["404 not found"]
```