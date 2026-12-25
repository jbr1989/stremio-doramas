# Endpoints de DoramasWeb

Revisado: 2026-12-24 · manifest **1.18.3** · 13 fuentes activas
(`dlat`, `dplay`, `yandi`, `dflix`, `tudorama`, `pandrama`, `dyt`, `dsub`,
`kisskh`, `onetouch`, `korg`, `kclub`, `dexpress`; `kplay` y `kissasia` están
comentadas en `src/registry.ts`).

Hay **dos despliegues**:

- **Worker** (Cloudflare): protocolo Stremio + endpoints de diagnóstico.
  Toda respuesta pasa por `json()` y lleva cabeceras CORS (de ahí el prefijo
  `https://<worker>` de los ejemplos).
- **Servicio Deno** (`deno/fetch.ts`): relay de HTML y los hosts IP-bound
  (savefiles, StreamWish, Dood). El Worker nunca lo llama directamente
  para video: le pasa la URL al cliente.

| Familia | Quién lo consume |
|---|---|
| `/manifest.json`, `/catalog`, `/meta`, `/stream` | Stremio |
| `/logo.png` | Stremio (artwork) |
| `/cache-clear`, `/_health` | Operación manual / uptime |
| `/debug*`, `/catalog-all*` | Diagnóstico (nadie en producción) |
| Deno `/fetch`, `/embed`, `/hls`, `/mp4` | Worker y Stremio |

Los **diagramas Mermaid** de qué funciones se ejecutan en cada endpoint están en
`docs/FLUJOS.md` y el inventario de la caché KV en `docs/CACHE.md`.

---

## 1. Protocolo Stremio

### `GET /` · `GET /manifest.json`

Manifest del addon `com.doramasweb.stremio`: `resources` (`catalog`, `meta`,
`stream`), `types` (`series`, `movie`), los dos catálogos del board
(`alldoramas-directory`, `tmdb-doramas`) e `idPrefixes`. Reescribe `logo` al
origin del request (local → `localhost`, producción → `workers.dev`).
Si `/` llega con `Accept: text/html` (un navegador), responde 302 a `/install`;
sin esa cabecera sigue devolviendo el manifest JSON.

### `GET /install`

Página HTML de instalación (`src/routes/install.ts`): muestra la URL del manifest
con botón de copiar y un enlace `stremio://` para instalar. Sin CORS (es para
navegadores, no para la API). Usa el origin del request, sin variables de entorno.

### `GET /logo.png`

PNG embebido en el Worker (`src/logo.ts`), `Cache-Control: public, max-age=86400`.
Sin dependencias externas.

### `GET /catalog/{type}/{id}/{extra}.json`

Catálogo del board.

| `id` | Qué devuelve |
|---|---|
| `alldoramas-directory` | «Todos los Doramas»: consolida las 12 fuentes en round-robin con dedupe, tope de 100 ítems/página. `genre` acepta los géneros maestros o `Solo <fuente>` (filtra directo a ese sitio, sin fan-out). |
| `tmdb-doramas` | «Doramas (TMDB)»: novedades de las fuentes (mismo fan-out y ventana que el consolidado) convertidas a ficha TMDB, ids `tmdb:{id}`. Máx. 40 búsquedas de red por petición y se descarta lo que no puntúe ≥ 0,5. |
| `<fuente>-directory` | **Legacy**: ya no se declara en el manifest, pero se sigue resolviendo para clientes con manifest cacheado. |

`extra` = `search=…&skip=…&genre=…` separados por `&` dentro del path
(`/catalog/series/tmdb-doramas/search=acaramelados.json`). También acepta
`?search=` y `?genre=` por query string.

### `GET /meta/{type}/{id}.json`

Ficha + `videos[]` con los ids de episodio.

- `tmdb:{id}` → identidad canónica (`src/lib/identity/seriesIdentity.ts`) y fan-out a las
  12 fuentes con el nombre ES/original de la ficha.
- `tt{imdb}` → ficha ligera vía IMDb.
- id de fuente → scrape de la página del sitio.

