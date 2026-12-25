# Addon Stremio de Doramas

Cloudflare Worker que sirve el protocolo de addon de Stremio
(`com.doramasweb.stremio`; la versión vive en `src/manifest.ts`) para fuentes de
doramas. Un servicio auxiliar en **Deno Deploy** (`deno/fetch.ts`, fijado en
`deno.json`) descarga el HTML que bloquea el egress del Worker y, si se activa,
relaya media.

- **Worker**: `src/index.ts` (router) → `src/routes/` (`stremio.ts`, `install.ts`)
  → `src/services/` (`catalog.ts`, `alldoramas.ts`, `meta.ts`, `streams.ts`,
  `catalogAll.ts`) → `src/sources/` (una clase por fuente sobre `SourceBase`).
  El diagnóstico está en `src/debug/`.
- **Deno**: `deno/fetch.ts` solo arranca el servidor; el router es
  `deno/handler.ts` y las rutas, `deno/routes/*.ts`.
- **Compartido por ambos**: `shared/`.
- **Despliegue**: el Worker con **Cloudflare Workers Builds** (integración Git del
  dashboard) en cada push a `main`; Deno con su propia integración Git. Se
  despliegan por separado.
- **Verificación**: `npx tsc --noEmit` (cubre `src/` y `tests/`) y `npm test`
  (Vitest, offline; las pruebas en vivo de `tests/live` requieren `LIVE=1`). El CI
  (`.github/workflows/ci.yml`) corre ambos en cada push a `main` y en cada PR.

Detalle en `docs/`: `ENDPOINTS.md` (rutas), `FLUJOS.md` (diagramas), `CACHE.md`
(claves KV), `SERVIDORES.md` (hosts de vídeo) y `CONFIG.md` (variables). Los
fallos conocidos y las discrepancias de esos documentos están en
`docs/analisis-stremio-doramas-s.md`. **Si un documento y el código se
contradicen, manda el código.**

## Fuentes

El registro único es `src/registry.ts`: orden del fan-out, orden en el catálogo
consolidado y `enabled`. Hay 15 registradas y 13 activas.

| Prefijo | Sitio | Tipo | Estado |
|---|---|---|---|
| `dlat` | doramaslat.com | DooPlay | activa |
| `dplay` | doramedplay.net | DooPlay | activa |
| `kplay` | kdramasplay.com | DooPlay | **desactivada** (DNS con delegación rota) |
| `yandi` | yandispoiler.net | WordPress, mismo tema que kplay | activa |
| `dflix` | doramasflix.in | GraphQL | activa |
| `tudorama` | tudorama.com | WordPress | activa |
| `pandrama` | pandrama.vip | JSON `bootstrapData` | activa |
| `dyt` | doramasyt.com | HTML + AJAX | activa |
| `dsub` | doramasub.com | feeds de Blogger | activa |
| `kisskh` | kisskh.co | API JSON | activa |
| `onetouch` | onetouchtv.xyz | API cifrada | activa |
| `kissasia` | kissasia.cam | API JSON | **desactivada** (Turnstile sin Browser Rendering) |
| `korg` | kisskh.org | WordPress + feeds de Blogger | activa |
| `kclub` | kisskh.club | API JSON | activa |
| `dexpress` | doramaexpress.com | WordPress, servidores en botones | activa |

Añadir una fuente: crear la clase, instanciar el singleton, añadir la entrada al
registro y su prefijo a `idPrefixes` (`src/manifest.ts`).

## Estructura invariante

