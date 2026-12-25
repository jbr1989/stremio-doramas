# Endpoints de DoramasWeb

Revisado: 2026-12-25 · 13 fuentes activas
(`dlat`, `dplay`, `yandi`, `dflix`, `tudorama`, `pandrama`, `dyt`, `dsub`,
`kisskh`, `onetouch`, `korg`, `kclub`, `dexpress`; `kplay` y `kissasia` están
desactivadas en `src/registry.ts`).

Hay **dos despliegues**:

- **Worker** (Cloudflare): protocolo Stremio + endpoints de diagnóstico.
  Las respuestas JSON pasan por `json()` y llevan cabeceras CORS. No las llevan
  `/logo.png`, `/install`, la redirección de `/` ni el 400 de `/debug-host`.
- **Servicio Deno** (`deno/fetch.ts`): relay de HTML y, con `RELAY_ENABLED=true`, de
  vídeo: los hosts IP-bound (savefiles, StreamWish, VOE, ok.ru), Morencius, Mixdrop
  (vía mediaflow) y los MP4 que exigen Referer, como los de Dood. El vídeo no pasa por
  el Worker, que da la URL al cliente; solo pregunta antes con `/embed?…&probe=1`
  (5 s) si hay backend y lo guarda en `embedprobe:v1:{host}`.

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
| `alldoramas-directory` | «Todos los Doramas»: consolida las fuentes activas en round-robin con dedupe, tope de 100 ítems/página. `genre` acepta los géneros maestros o `Solo <fuente>` (filtra directo a ese sitio, sin fan-out). |
| `tmdb-doramas` | «Doramas (TMDB)»: novedades de las fuentes (mismo fan-out y ventana que el consolidado) convertidas a ficha TMDB, ids `tmdb:{id}`. Máx. 40 búsquedas de red por petición y se descarta lo que no puntúe ≥ 0,5, salvo que sea un resultado casi único (`matchVia: single`). Sin `TMDB_KEY` sale vacío. |
| `<fuente>-directory` | **Legacy**: ya no se declara en el manifest, pero se sigue resolviendo para clientes con manifest cacheado. Los de `kplay` y `kissasia`, desactivadas, devuelven `metas` vacío. |

`extra` = `search=…&skip=…&genre=…` separados por `&` dentro del path
(`/catalog/series/tmdb-doramas/search=acaramelados.json`). También acepta
`?search=` y `?genre=` por query string.

### `GET /meta/{type}/{id}.json`

Ficha + `videos[]` con los ids de episodio.

- `tmdb:{id}` → solo TMDB (detalle y temporadas), con ids de episodio
  `tmdb:{id}:{S}:{E}`. No consulta ninguna fuente: eso ocurre en `/stream`.
- `tt{imdb}` → ficha de TMDB (`/find` y `/tv`), con Cinemeta como respaldo.
- id de fuente → scrape de la página del sitio.

De paso indexa `seriesinfo:v1:{videoBase}` para que `/stream` sepa a qué serie
pertenece un episodio suelto (el slug del episodio no siempre contiene el de la
serie).

### `GET /stream/{type}/{id}.json`

Los streams de un episodio: resolución de identidad → fan-out a todas las fuentes, que
devuelven enlaces (con rescate de slug por título si la página no se obtiene) → paso
común que deduplica y extrae cada embed una sola vez.

- Cada stream lleva `title` **o** `description`, nunca los dos (stremio-core los
  deserializa como alias serde y descarta la lista entera), y `url` o
  `externalUrl`.
- Al final añade **una fila por fuente consultada que devolvió 0 enlaces**
  (`{name, title, externalUrl: siteUrl}`): «❌ No devuelve nada», o «⚠️ Error o timeout»
  si falló. Se cuenta antes de extraer y filtrar: una fuente cuyos enlaces acaban en
  nada no tiene fila, y tampoco la que no se consultó por falta de id.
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

Todos devuelven JSON (salvo el 400 en texto de `/debug-host` sin `url`), no están en el
manifest y **son públicos**: el código no pide autenticación, tampoco en `/cache-clear`.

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

Fan-out **completo** de streams para un id, mezclando todas las fuentes. Se
salta la caché `stream:v5:` y el filtro de señuelos, pero sigue usando el resto de KV
(`seriesinfo`, `seriesmap`, `epmap`, `tmdb:*`, `embedprobe`): un negativo cacheado
también afecta aquí.

### `GET /debug-all?n=10&ids=`

Chequeo **por fuente** (una fila por episodio, todas las activas):