De paso indexa `seriesinfo:v1:{videoBase}` para que `/stream` sepa a qué serie
pertenece un episodio suelto (el slug del episodio no siempre contiene el de la
serie).

### `GET /stream/{type}/{id}.json`

Los streams de un episodio: resolución de identidad → fan-out a todas las
fuentes → rescate de slug por título si la fuente responde 404 → extractores.

- Cada stream lleva `title` **o** `description`, nunca los dos (stremio-core los
  deserializa como alias serde y descarta la lista entera), y `url` o
  `externalUrl`.
- Al final añade **una fila por fuente que devolvió 0 streams**
  (`{name, title, externalUrl: siteUrl}`) para que se vea qué sitio falló.
- La caché `stream:v5:{id}` (30 min) solo se escribe si hay streams reales.

### `GET /cache-clear?key=<clave KV completa>`

Borra **una** clave de KV. `GET /cache-clear?all=1[&cursor=<cursor>]` barre la
caché por lotes de 500 (`{deleted, cursor, done}`; repetir con el `cursor` hasta
`done: true`). No hay barrido por prefijo. Ejemplos: `stream:v5:dlat:slug-1x1`, `meta:v3:dlat:slug`,
`epmap:v1:dlat:titulo`, `tmdb:find:v2:titulo:2026`.

### `GET /_health`

`{ status: "alive", version, kv: "bound"|"missing" }`. Para uptime checks.

---

## 2. Diagnóstico (Worker)

Todos devuelven JSON y no están en el manifest.

### `GET /debug?check=1`

Estado de configuración (`src/debug/status.ts`), lo primero que se mira cuando
"no salen streams". Solo `set`/`not set`/`invalid`:
nunca devuelve secretos ni direcciones.

- `version` (manifest), `deploy` (id y fecha de la versión desplegada; `null`
  sin el binding `CF_VERSION_METADATA`) y `sources` (fuentes activas).
- `tmdbKey`, `kvBinding`, `fetchProxy`, `relay`, `mediaflow`, `browserRendering`.
- `warnings`: qué falta, qué es incoherente y por qué un valor es `invalid` (solo
  avisa, no bloquea): URLs `http(s)` (`FETCH_PROXY_URL` acabada en `/fetch`),
  `TMDB_KEY` y `CF_ACCOUNT_ID` de 32 hexadecimales, `RELAY_ENABLED` `true`/`false`,
  `STREAM_CACHE` con `get`/`put` y el resto texto.

Sin parámetros no usa red. Con `?check=1` añade `checks`: `kv` (lectura), `tmdb`
(`/configuration`) y `deno` (`/hls` sin URL; también dice si el relay está activo
allí y avisa si no coincide con el Worker). Timeout de 5 s por prueba; los
resultados de red se guardan 60 s en `debug:check:v1` (`cached`, `at`).

### `GET /debug-extract?id=<id>`

Fan-out **completo** de streams para un id, mezclando todas las fuentes, sin KV
ni filtros. Útil para ver qué devuelve la resolución en crudo.

### `GET /debug-all?n=10&ids=`

Chequeo **por fuente** (una fila por episodio, 12 fuentes):

1. `getCatalog` de esa fuente → series recientes;
2. `getMeta` de cada serie → expande a episodios reales;
3. `def.getStreams` de esa misma fuente con esos ids.

`n` = episodios por fuente (1–25, default 10), `ids=` hace override manual
(`modo: "manual"`). Cada fila trae `sample` (título → externalUrl → hostname) y
`tipo` (`hls`/`mp4`/`external`). Concurrencia 3, techo 45 s por chequeo.
**Ojo en plan free**: ~100 subrequests por invocación.

### `GET /debug-render?url=&ref=&wait=&selector=`

Prueba Cloudflare Browser Rendering (`/content`): devuelve `htmlLen`,
`isChallenge`, `media` detectado y un snippet. `wait` =
`load`/`domcontentloaded`/`networkidle0`/`networkidle2`; con `selector` el
timeout sube a 28 s.

### `GET /debug-host?url=`

