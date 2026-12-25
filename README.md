# stremio-doramas — Addon de Doramas para Stremio

Addon de Stremio para ver **doramas en español** (sub español/latino), corriendo como Cloudflare Worker. Agrega catálogos, metadatos y streams de varios sitios de doramas.

> Basado en el addon original de anime
> [Vegettoson83-latanime-stremio-addon](https://github.com/Vegettoson83/Vegettoson83-latanime-stremio-addon),
> cuya arquitectura (Cloudflare Worker + proxy Deno) se adapta aquí a fuentes de doramas.

## Fuentes implementadas

| Prefijo del ID | Sitio | Archivo | Tecnología | Estado |
|---|---|---|---|---|
| `dlat:` | [doramaslat.com](https://doramaslat.com) | `src/sources/doramas.ts` | WordPress + tema DooPlay | ✅ Funcional |
| `dplay:` | [doramedplay.net](https://doramedplay.net) | `src/sources/doramas.ts` | WordPress + tema DooPlay | ✅ Funcional |
| `kplay:` | [kdramasplay.com](https://kdramasplay.com) | `src/sources/kdramasplay.ts` | WordPress + tema DooPlay | ✅ Funcional (problema de streams resuelto, ver abajo) |
| `dflix:` | [doramasflix.in](https://doramasflix.in) | `src/sources/doramasflix.ts` | App propia (GraphQL) | ✅ Funcional |
| `tudorama:` | [tudorama.com](https://tudorama.com) | `src/sources/tudorama.ts` | WordPress + tema WStream | ⚠️ Miniaturas/pósters en blanco en Stremio Web (ver problema conocido) |
| `pandrama:` | [pandrama.tv](https://www.pandrama.tv) | `src/sources/pandrama.ts` | App propia (Laravel + React) | ✅ Funcional |
| `dsub:` | [doramasub.com](https://www.doramasub.com) | `src/sources/doramasub.ts` | Blogger + API Feeds | ✅ Funcional |
| `dyt:` | [doramasyt.com](https://www.doramasyt.com) | `src/sources/doramasyt.ts` | App propia (carga dinámica) | ✅ Funcional |
| `yandi:` | [yandispoiler.net](https://yandispoiler.net) | `src/sources/yandispoiler.ts` | WordPress + DooPlay (base `kplay`) | ✅ Funcional |
| `kisskh:` | [kisskh.co](https://kisskh.co) | `src/sources/kisskh.ts` | API firmada | ✅ Funcional |
| `korg:` | [kisskh.org](https://kisskh.org) | `src/sources/kisskhorg.ts` | WordPress DooPlay + Blogger API | ✅ Funcional |
| `onetouch:` | [onetouchtv.xyz](https://onetouchtv.xyz) | `src/sources/onetouchtv.ts` | API propia (AES-256-CBC) | ✅ Funcional |
| `kissasia:` | [kissasia.cam](https://kissasia.cam) | `src/sources/kissasia.ts` | App propia (Next.js + API) | ✅ Funcional |
| `kclub:` | [kisskh.club](https://kisskh.club) | `src/sources/kisskhclub.ts` | App propia (Next.js + API JSON) | ✅ Funcional |

Todas exponen catálogo (directorio + búsqueda), meta con episodios (pósteres vía TMDB) y streams.

Además hay un catálogo propio, «Doramas (TMDB)» (`tmdb-doramas`), que toma
las novedades de las propias fuentes y las presenta con su ficha de TMDB (ids
`tmdb:{id}`, nombre/póster/sinopsis en español). Solo lista lo que tiene ficha
en TMDB y existe en algún sitio; el mapeo se hace por búsqueda de título con un
presupuesto de 40 búsquedas por página (el resto se completa en visitas
posteriores, cacheado 30 días). Cada episodio se resuelve en las 15 fuentes
buscando la serie por
su nombre en español/original (identidad canónica TMDB/IMDb, ver
`src/lib/identity/seriesMatch.ts`), así que no depende del catálogo de ningún sitio.

Al abrir un episodio, la lista de streams termina con una fila por cada sitio
consultado que no devolvió nada («❌ No devuelve nada»; al tocarla abre la web de
ese sitio). Las fuentes que sí tienen el capítulo aparecen arriba con sus
streams normales.

El board de Stremio muestra **un único catálogo**, «Todos los Doramas»
(`alldoramas-directory`, `src/services/alldoramas.ts`): fusiona en round-robin las 15
fuentes, deduplica por título y sirve 100 ítems por página. Su dropdown ofrece
los géneros maestros (`src/genres.ts`) y una entrada «Solo <fuente>» por sitio,
que consulta esa fuente sin fan-out. Los endpoints por sitio
(`/catalog/series/doramaslat-directory.json`, etc.) siguen resolviendo en
`src/services/ (catalog.ts, meta.ts, streams.ts)` para clientes con el manifest cacheado, pero ya no se declaran
en el manifest.

### Notas de `onetouch` (OneTouch TV)

- **API propia** en `api3.devcorp.me`: respuesta cifrada AES-256-CBC (clave/IV
  reverse-engineered del bundle del site). Si upstream rota la clave, la fuente
  devuelve vacío en silencio — tras una rotación conviene mirar el log
  `[onetouch]` del Worker y `/debug-all`.
- **Streams** HLS/MP4/DASH **directos** desde `aapanel.devcorp.me` (master con
  CORS abierto; no pasa por el proxy Deno). DASH se marca `notWebReady` (soporte
  irregular en clientes web). Si la API bloquea el egress de Cloudflare Workers,
  `fetchDecrypted` reintenta por el proxy Deno `/fetch` (allowlist incluye
  `devcorp.me`).
- **Limitaciones** (oct. 2026): sin endpoint jugable para películas — se filtran
  de los resultados de búsqueda; la temporada se deduce del slug de la ficha
  ("…-season-2-2026"); las miniaturas de episodio son el póster de la serie.


### Espejos de cabeceras para `dflix` (failover de `fetchGql`)

Los siguientes dominios son **la misma plataforma que doramasflix**: comparten el
backend GraphQL `https://user-api.seriesapi.co/graphql` (verificado in-vivo:
misma BD, mismos `_id` y posters TMDB; y `doramasmp4.io` lo declara literal en
su bundle con Apollo). No se exponen como fuentes separadas ni agregan catálogo
propio: el addon usa `doramasflix.in` como origen primario y, ante un fallo de
petición (red, timeout, HTTP ≠ 2xx), reintenta con las cabeceras `Origin/Referer`
de cada espejo, uno a uno:

| Dominio | Papel |
|---|---|
| [doramasflix.in](https://doramasflix.in) | Origen primario |
| [doramasia.com](https://doramasia.com) | Espejo (skin Next.js de la plataforma) |
| [doramasflix.io](https://doramasflix.io) | Espejo (misma marca, web alternativa, con SSR de episodios en `/capitulos/{slug}-SxE`) |
| [doramasmp4.io](https://doramasmp4.io) | Espejo (otra marca de la plataforma) |

En el camino feliz cuesta 1 petición; los espejos solo se consultan de forma
secuencial cuando el intento anterior falla (timeout, HTTP ≠ 2xx). **Límite**:
al ser 1 solo backend, si `seriesapi.co` cae, caen los 4 a la vez — el failover
protege contra dominio confiscado o validación de `Origin` bloqueada, no contra
la caída total del backend.

> Nota de investigación (oct. 2026) — si algún día los backends divergen: la
> plataforma expone además queries GraphQL no usadas por `dflix`
> (`MovieLinks`, `NextPrevEpisode`, `EpisodesPagination`) y sus skins
> personalizan servidores como Streamwish, Dood, Mixdrop, Mp4Upload,
> Streamtape, Filemoon, Mega, Ok, Primeload, Uqload. `doramasia.com` tiene
> además SSR de episodios en `/capitulos/{slug}-SxE` (fallback HTML posible).

### Cómo funciona la extracción (sitios DooPlay)

Los tres sitios WordPress usan el tema **DooPlay**, cuyo patrón es idéntico:

1. Página de episodio (`/episodios/{slug}-SxE/`, `/episodes/{slug}-SxE/`) → parsear `<li class="dooplay_player_option" data-post data-nume data-type>`.
2. POST a `/wp-admin/admin-ajax.php` con `action=doo_player_ajax&post=…&nume=…&type=…` → devuelve `{"embed_url": "…"}`.
3. Resolver el embed según el host de video.

### Hosts de video soportados

| Host / familia | Resolución | Vía |
|---|---|---|
| StreamWish y espejos (`streamwish.to`, `embedwish.com`, `swishsrv.com`) | HLS `.m3u8` | Proxy Deno `/embed` |
| Familia filelions "lulu" (`luluvdo.com`) — hop entre dominios; master en CDN `cdn-tnmr.org` | HLS `.m3u8` | Mismo relay `/embed`; exige `Referer` = la URL del embed exacta + UA Chrome (el `/hls` reintentа con Chrome si el móvil da 403) |
| `savefiles.com`, `streamhls.to` | HLS `.m3u8` | Proxy Deno `/embed` |
| `mp4upload.com` | MP4 directo | `extractMp4upload` (`src/lib/extractors.ts`) — descarta sin fetch los `embed-undef.html` (archivo borrado upstream) |
| `hexload.com` | MP4 directo | `extractHexload` (`src/lib/extractors.ts`) |
| `pixeldrain.com` | MP4 directo | API pública de pixeldrain |
| Cualquier otro | — | Fallback `externalUrl` (abrir en navegador) |

## ✅ Problema conocido, resuelto: `kplay` sin streams en episodios

**Síntoma** (histórico): al abrir un episodio de `kplay:series:…` no aparecía ningún stream reproducible, y en las otras fuentes los embeds de `streamaly`/`streamis`/`flaswish` morían en silencio.

**Causa raíz verificada** (oct. 2026): kdramasplay migró su host de video a **`do7go.com`, que redirige a `playmogo.com`** (espejo de StreamWish) y responde **403 con challenge de Cloudflare** a IPs de datacenter. Ese dominio no estaba en ninguna de las dos allowlists:

1. Regex de StreamWish en el Worker (`kdramasplay.ts` y `doramas.ts`): no incluían `do7go|playmogo` → el embed caía al fallback `externalUrl` (no reproducible en Stremio).
2. Allowlist del proxy Deno (`deno/fetch.ts`): `/streamwish` no aceptaba `do7go|playmogo` — y tampoco `streamaly|streamis|flaswish`, que sí estaban en las regex del Worker → **403 silencioso** (stream muerto sin log en el Worker).

**Fix aplicado** (oct. 2026; sustituido el 2026-12-25 por dominios exactos en `shared/hosts.ts`): la misma regex canónica en los 4 puntos — la 3 fuentes del Worker y el `/streamwish` de Deno — ahora comparten la lista completa:

```
streamwish|embedwish|wishfast|sfastwish|swishsrv|streamaly|streamis|flaswish|do7go|playmogo
```

**Pendiente tras el deploy** (no es código, es validación en producción):

- Redesplegar **ambos** servicios: el Worker (push a `main`) **y** el proyecto de Deno Deploy (la allowlist vive en su edge; un push del Worker no la actualiza).
- Si el edge de Deno también recibe el challenge de Cloudflare de do7go/playmogo, la playlist no se resolverá: ahí haría falta Cloudflare Browser Rendering como último recurso.
- Limpiar la caché KV afectada: `/cache-clear?key=stream:v3:kplay:ep:{slug}` (las entradas viejas guardan el fallback `externalUrl`).

## ⚠️ Problema conocido, sin tratar de momento: tudorama oculta sus imágenes por Referer

**Síntoma** (oct. 2026): en Stremio Web, los capítulos de `tudorama:` aparecen
sin miniaturas y las imágenes de la fuente (`/serie/{slug}` y catálogo) tampoco
cargan. Los metas están bien (in-vivo: `/meta/series/tudorama:…` sirve
`thumbnail` en el 100% de los episodios) — lo que falla es la **descarga** de la
imagen en el navegador.

**Causa raíz verificada**: tudorama.com aplica **hotlink protection por
Referer** a todas sus imágenes (miniaturas de episodio, pósters del catálogo,
póster del meta). La misma URL devuelve:

| Referer | Resultado |
|---|---|
| `https://app.stremio.com/` (Stremio Web) | **403** |
| ninguna | 200 |
| `tudorama.com` (propio sitio) | 200 |

El resto de hosts del addon no bloquean por Referer (doramaslat, doramedplay,
shortpixel, TMDB — todos 200 con Referer de Stremio), así que las miniaturas
funcionan en Stremio Web para los otros prefijos (`dlat:`, `dplay:`, `kplay:`,
`dflix:`, `pandrama:`).

**Decisión (oct. 2026)**: documentado y **no se hace nada de momento**. En
Stremio Desktop el problema suele no darse; la miniatura tiene fallback al
póster solo si el dato del episodio viene vacío, no si falla la descarga
cliente-side.

## Fuentes futuras (investigadas, pendientes de integrar)

| Sitio | Tecnología | Hallazgos | Esfuerzo |
|---|---|---|---|
| **[seriesbl.net](https://seriesbl.net)** | WordPress + DooPlay | Patrón DooPlay estándar: basta añadir una entrada a `DORAMA_SOURCES`. Nicho: series/pelis Boys Love. | Bajo |

Descartados/integrados: `doramasyt.com` (implementada como `dyt:` — ha pasado a la tabla de fuentes de arriba), `doramedplay.com` (misma marca que doramedplay.net, ya integrada como `dplay:`), `doramasmp4.com` (muerto, redirige a la alianza antipiratería; **no confundir con `doramasmp4.io`, espejo vivo de la plataforma doramasflix** — ver arriba) y `doramasia.com` como fuente independiente (es espejo de la plataforma dflix, ver arriba; su contenido ya se sirve bajo `dflix:`).

Orden de integración sugerido: `seriesbl.net` (nicho). (El fix de `kplay` está aplicado — ver arriba.)

## Añadir a Stremio

Una vez desplegado tu Worker (ver `docs/CONFIG.md`), instala el addon con la
URL del manifest de tu instancia:

```
https://<tu-worker>.workers.dev/manifest.json
```

En Stremio → **Addons** → **Community Addons** → pegar la URL → Instalar 🎉

> El nombre del Worker en el dashboard de Cloudflare determina la URL de
> `workers.dev`. Si renombras el Worker, la URL cambia y toda instalación
> existente en Stremio se rompe — actualiza `name` en `wrangler.toml` y este
> README a la vez si algún día lo haces.

## Cómo se despliega

**No hay workflow de despliegue en GitHub Actions** — añadirlo provocaría un doble despliegue.

- **Worker** (`src/index.ts`): desplegado por **Cloudflare Workers Builds** (la
  integración Git del dashboard) en cada push a `main`.
- **Proxy de fetch/HLS** (`deno/fetch.ts`): desplegado por la **integración Git
  de Deno Deploy** (entrypoint fijado por `deno.json`). Los sitios de doramas
  bloquean el egress del Worker de Cloudflare, así que el Worker relay el HTML por
  este proxy (`FETCH_PROXY_URL` en `wrangler.toml`); además, los hosts IP-bound
  (StreamWish, savefiles/streamhls) se resuelven y sirven íntegramente desde la
  IP estable de Deno. Ver `deno/README.md` para las rutas y allowlists.
  Nota: cambiar la allowlist del proxy requiere *redeploy de Deno Deploy*, no
  basta con un push del Worker.

## Despliegue manual (solo emergencias)

```bash
npm install
npx wrangler login
npx wrangler deploy
```

`name` en `wrangler.toml` debe coincidir con el Worker ya desplegado; si no,
esto crea un segundo Worker en otra URL en vez de actualizar el real.

Verificación: `npx tsc --noEmit` (cubre `src/` y `tests/`) y `npm test` (Vitest, suite offline en `tests/`).

## Comprobaciones de salud

- `https://<tu-worker>.workers.dev/_health` — versión + binding KV
- `https://<tu-worker>.workers.dev/debug` — configuración y avisos; con `?check=1` comprueba KV, TMDB y Deno
- `/debug-extract?id=<stream-id>` — fan-out de streams para un episodio concreto (streams crudos)
- `/debug-extractor?url=<embed>` — prueba un extractor individual autodetectado por la URL del embed
  (familias: savefiles/streamhls, streamwish y sus mirrors, drive, mixdrop, dood — do7go/playmogo/dood.*).
  Devuelve `extractor/testUrl/streamUrl/ms` más extras por familia (`proxyUrl`, `denoUrl`+`ipBound`,
  `browserRendering`). Los `externalUrl` (🌐) no reproducen — solo HLS y MP4 cuentan
- `/debug-host?url=<embed>` — trae la página de un embed y vuelca las URLs de medios
- `/debug-render?url=<url>` — prueba de Cloudflare Browser Rendering
- `/debug-all` - chequea las 11 fuentes a la vez. Comportamiento estándar (dinámico): de cada catálogo propio toma las series recientes, las expande a `?n=` episodios vía meta (default 10) y llama al getter de cada fuente con esos IDs reales. Salida plana, una fila por episodio: `source/id/streamsCount/tipos/totalMs` + `sample` con cada stream (`servidor`/`tipo`/`name`/`url`); sin episodios solo muestra contexto del catálogo. `?ids=id1,id2` hace override manual. Streams crudos: sin caché ni filtro de señuelos.
- `/cache-clear?key=<clave KV completa>` — limpia una entrada de caché

### Hosts de reto (`CHALLENGE_HOSTS_RE`, src/lib/hosts.ts)

Páginas de embed con challenge activo de Cloudflare contra TLS no-navegador.
Para estos hosts `fetchHtml` **salta la cascada de proxies públicos** (que con
ellos es pura pérdida: corsproxy 403 al instante, allorigins/codetabs timeout)
e intenta directo con techo corto — más un render vía Browser Rendering si el
secret `CF_API_TOKEN` está activo. Si falla, la opción queda como 🌐 external.

| Host | Origen del embed | Evidencia |
|---|---|---|
| `dsvplay.com` | dyt (`/e/<code>`) | direct → THROW; codetabs/allorigins → timeout 8s; corsproxy → 403 (visto en `/debug-all` dyt) |
| `do7go.com` | familia Dood (kplay/dyt/pandrama) | la página `/e/` desafía TLS no-navegador (probado con egress Deno/.NET/CF Worker); el `pass_md5` sí funciona GET directo server-side |
| `playmogo.com` | familia Dood | mismo reto por infraestructura común con do7go |

La lista es extensible: cualquier host que se descubra con el mismo patrón
se añade al regex (`CHALLENGE_HOSTS_RE`) y automáticamente se beneficia del
fast path. Relacionado: `extractMp4upload` descarta sin llamada de red los
embeds `embed-undef.html` (página de mp4upload para archivo borrado upstream).

## Ejecución local

1. Arranca el proxy local:
   ```
   deno run -A deno\fetch.ts
   ```
2. Apunta el Worker al proxy local — en `wrangler.toml`, cambia temporalmente:
   ```
   FETCH_PROXY_URL = "http://localhost:8000/fetch"
   ```
   (⚠️ para producción, define en su lugar el valor de tu proxy de Deno Deploy
   como variable en el dashboard de Cloudflare, no en este fichero, y así no
   subes la URL al repo).
3. Arranca el Worker en local:
   ```
   npx wrangler dev
   ```
4. Test de addon:
   ```
   https://app.strem.io/shell-v4.4/#/addons/my/all
   ``` 
5. Limpiar cache:
   ```
   http://localhost:8787/cache-clear?all=1
   ```