1. `getCatalog` de esa fuente → series recientes;
2. `getMeta` de cada serie → expande a episodios reales;
3. `def.getStreams` de esa misma fuente con esos ids y extracción de sus embeds.

`n` = episodios por fuente (1–25, default 10), `ids=` hace override manual
(`modo: "manual"`). Cada fila trae `tipos` (recuento `hls`/`mp4`/`external`)
y `sample`, un array con `{servidor, tipo, name, url}` por stream; las filas con error o
sin episodios no traen `sample`. Techo de 45 s por chequeo. La concurrencia es 3 **por
fuente**, y todas las fuentes van en paralelo.
**Ojo en el plan gratuito** (50 subrequests por petición): con `n=10` son hasta 130
episodios, cada uno con varias llamadas, más los catálogos y las fichas.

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

Devuelve `streamUrl` más los extras de cada familia: `denoUrl` e `ipBound` (streamwish y
drive), `mediaflowUrl` (mixdrop y dood), `proxyUrl` y `browserRendering` (dood);
savefiles no tiene. ⚠️ `mediaflowUrl` incluye la contraseña de mediaflow. Añadir una
familia = una entrada en la tabla `DEBUG_EXTRACTORS`, no una ruta nueva.
`denoUrl`, `proxyUrl` y `mediaflowUrl` salen `null` si `RELAY_ENABLED` no es `true`.

### `GET /catalog-all?source=`

Primera página del catálogo de **cada** fuente del registry en una llamada, sin
dedupe ni filtros. `source` = prefijo, `catalogId` o label (si falta, todas).
Timeout 20 s por fuente y errores aislados por fuente.

### `GET /catalog-all-tmdb?source=&budget=`

Igual que `/catalog-all` más `tmdbId`, `tmdb`, `tmdbScore`, `tmdbStatus` y
`tmdbVia` por meta.

- Cache-first `tmdb:find:v2:` (ficha 30 d, negativo `{missing}` 24 h, o 1 h si
  se descartó un candidato con 404).
- `budget` = búsquedas de red por petición (60 por defecto, máx 90); memo por
  título completo + año (varias fuentes, una sola búsqueda) y un plazo de 12 s
  desde el inicio de la petición, incluida la carga de catálogos. Pasado el plazo no se
  lanzan búsquedas nuevas, pero las que están en curso terminan.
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
      "found": 8, "checked": 13,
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
  solo KV), concurrencia 3, 9 s por serie y 22 s en total. Ese plazo empieza **después**
  de los catálogos y de TMDB, así que la petición entera puede pasar de 30 s.
- `tmdb=<id>` cubre una sola serie sin volcar el catálogo (3 ms si está en KV). La
  respuesta cambia de forma: `modo` es `cover-tmdb`, `series` es un objeto (o `null`) y
  no hay `unmatched` ni campos `cover*`. Ignora `cover`.
- `limit` recorta metas por fuente antes del pivote.
- Cachea en `tmdb:cover:v1:{tmdbId}` (24 h; 1 h si alguna fuente dio `timeout`/`error`) y **calienta `seriesmap:v2:`** para
  que el `/stream` de esas series salga de KV.

---

## 3. Servicio Deno Deploy (`deno/fetch.ts`)

Existe porque los sitios bloquean el egress del Worker y porque savefiles, StreamWish,
VOE y ok.ru acuñan URLs **atadas a IP**: extracción y segmentos deben salir por
la misma IP estable.

| Endpoint | Qué hace |
|---|---|
| `GET /fetch?url=` | Relay HTML para `fetchHtml` (se corre contra el directo y gana el primer HTML válido). Sin `url` da 400. **La allowlist de dominios está comentada: hoy acepta cualquier URL.** Ej.: `/fetch?url=https://doramaslat.com/`. |
| `GET /embed?url=<embed>` | Decide el backend con `embedRouteFor` (VOE, StreamWish, savefiles, ok.ru, Mixdrop, Morencius) y sirve el resultado. `probe=1` solo devuelve el backend. Ej.: `/embed?url=https://streamwish.to/e/abc123&probe=1`. |
| `GET /hls?u=&r=` | Rewrite HLS genérico. `u` = playlist, `r` = Referer exacto del embed. Empieza con UA móvil y reintenta con UA Chrome ante cualquier respuesta no válida (lo necesita la familia lulu/filelions). |
| `GET /mp4?url=&r=` | Relay de MP4 progresivo, pasando el `Range` del cliente: Dood, ok.ru (`okcdn.ru`) y los CDN de kisskh (`zudrama.top`, `hlscdn.vip`). `r` = Referer; si falta, `https://playmogo.com/`. Si Deno tiene `MEDIAFLOW_URL`, responde 302 a mediaflow, con la contraseña en la URL, salvo para `okcdn.ru`. |