Contratos estables. Cambiarlos es trabajo de protocolo y debe cumplir la spec
(https://github.com/Stremio/stremio-addon-sdk/tree/master/docs).

### Rutas del Worker

- **Protocolo**: `/manifest.json`, `/catalog/...`, `/meta/...`, `/stream/...`.
- **Auxiliares**: `/install` (HTML; `/` redirige a ella solo si el cliente acepta
  `text/html`), `/logo.png`, `/_health` y `/cache-clear`.
- **Diagnóstico**: `/debug*`, `/catalog-all`, `/catalog-all-tmdb` y
  `/catalog-all-tmdb-result`. No se declaran en el manifest.
- Toda respuesta JSON pasa por `json()` y lleva cabeceras CORS.
- **Sin autenticación en el código**: `/cache-clear` (`?key=` borra una clave;
  `?all=1`, la caché entera por lotes) y todo el diagnóstico son públicos salvo que
  Cloudflare Access los proteja.

### Catálogos

El board tiene dos:

- `alldoramas-directory` («Todos los Doramas», `src/services/alldoramas.ts`): fusiona
  las fuentes activas en round-robin, con dedupe y 100 ítems por página. El
  desplegable mezcla géneros maestros y `Solo <fuente>`.
- `tmdb-doramas` («Doramas (TMDB)», `src/lib/tmdb/catalog.ts`): las mismas novedades
  convertidas a fichas `tmdb:{id}` buscando por título. Máximo 40 búsquedas por
  petición (los aciertos de KV no cuentan), así que una página se completa en varias
  visitas. Se descarta lo que `tmdbMatchAccepted` no acepta: score menor de 0,5 sin
  `matchVia`.

Los catálogos por fuente ya no se declaran, pero `src/services/catalog.ts` resuelve
`<catalogId>` y `<catalogId>-…` para clientes con el manifest cacheado.

### Esquema de IDs

`idPrefixes` declara `tt`, `tmdb:` y los 15 prefijos de fuente, incluidas las
desactivadas.

| Prefijo | Serie | Episodio |
|---|---|---|
| IMDb | `tt…` | `tt…:{S}:{E}` |
| `tmdb` | `tmdb:{id}` | `tmdb:{id}:{S}:{E}` |
| `dlat`, `dplay`, `dflix`, `tudorama`, `dyt`, `dexpress` | `{p}:{slug}` | `{p}:{slug}-{S}x{E}` |
| `kplay`, `yandi`, `korg` | `{p}:series:{slug}` | `{p}:ep:{slug}-{S}x{E}` |
| `dsub` | `dsub:{ruta del post}` | `dsub:{AAAA}/{MM}/{slug}-capitulo-{N}` |
| `pandrama` | `pandrama:{titleId}:{slug}` | `pandrama:{titleId}:ep:{videoId}` |
| `kisskh` | `kisskh:{dramaId}` | `kisskh:ep:{episodeId}` |
| `onetouch` | `onetouch:{id}` | `onetouch:ep:{identifier}:{playId}` |
| `kclub`, `kissasia` | `{p}:{slug o id}` | `{p}:ep:{contentId}:{episodeId}:{N}` |

- Las películas de `kplay`, `yandi` y `korg` son `{p}:movie:{slug}` y se tratan como
  episodio 1x1.
- El sitio de tudorama usa `-s{S}x{E}` en sus páginas y el de doramasyt
  `-episodio-{N}`. El id público es siempre `-{S}x{E}`; la traducción se hace en
  `buildPageUrl` y `parseId`.
- Los ids que no son el slug compartido se convierten con `toEpSlug` / `buildId`.
  `kisskh` no puede construir un id desde un slug: `buildId` devuelve `""` y, si no
  se resuelve por identidad, la fuente se salta.

### Objetos stream

- **Llevan `title` O `description`, nunca ambos.** stremio-core (el núcleo Rust de
  Android y Web) trata `title` como alias serde de `description`: un objeto con ambos
  falla como campo duplicado y el cliente descarta en silencio esos streams («No
  streams were found» mientras curl muestra la respuesta completa). Verificado en
  vivo contra web.stremio.com.
- **Todo stream necesita una fuente válida** (`url`, `externalUrl`, `infoHash` o
  `ytId`): un objeto sin ninguna invalida la lista entera.
- `/stream` termina con una fila por cada fuente consultada que devolvió 0 enlaces
  (`sourceRows` en `src/services/streams.ts`): `{name, title, externalUrl: siteUrl}`.
- Las fuentes solo devuelven enlaces (`StreamLink`). El paso común
  (`resolveStreamLinks`) deduplica, resuelve los embeds con `resolveEmbed` y construye
  los objetos.

### Identidad y fan-out de `/stream`

1. `src/lib/identity/seriesIdentity.ts` obtiene `{key, names, year, imdbId, tmdbId}`
   desde un id IMDb, un `tmdb:` o el índice `seriesinfo:v1:{videoBase}` que escribe
   `metaRoute`. El índice existe porque el slug del episodio no siempre contiene el de
   la serie (dyt: `…-latino-1x1` frente a `…-latino-sub-espanol`).
2. `src/lib/identity/seriesMatch.ts` busca la serie en cada fuente con esos nombres
   (`getCatalog({search})`), puntúa con `src/lib/titleMatch.ts` y saca el id del
   episodio de su `getMeta`. Cachea `seriesmap:v2:` (24 h) y la ausencia confirmada en
   `seriesmap:v3nx:` (7 días). Un fallo de red no escribe el negativo, por eso las
   búsquedas deben propagar el error en vez de devolver una lista vacía. El año no
   interviene: no distingue remakes con el mismo título.
3. Las fuentes que no se resolvieron reciben el slug canónico del id de origen
   (`epSlug`), y ahí entra el rescate de slug.

**Rescate de slug** (`src/lib/slugmap.ts`): si la página del episodio no se obtiene,
busca la serie por título en el sitio, lee su lista de episodios y toma el slug del
SxE pedido.

- Lo usan dlat, dplay, kplay, yandi, tudorama, dyt, dsub, dflix y onetouch, cada una
  con su buscador.
- No salta solo con un 404: en las fuentes HTML basta con que el cuerpo llegue vacío
  (403, 5xx, timeout o respuesta corta).
- Caché: `epmap:v1:{site}:{título}` (24 h) y negativos `epmap:v1nx:` (1 h). Los fallos
  de red y las listas vacías o incompletas no escriben negativo; los adapters avisan
  de los fallos parciales con `onFail`.
- Tiene 12 s en total.
- dflix busca por GraphQL y recompone el slug como `{serieSlug}-{s}x{e}`. `gqlFetch`
  (`src/lib/gql.ts`) prueba en orden los cuatro orígenes de la misma plataforma con un
  presupuesto global de 20 s: cambian `Origin`/`Referer`, no la URL.

**Matching**: stopwords, tokenizado y scoring entre títulos viven en
`src/lib/titleMatch.ts`; no crear otra copia. Umbral entre fuentes: 0,75
(`SERIES_SCORE_MIN`). La única excepción es el score de las pistas de slug en
`src/lib/tmdb/match.ts`, tolerante al posesivo.

### Matching TMDB

`tmdbLookupByTitle` (`src/lib/tmdb/match.ts`) prueba variantes del título en orden
hasta que una resuelve: el título, el título base (sin subtítulo, temporada ni año),
el título sin el número final y la pista de slug. Para cada variante:

1. Busca en `/search/tv` con `en-US`: los sitios suelen usar el título inglés y
   `es-ES` devuelve el doblado («Our Sticky Love» / «Acaramelados»).
2. Ordena los 10 primeros y pide la ficha de los que puntúan. El score definitivo se
   calcula contra todos los nombres de la ficha (es-ES, original y
   `alternative_titles`) y debe ser ≥ 0,5.
3. Si ninguno puntúa, pide la ficha de los 4 primeros de país del addon
   (KR/CN/JP/TW/TH/HK…) o, si no hay, de los 2 primeros de cualquier país.

Particularidades:

- **Resultado casi único** (`matchVia: "single"`): es lo único que se acepta sin
  score. Exige la consulta del título completo, 1-2 resultados, al menos 2 palabras
  significativas y ficha de país del addon.
- **Número final** («Shadow Detective 2»): la ficha debe tener esa temporada. Queda
  registrado como `score`.
- **Pista de slug** (`matchVia: "slug"`): solo sobre fichas de país del addon.
- Caché: `tmdb:find:v2:` (ficha 30 días; negativo 24 h, o 1 h si un candidato dio 404)
  y `tmdb:series:v2:` (30 días; 404, 1 h). Un fallo de red no se cachea.
- `matchVia` y el score se ven en `/catalog-all-tmdb`.

`/catalog-all-tmdb-result` (`src/lib/identity/coverage.ts`) dice qué fuentes tienen el
episodio 1x1 de cada serie TMDB. Usa la misma resolución que `/stream`, así que
calienta `seriesmap:v2:`. Aunque la cobertura salga de KV, cada visita sin `?tmdb=`
vuelve a pedir el catálogo a todas las fuentes. Parámetros en `docs/ENDPOINTS.md`.

### Caché

- Solo KV (`STREAM_CACHE`), nunca un estado en memoria que crezca: un `Map` a nivel de
  módulo causó crashes 1101. La única variable de módulo es la `CryptoKey` de onetouch,
  un valor fijo.
- `TTL` (`src/lib/cache.ts`) solo cubre catálogo, meta y stream; los demás TTL están
  junto a la clave que gobiernan.
- `stream:v5:{id}` se escribe solo si hay streams, para que un fallo total no quede
  30 minutos cacheado como vacío. Para limpiar un id: `/cache-clear?key=stream:v5:{id}`.
- Muchas claves llevan versión (`v2`, `v5`…): se sube cuando cambia el valor guardado,
  para no servir entradas viejas.

### Red y tiempo

- Toda llamada de red nueva necesita un timeout explícito.
- Cloudflare no corta una petición HTTP por duración mientras el cliente siga
  conectado, pero el cliente puede abandonar: `/stream` recorta la extracción apuntando
  a 29 s. El límite duro son los subrequests externos por petición (50 en el plan
  gratuito, 10.000 en el de pago); `/debug-all` y `/catalog-all*` hacen muchos.
- **`fetchHtml`** (`src/lib/fetchHtml.ts`, techo de 25 s) es la ruta por defecto: carrera
  entre el directo y `FETCH_PROXY_URL` (Deno) → Browser Rendering, si está configurado →
  proxies CORS públicos. Un 404/410 corta la cascada. Descarta respuestas de menos de
  500 bytes salvo con `allowShort`, necesario para las APIs JSON.
- **Hosts de reto** (`isChallengeHost` en `shared/stream-hosts.ts`): Browser Rendering
  primero, si está configurado, y después un directo de 4 s. Sin proxies.
- **`racerFetch`** (`src/lib/http.ts`): solo directo contra Deno, sin render, sin proxies
  y sin distinguir el 404. Lo usan dlat, dplay, tudorama y pandrama.
- **Sin navegador headless**: el puente Render y `@cloudflare/puppeteer` causaron caídas
  y crashes 1101. La única escalada es la API REST de **Cloudflare Browser Rendering**
  (`renderPage`), activa con `CF_ACCOUNT_ID` + `CF_API_TOKEN`.

## Servicio Deno

Rutas: `/fetch`, `/embed`, `/hls`, `/mp4` y `/` (uso). Cualquier otra da 404.

- **`/fetch` es un proxy abierto.** Su allowlist está comentada en
  `deno/routes/fetch.ts`: acepta cualquier URL, sigue redirecciones y no depende de
  `RELAY_ENABLED`. No dar por hecha ninguna protección.
- **`/embed?url=`** elige el backend con `embedRouteFor` (`deno/pure.ts`): VOE,
  StreamWish, savefiles, ok.ru, Morencius o Mixdrop. Con `probe=1` solo dice si lo hay.
  No existen rutas `/savefiles`, `/streamwish` ni `/voe`.
- **`/hls`** reescribe playlists y transmite segmentos. Revalida el host en cada
  redirección.
- **`/mp4`** añade `Referer` y pasa `Range`. Solo valida la URL inicial: sigue las
  redirecciones sin revalidar el host.

### Interruptor `RELAY_ENABLED`

Apagado por defecto; solo lo activa `"true"`, y hay que definirlo **en el Worker y en
Deno**.

- **Worker**: sin él, `relayBaseFromEnv` y `mediaflowFromEnv` devuelven vacío/null. Los
  embeds que necesitan relay salen como `externalUrl`, y los HLS y los MP4 con Referer de
  las fuentes KissKH/KissAsia, como la página del sitio. Los MP4 que no necesitan relay
  siguen siendo `url`.
- **Deno**: `/embed`, `/hls` y `/mp4` responden 503.
- `denoBaseFromEnv` no se condiciona: `/fetch` se necesita para el scraping.

### Hosts permitidos

- `shared/hosts.ts`: dominios de StreamWish, Mixdrop, `/hls` y `/mp4`.
- `deno/pure.ts`: savefiles/streamhls, ok.ru, voe.sx y Morencius, con sus propias
  reglas. Las páginas a las que salta VOE pueden estar en cualquier dominio público con
  https si la ruta es `/e/<código>`.
- `shared/stream-hosts.ts`: política del Worker (qué se resuelve y qué sale como enlace
  externo). No implica que Deno lo soporte.

**Dominios exactos y sus subdominios, nunca patrones**: con `streamwish-*` o
`dood.<tld>` cualquiera puede registrar un dominio que pase el filtro. Si un proveedor
cambia de dominio se añade a mano, tras comprobar que no esté en venta o aparcado. Un
embed desconocido sale como `externalUrl`; un CDN desconocido da 403 y el log de Deno
muestra el host.

### mediaflow-proxy-light (opcional)

Docker propio, hoy en la LAN. Requiere `RELAY_ENABLED=true` y `MEDIAFLOW_URL`, con
`MEDIAFLOW_API_PASSWORD` si tiene contraseña. **La contraseña viaja en la URL que recibe
el cliente**, y `/debug-extractor` la devuelve en su JSON.

- **En el Worker** (`src/lib/mediaflow.ts`): solo los MP4 de Dood, por `/proxy/stream`,
  con preferencia sobre `/mp4` de Deno.
- **En Deno**: Mixdrop y, si hay `MEDIAFLOW_URL`, los MP4 de `/mp4` salvo `okcdn.ru`;
  ambos con una redirección 302. Sin `MEDIAFLOW_URL` en Deno, Mixdrop da 502 aunque la
  sonda responda 200.
- Los extractores Voe, Okru, Streamtape y FileLions de mediaflow fallaron en la prueba
  local: no añadirlos sin volver a verificarlos.

## Capa volátil (cambio esperado)

Todo lo que toca el markup de los sitios o un host de vídeo se rompe cuando cambia el
upstream. Se arregla in situ, sin dejar la variante vieja detrás.

### Scraping de fuentes

- Cada fuente implementa `parseCards`, `listEpisodes` y `extractEmbeds` sobre
  `SourceBase`; lo común de DooPlay está en `src/sources/dooplay/parser.ts`.
- **Reproductor DooPlay** (`dooPlayerEmbeds`):
  `<li class="dooplay_player_option" data-post data-nume data-type>` → POST a
  `admin-ajax.php` con `action=doo_player_ajax` → `{"embed_url": "…"}`.
- **tudorama** se parsea por bloque `<article>`, no con un regex global: la tarjeta
  repite el enlace en el `<h3>` y un regex global asignaba a cada slug el título de la
  siguiente.
- **pandrama**: los servidores llegan con `src: ""` y un `sealed_src` firmado que hay que
  resolver (`{id, src, type}`) antes de clasificarlos; si no, la fuente da 0 streams. Los
  servidores con DRM salen como enlace a su página.

### Extracción de embeds

Extracción manual: HTTP directo más parse/unpack. `resolveEmbed`
(`src/lib/extractors.ts`) es el único punto de decisión; lo que no se resuelve sale como
`externalUrl`. Un host nuevo se añade con otro extractor manual, no con un navegador.

| Host | Dónde se resuelve |
|---|---|
| Dood, mp4upload, hexload, pixeldrain, Google Drive | Worker |
| VOE | Deno `/embed`, sin sonda previa |
| StreamWish, luluvdo, Mixdrop, ok.ru, Morencius, savefiles | Deno `/embed`, tras una sonda cacheada por host |
| Streamtape, byse, lulustream, vk y demás descartados | nunca: siempre `externalUrl` (ver `DECISIONES.md`) |

- Solo van a la sonda las URLs con forma `/e/`, `/embed/` o `/videoembed/` + código
  (`isEmbedShape`). Los enlaces `/embed-<código>.html` de savefiles no la cumplen y salen
  como `externalUrl` aunque el relay esté activo.
- **IP-bound**: las URLs de savefiles, StreamWish, VOE y ok.ru quedan firmadas para la IP
  que las pide. Por eso Deno resuelve y sirve todo desde la misma IP. `extractSavefiles`,
  `extractStreamwish` y `extractMixdrop` existen en el Worker **solo** para
  `/debug-extractor`: usarlos para streams produce enlaces muertos (403).
- `unpackPacker` (`shared/packer.ts`) revierte el packing `eval(function(p,a,c,k,e,d){…})`.
  Hay una sola copia para el Worker y Deno.
- `isDecoyUrl` filtra enlaces señuelo en `/stream`.

**Dood** (`isDoodHost`: `dood.la`, `dood.wf`, `doodstream.com`, `ds2play.com`,
`dsvplay.com`, `do7go.com`, `playmogo.com`). **No es StreamWish**: es MP4 progresivo, no
HLS.

1. El HTML del embed trae `$.get('/pass_md5/<hash>/<code>')`; ese GET devuelve la base del
   CDN en texto plano.
2. El player añade 10 caracteres aleatorios y `?token=<code>&expiry=<ms>`.
3. El MP4 exige `Referer` del host del embed y no es IP-bound: `extractDood` lo resuelve
   en el Worker y se sirve por mediaflow o por `/mp4` de Deno. Sin relay sale como
   `externalUrl`.

`dsvplay`, `do7go` y `playmogo` tienen reto de Cloudflare: sin Browser Rendering pueden no
resolverse. Falta validarlos en producción.

**luluvdo** (familia filelions): el master está en `cdn-tnmr.org`, y variantes y segmentos
exigen `Referer` igual a la URL exacta del embed y UA Chrome de escritorio. Por eso
`handleStreamwish` propaga `r=<embed>` y `handleHls`, que empieza con UA móvil, reintenta
con Chrome ante cualquier respuesta no válida. Los demás espejos de StreamWish usan
`Referer: https://streamwish.top/`.

## Diagnóstico

- `/debug-all`: por cada fuente activa, toma series recientes de su catálogo, las expande a
  episodios y prueba los streams. `?n=` episodios por fuente (10 por defecto, máximo 25) o
  `?ids=` para ids concretos.
- `/debug-extract?id=`: fan-out completo para un id, sin la caché de `/stream` ni
  filtro de señuelos.
- `/debug-extractor?url=`: un embed concreto (savefiles, StreamWish, Drive, Mixdrop o Dood).
- `/debug-host?url=` y `/debug-render?url=`: HTML por fetch directo o por Browser Rendering.

## Reglas

- Un solo deployer: Cloudflare Workers Builds. No añadir un workflow de GitHub Actions con
  `wrangler deploy`: haría doble despliegue en cada push a `main`.
- Sin archivos de backup commiteados (`*.bak`); el historial de git es el backup.
- Eliminar el código reemplazado: los extractores muertos y las variables de entorno sin uso
  son ruido, no redes de seguridad.
- Subir `MANIFEST.version` en cambios visibles para el usuario.