`fetch` directo (UA móvil + Referer de doramasflix) a un embed: status,
content-type, URLs `mp4/mkv/m3u8/ts` encontradas en el HTML y snippet. Timeout
10 s. Sin proxies ni render.

### `GET /debug-extractor?url=<embed>`

Autodetecta la familia del extractor y la ejecuta:

| Familia | Hosts |
|---|---|
| savefiles | `savefiles.com`, `streamhls.to` |
| streamwish | `isStreamwishHost` (`shared/hosts.ts`: streamwish.to, embedwish.com, swishsrv.com, luluvdo.com) |
| drive | `drive.google.com` |
| mixdrop | `isMixdropHost` (`shared/hosts.ts`: mixdrop.top, mixdrop.co, m1xdrop.bz) |
| dood | `isDoodHost` (`shared/stream-hosts.ts`: do7go.com, playmogo.com, dood.la, dood.wf, doodstream.com, ds2play.com, dsvplay.com) |

Devuelve `streamUrl` + extras (`proxyUrl`, `denoUrl`, `ipBound`). Añadir una
familia = una entrada en la tabla `DEBUG_EXTRACTORS`, no una ruta nueva.
`denoUrl` y `proxyUrl` salen `null` si `RELAY_ENABLED` no es `true`.

### `GET /catalog-all?source=`

Primera página del catálogo de **cada** fuente del registry en una llamada, sin
dedupe ni filtros. `source` = prefijo, `catalogId` o label (si falta, todas).
Timeout 20 s por fuente y errores aislados por fuente.

### `GET /catalog-all-tmdb?source=&budget=`

Igual que `/catalog-all` más `tmdbId`, `tmdb`, `tmdbScore`, `tmdbStatus` y
`tmdbVia` por meta.

- Cache-first `tmdb:find:v2:` (ficha 30 d, negativo `{missing}` 24 h).
- `budget` = búsquedas de red por petición (60 por defecto, máx 90); memo por
  título completo + año (varias fuentes, una sola búsqueda) y deadline TMDB 12 s.
- `tmdbVia` dice cómo se aceptó: `score` (puntuó), `single` (resultado único de
  la búsqueda) o `slug` (pista del slug del id).

### `GET /catalog-all-tmdb-result?source=&budget=&cover=&tmdb=&limit=`

El mismo volcado **pivotado**: una fila por serie TMDB y dentro, las fuentes.

```json
{
  "modo": "catalog-all-tmdb-result",
  "coverBudget": 6, "coverSeries": 207, "coverCached": 13, "coverMissing": 194,
  "coverFound": 10,
  "series": [
    {
      "tmdbId": 317326, "tmdb": "tmdb:317326", "name": "Fool in Love", "score": 0.87,
      "found": 8, "checked": 12,
      "sources": { "dplay": "dplay:to-my-beloved-thief-1x1", "dyt": "dyt:live-in-love-1x1" },
      "absent":  { "dlat": "no-series", "tudorama": "timeout" },
      "from": ["pandrama:4662:fool-in-love", "korg:series:fool-in-love"]
    }
  ],
  "unmatched": [ { "source": "dplay", "id": "…", "tmdbStatus": "not_found" } ]
}
```

- `sources` = fuentes con el **episodio 1x1** y su id resuelto; `absent` = las
  que no, con motivo (`no-series`/`no-episode`/`error`/`timeout`); `from` = ids
  de catálogo que apuntan a esa serie. Ordenado por `found` desc.
- `cover` = series nuevas a resolver por petición (6 por defecto, máx 40, `0` =
  solo KV), deadline 22 s, concurrencia 3.
- `tmdb=<id>` cubre una sola serie sin volcar el catálogo (3 ms si está en KV).
- `limit` recorta metas por fuente antes del pivote.
- Cachea en `tmdb:cover:v1:{tmdbId}` (24 h; 1 h si alguna fuente dio `timeout`/`error`) y **calienta `seriesmap:v2:`** para
  que el `/stream` de esas series salga de KV.

---

## 3. Servicio Deno Deploy (`deno/fetch.ts`)