Router en `deno/handler.ts`: `/` muestra el uso y cualquier otra ruta da **404**.
`/savefiles` y `/streamwish` ya no son rutas propias; van por `/embed`.
`/embed`, `/hls` y `/mp4` dan 503 sin `RELAY_ENABLED=true`.

Los hosts permitidos son dominios exactos y sus subdominios, sin patrones:

- `shared/hosts.ts`: StreamWish y Mixdrop (para `/embed`), y los CDN de `/hls` y `/mp4`.
- `embedRouteFor` en `deno/pure.ts`: savefiles/streamhls, ok.ru, VOE y Morencius.

Un host inicial fuera de la lista se rechaza. Las **redirecciones** no se tratan igual:

- `/hls` revalida cada salto.
- `/mp4` solo valida la URL inicial y sigue las redirecciones a cualquier host.
- Las páginas a las que salta VOE pueden estar en cualquier dominio público con https, si
  conservan la ruta `/e/<código>`.

Más detalle en `deno/README.md`.

---

## 4. Flujo de una petición de reproducción

```
Stremio  →  /meta/series/tmdb:291496.json
              └─ getTmdbMeta (solo TMDB) → videos[] (ids de episodio)
                 y se indexa seriesinfo:v1:…

Stremio  →  /stream/series/tmdb:291496:1:1.json
              ├─ resolveIdentity(tmdb:291496)          {tt, tmdbId, names, year}
              ├─ resolveEpisodeIds(identity, 1x1)      → seriesmap:v2:{prefix}:{key}
              │    └─ por fuente: getCatalog({search}) → score → getMeta → mapa {SxE: id}
              ├─ def.getStreams(id) por fuente          → enlaces, sin extraer
              ├─ resolveStreamLinks                     → dedupe + resolveEmbed por embed
              └─ filtro de señuelos + filas de fuentes sin enlaces
```

Si el id viene de un sitio (`dlat:…-1x1`), el prefijo de origen se salta la
resolución: ya tiene el id correcto.

---

## 5. Caché KV (`STREAM_CACHE`)

El inventario completo (clave, qué guarda, TTL, dónde se escribe y reglas de
negativos) está en [`docs/CACHE.md`](CACHE.md).

Resumen: un único binding `env.STREAM_CACHE`; `cacheGet`/`cacheSet`
(`src/lib/cache.ts`) serializan a JSON con `expirationTtl`; casi todas las claves siguen
`ns:vN:...` (la de catálogo no lleva versión); la invalidación es por caducidad o con
`/cache-clear` (`?key=<clave>` o `?all=1`). No hay estado en memoria que crezca: un `Map`
a nivel de módulo provocó crashes 1101. Lo único que se guarda así es la `CryptoKey` de
`onetouch`, un valor fijo.

---

## 6. Presupuestos de tiempo

| Fase | Tope |
|---|---|
| `/stream` completo | apunta a 29 s, aunque Cloudflare no corta por duración mientras el cliente siga conectado |
| `fetchHtml` | 25 s (directo 8 s / relay 12 s) |
| Resolución entre fuentes | 8 s en total (10 s sin slug de respaldo; 9 s por serie en la cobertura), 6 s por fuente |
| Rescate de slug (`slugmap`) | 12 s |
| Fan-out de streams (solo recoger enlaces) | 18 s |
| Extracción de embeds | 8 s en total (mínimo 1,5 s si no queda margen), 6 s por embed |
| `debug-all` por chequeo | 45 s |
| `catalog-all*` por fuente | 20 s |
| TMDB en `/catalog-all-tmdb*` | 12 s desde el inicio de la petición |
| Cobertura en `/catalog-all-tmdb-result` | 22 s desde que acaban catálogos y TMDB, 9 s por serie |

Toda llamada de red nueva necesita un `AbortSignal.timeout` explícito.

---

## 7. Pendiente

- **`/tmdb/{id}`** (propuesto, sin implementar): la serie con su mapa de
  episodios por fuente y, opcionalmente, los streams del 1x1. Hoy la respuesta
  más cercana es `/catalog-all-tmdb-result?tmdb=<id>`, que solo devuelve el 1x1
  y los motivos de ausencia.