Existe porque los sitios bloquean el egress del Worker y porque savefiles y
StreamWish acuñan URLs **atadas a IP**: extracción y segmentos deben salir por
la misma IP estable.

| Endpoint | Qué hace |
|---|---|
| `GET /fetch?url=` | Relay HTML para `fetchHtml` (se corre contra el directo y gana el primer HTML válido). Sin `url` da 400. **La allowlist de dominios está comentada: hoy acepta cualquier URL.** Ej.: `/fetch?url=https://doramaslat.com/`. |
| `GET /embed?url=<embed>` | Decide el backend con `embedRouteFor` (VOE, StreamWish, savefiles, mixdrop, morencius) y sirve el resultado. `probe=1` solo devuelve el backend. Ej.: `/embed?url=https://streamwish.to/e/abc123&probe=1`. |
| `GET /hls?u=&r=` | Rewrite HLS genérico. `u` = playlist, `r` = Referer exacto del embed, Reintenta con UA Chrome si el móvil recibe 403 (familia lulu/filelions). |
| `GET /mp4?url=&r=` | Relay de MP4 progresivo de la familia Dood, pasando el `Range` del cliente. `r` = Referer del host del embed (obligatorio, no es IP-bound). |

Router en `deno/handler.ts`: `/` muestra el uso y cualquier otra ruta da **404**.
`/savefiles` y `/streamwish` ya no son rutas propias; van por `/embed`.
`/embed`, `/hls` y `/mp4` dan 503 sin `RELAY_ENABLED=true`.

Las allowlists de `/embed`, `/hls` y `/mp4` están en `shared/hosts.ts`: dominios
exactos y sus subdominios, sin patrones. Un host fuera de la lista se rechaza.

---

## 4. Flujo de una petición de reproducción

```
Stremio  →  /meta/series/tmdb:291496.json
              └─ resolveIdentity → seriesinfo:v1:… → videos[] (ids de episodio)

Stremio  →  /stream/series/tmdb:291496:1:1.json
              ├─ resolveIdentity(tmdb:291496)          {tt, tmdbId, names, year}
              ├─ resolveEpisodeIds(identity, 1x1)      → seriesmap:v1:{prefix}:{key}
              │    └─ por fuente: getCatalog({search}) → score → getMeta → mapa {SxE: id}
              ├─ def.getStreams(id) por fuente          (fetchHtml + embeds)
              └─ dedupe + filas de fuentes vacías
```

Si el id viene de un sitio (`dlat:…-1x1`), el prefijo de origen se salta la
resolución: ya tiene el id correcto.

---

## 5. Caché KV (`STREAM_CACHE`)

El inventario completo (clave, qué guarda, TTL, dónde se escribe y reglas de
negativos) está en [`docs/CACHE.md`](CACHE.md).

Resumen: un único binding `env.STREAM_CACHE`; `cacheGet`/`cacheSet`
(`src/lib/hosts.ts`) serializan a JSON con `expirationTtl`; las claves siguen
`ns:vN:...`; la invalidación es por caducidad o
`GET /cache-clear?key=<clave>`. No hay estado en memoria a nivel de módulo
(un `Map` así creció sin límite y provocó crashes 1101).

---

## 6. Presupuestos de tiempo

| Fase | Tope |
|---|---|
| Invocación del Worker | 30 s de muro |
| `fetchHtml` | 25 s (directo 8 s / relay 12 s) |
| Resolución entre fuentes | 8 s total, 6 s por fuente |
| Rescate de slug (`slugmap`) | 12 s |
| Fan-out de streams | 18 s |
| `debug-all` por chequeo | 45 s |
| `catalog-all*` por fuente | 20 s |
| TMDB (búsqueda) | deadline 12 s |

Toda llamada de red nueva necesita un `AbortSignal.timeout` explícito.

---

## 7. Pendiente

- **`/tmdb/{id}`** (propuesto, sin implementar): la serie con su mapa de
  episodios por fuente y, opcionalmente, los streams del 1x1. Hoy la respuesta
  más cercana es `/catalog-all-tmdb-result?tmdb=<id>`, que solo devuelve el 1x1
  y los motivos de ausencia.