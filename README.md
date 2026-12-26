# stremio-doramas — Addon de Doramas para Stremio

Addon de Stremio para ver **doramas en español** (sub español/latino), corriendo como Cloudflare Worker. Agrega catálogos, metadatos y streams de varios sitios de doramas.

> Basado en el addon original de anime
> [Vegettoson83-latanime-stremio-addon](https://github.com/Vegettoson83/Vegettoson83-latanime-stremio-addon),
> cuya arquitectura (Cloudflare Worker + proxy Deno) se adapta aquí a fuentes de doramas.

## Fuentes

El registro es `src/registry.ts`: 15 fuentes, 13 activas. Las desactivadas siguen
en el código, pero no entran en los catálogos, en `/stream` ni en `/debug-all`.

| Prefijo del ID | Sitio | Archivo | Tecnología | Estado |
|---|---|---|---|---|
| `dlat:` | [doramaslat.com](https://doramaslat.com) | `src/sources/dooplay/doramas.ts` | WordPress + tema DooPlay | ✅ Activa |
| `dplay:` | [doramedplay.net](https://doramedplay.net) | `src/sources/dooplay/doramas.ts` | WordPress + tema DooPlay | ✅ Activa |
| `kplay:` | [kdramasplay.com](https://kdramasplay.com) | `src/sources/kdramasplay.ts` | WordPress + tema DooPlay | ⛔ Desactivada (DNS del sitio con la delegación rota) |
| `yandi:` | [yandispoiler.net](https://yandispoiler.net) | `src/sources/yandispoiler.ts` | WordPress + DooPlay (base `kplay`) | ✅ Activa |
| `dflix:` | [doramasflix.in](https://doramasflix.in) | `src/sources/doramasflix.ts` | App propia (GraphQL) | ✅ Activa |
| `tudorama:` | [tudorama.com](https://tudorama.com) | `src/sources/dooplay/tudorama.ts` | WordPress + tema propio («corvus») | ⚠️ Activa; imágenes en blanco en Stremio Web (ver problema conocido) |
| `pandrama:` | [pandrama.vip](https://pandrama.vip) | `src/sources/pandrama.ts` | App propia (Laravel + React) | ✅ Activa |
| `dyt:` | [doramasyt.com](https://www.doramasyt.com) | `src/sources/doramasyt.ts` | App propia (carga dinámica) | ✅ Activa |
| `dsub:` | [doramasub.com](https://www.doramasub.com) | `src/sources/doramasub.ts` | Blogger + API Feeds | ✅ Activa |
| `kisskh:` | [kisskh.co](https://kisskh.co) | `src/sources/kiss/kisskh.ts` | API firmada | ✅ Activa |
| `onetouch:` | [onetouchtv.xyz](https://onetouchtv.xyz) | `src/sources/onetouchtv.ts` | API propia (AES-256-CBC) | ✅ Activa |
| `kissasia:` | [kissasia.cam](https://kissasia.cam) | `src/sources/kiss/kissasia.ts` | App propia (Next.js + API) | ⛔ Desactivada (Turnstile, exige Browser Rendering) |
| `korg:` | [kisskh.org](https://kisskh.org) | `src/sources/kiss/kisskhorg.ts` | WordPress DooPlay + Blogger API | ✅ Activa |
| `kclub:` | [kisskh.club](https://kisskh.club) | `src/sources/kiss/kisskhclub.ts` | App propia (Next.js + API JSON) | ✅ Activa |
| `dexpress:` | [doramaexpress.com](https://doramaexpress.com) | `src/sources/doramaexpress.ts` | WordPress, servidores en botones | ✅ Activa |

Las activas exponen catálogo (directorio + búsqueda), meta con episodios y streams.

### Catálogos

El board de Stremio muestra **dos catálogos**:

- **«Todos los Doramas»** (`alldoramas-directory`, `src/services/alldoramas.ts`):
  fusiona en round-robin las fuentes activas, deduplica por título y sirve 100 ítems
  por página. Su desplegable ofrece los géneros maestros (`src/genres.ts`) y una
  entrada «Solo <fuente>» por sitio, que consulta esa fuente sin fan-out.
- **«Doramas (TMDB)»** (`tmdb-doramas`, `src/lib/tmdb/catalog.ts`): toma las novedades
  de las propias fuentes y las presenta con su ficha de TMDB (ids `tmdb:{id}`, nombre,
  póster y sinopsis en español). Solo lista lo que tiene ficha en TMDB. El mapeo se
  hace por búsqueda de título, con un máximo de 40 búsquedas por petición: el resto de
  la página se completa en visitas posteriores y las fichas se cachean 30 días.
  Necesita `TMDB_KEY`; sin ella sale vacío.

Los endpoints por sitio (`/catalog/series/doramaslat-directory.json`, etc.) ya no se
declaran en el manifest, pero `src/services/catalog.ts` los sigue resolviendo para
clientes con el manifest cacheado. Los de las fuentes desactivadas devuelven
`{"metas": []}`.

### Streams

Cada episodio se busca en todas las fuentes activas por la identidad de la serie (sus
nombres según TMDB/IMDb, ver `src/lib/identity/seriesMatch.ts`), así que no depende del
catálogo de ningún sitio.

La lista termina con una fila por cada sitio consultado que no aportó enlaces:
«❌ No devuelve nada», o «⚠️ Error o timeout» si la fuente falló. Al tocarla se abre la
web de ese sitio.

### Notas de `onetouch` (OneTouch TV)

- **API propia** en `api3.devcorp.me`: respuesta cifrada AES-256-CBC (clave/IV
  reverse-engineered del bundle del site). Si upstream rota la clave, la fuente
  devuelve vacío en silencio — tras una rotación conviene mirar el log
  `[onetouch]` del Worker y `/debug-all`.
- **Streams** HLS/MP4/DASH **directos** desde `aapanel.devcorp.me` (master con
  CORS abierto; no pasa por el proxy Deno). DASH se marca `notWebReady` (soporte
  irregular en clientes web). `fetchDecrypted` reintenta por el proxy Deno `/fetch`
  solo si la petición directa falla sin respuesta HTTP válida (red, timeout) o no se
  puede descifrar. Un estado de error, como un 403 por bloqueo, **no** se reintenta.
- **Limitaciones** (oct. 2026): sin endpoint jugable para películas — se filtran
  de los resultados de búsqueda; la temporada se deduce del slug de la ficha
  ("…-season-2-2026"); las miniaturas de episodio son el póster de la serie.


### Espejos de cabeceras para `dflix` (failover de `gqlFetch`)

Los siguientes dominios son **la misma plataforma que doramasflix**: comparten el
backend GraphQL `https://user-api.seriesapi.co/graphql` (verificado in-vivo:
misma BD, mismos `_id` y posters TMDB; y `doramasmp4.io` lo declara literal en
su bundle con Apollo). No se exponen como fuentes separadas ni agregan catálogo
propio: el addon usa `doramasflix.in` como origen primario y, ante un fallo de
petición (red, timeout, HTTP ≠ 2xx o `errors[]` de GraphQL), reintenta con las
cabeceras `Origin/Referer` de cada espejo, uno a uno (`src/lib/gql.ts`):

| Dominio | Papel |
|---|---|
| [doramasflix.in](https://doramasflix.in) | Origen primario |
| [doramasia.com](https://doramasia.com) | Espejo (skin Next.js de la plataforma) |
| [doramasflix.io](https://doramasflix.io) | Espejo (misma marca, web alternativa, con SSR de episodios en `/capitulos/{slug}-SxE`) |
| [doramasmp4.io](https://doramasmp4.io) | Espejo (otra marca de la plataforma) |

En el camino feliz cuesta 1 petición; los espejos solo se consultan de forma
secuencial cuando el intento anterior falla, con un presupuesto total de 20 s:
si queda menos de 1 s, los pendientes se saltan. **Límite**:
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

`dlat`, `dplay`, `kplay` y `yandi` usan el tema **DooPlay**, cuyo patrón es idéntico:

1. Página de episodio (`/episodios/{slug}-SxE/`, `/episodes/{slug}-SxE/`) → parsear `<li class="dooplay_player_option" data-post data-nume data-type>`.
2. POST a `/wp-admin/admin-ajax.php` con `action=doo_player_ajax&post=…&nume=…&type=…` → devuelve `{"embed_url": "…"}`.
3. Resolver el embed según el host de video.

### Hosts de vídeo soportados

| Host / familia | Resultado | Dónde se resuelve | ¿Necesita relay? |
|---|---|---|---|
| `mp4upload.com` | MP4 | Worker, `extractMp4upload` (descarta sin fetch los `embed-undef.html`, archivo borrado upstream) | No |
| `hexload.com` | MP4 | Worker, `extractHexload` | No |
| `pixeldrain.com` | MP4 | Worker, API pública | No |
| `drive.google.com` | MP4 + enlace externo | Worker (`src/lib/drive.ts`) | No |
| Familia Dood (`dood.la`, `dood.wf`, `doodstream.com`, `ds2play.com`, `dsvplay.com`, `do7go.com`, `playmogo.com`) | MP4 progresivo | Worker (`extractDood`); se sirve por mediaflow o por `/mp4` de Deno | Sí |
| `voe.sx` | HLS | Deno `/embed` | Sí |
| StreamWish (`streamwish.to`, `embedwish.com`, `swishsrv.com`) y `luluvdo.com` | HLS | Deno `/embed` | Sí |
| `savefiles.com`, `streamhls.to` | HLS | Deno `/embed` | Sí |
| `morencius.com` | HLS | Deno `/embed` | Sí |
| `ok.ru` | MP4 | Deno `/embed` | Sí |
| `mixdrop.top`, `mixdrop.co`, `m1xdrop.bz` | MP4 | Deno `/embed` → mediaflow (`MEDIAFLOW_URL` en Deno) | Sí |
| Cualquier otro, y los descartados | — | Enlace externo (`externalUrl`): se abre en el navegador | — |

**El relay está apagado por defecto.** «Necesita relay» significa que el host solo se
reproduce dentro de Stremio con `RELAY_ENABLED=true` en el Worker **y** en Deno; sin
él sale como enlace externo y Deno responde 503 en `/embed`, `/hls` y `/mp4`. La
variable y su coste en tráfico están en `docs/CONFIG.md`.

El detalle por host (flujo, estado y descartados) está en `docs/SERVIDORES.md`.

## Historial: `kplay` sin streams en episodios (oct. 2026)

La fuente `kplay` está hoy desactivada por el DNS del sitio, así que esto queda como
referencia para cuando vuelva.

**Síntoma**: al abrir un episodio de `kplay:series:…` no aparecía ningún stream
reproducible.

**Causa**: kdramasplay migró su host de vídeo a **`do7go.com`, que redirige a
`playmogo.com`** y responde **403 con challenge de Cloudflare** a IPs de datacenter.
Ninguna de las listas de hosts de entonces lo incluía.

**Estado actual**: en su día se trató como un espejo de StreamWish, y no lo es. Es de la
**familia Dood** (MP4 progresivo, sin playlist): lo extrae el Worker con `extractDood` y
lo sirve por relay. Las expresiones regulares que se ampliaron entonces ya no existen;
las sustituyen listas de dominios exactos en `shared/hosts.ts` y
`shared/stream-hosts.ts`. El challenge puede seguir impidiendo la extracción sin Browser
Rendering (ver «Hosts de reto»).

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
| **[seriesbl.net](https://seriesbl.net)** | WordPress + DooPlay | Patrón DooPlay estándar: entrada en `DORAMA_SOURCES` y su instancia (`src/sources/dooplay/doramas.ts`), alta en `src/registry.ts` y prefijo en `idPrefixes` (`src/manifest.ts`). Nicho: series/pelis Boys Love. | Bajo |

Descartados/integrados: `doramasyt.com` (implementada como `dyt:` — ha pasado a la tabla de fuentes de arriba), `doramedplay.com` (misma marca que doramedplay.net, ya integrada como `dplay:`), `doramasmp4.com` (muerto, redirige a la alianza antipiratería; **no confundir con `doramasmp4.io`, espejo vivo de la plataforma doramasflix** — ver arriba) y `doramasia.com` como fuente independiente (es espejo de la plataforma dflix, ver arriba; su contenido ya se sirve bajo `dflix:`).

Orden de integración sugerido: `seriesbl.net` (nicho).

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
  bloquean el egress del Worker de Cloudflare, así que el Worker pide el HTML por
  este proxy (`FETCH_PROXY_URL` en `wrangler.toml`). Con `RELAY_ENABLED=true`, además,
  los hosts IP-bound (StreamWish, VOE, ok.ru, savefiles/streamhls) se resuelven y se
  sirven íntegramente desde la IP de Deno.

⚠️ **`/fetch` es un proxy abierto**: acepta cualquier URL válida. Las listas de hosts
permitidos solo protegen `/embed`, `/hls` y `/mp4`. Rutas y límites en
`deno/README.md`. Un cambio en esas listas requiere que se despliegue Deno: no basta
con el despliegue del Worker.

Variables, secretos y pasos del primer despliegue: `docs/CONFIG.md`.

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
  (familias: savefiles/streamhls, streamwish y sus mirrors, drive, mixdrop, dood).
  Devuelve `extractor/testUrl/streamUrl/ms` más extras por familia (`proxyUrl`, `denoUrl`+`ipBound`,
  `mediaflowUrl`, `browserRendering`). ⚠️ `mediaflowUrl` incluye la contraseña de mediaflow si está configurada
- `/debug-host?url=<embed>` — trae la página de un embed y vuelca las URLs de medios
- `/debug-render?url=<url>` — prueba de Cloudflare Browser Rendering
- `/debug-all` — chequea todas las fuentes activas a la vez. Comportamiento estándar (dinámico): de cada catálogo propio toma las series recientes, las expande a `?n=` episodios vía meta (10 por defecto, máximo 25) y llama al getter de cada fuente con esos IDs reales. Salida plana, una fila por episodio: `source/id/streamsCount/tipos/totalMs` + `sample` con cada stream (`servidor`/`tipo`/`name`/`url`); sin episodios solo muestra contexto del catálogo. `?ids=id1,id2` hace override manual. Streams crudos: sin caché ni filtro de señuelos.
- `/cache-clear?key=<clave KV completa>` — limpia una entrada de caché (p. ej. `stream:v5:{id}`)
- `/cache-clear?all=1` — limpia la caché por lotes de 500 claves; si responde `done: false`, repite con `&cursor=<cursor>`

Ninguna de estas rutas pide autenticación: son públicas salvo que las protejas con Cloudflare Access.

### Hosts de reto (`isChallengeHost`, `shared/stream-hosts.ts`)

Páginas de embed con challenge activo de Cloudflare contra TLS no-navegador.
Para estos hosts `fetchHtml` **salta la cascada de proxies públicos** (que con
ellos es pura pérdida: corsproxy 403 al instante, allorigins/codetabs timeout).
Primero usa Browser Rendering, si están definidos `CF_ACCOUNT_ID` y `CF_API_TOKEN`, y
después un intento directo de 4 s. Si ambos fallan, la opción queda como 🌐 externa.

| Host | Origen del embed | Evidencia |
|---|---|---|
| `dsvplay.com` | dyt (`/e/<code>`) | direct → THROW; codetabs/allorigins → timeout 8s; corsproxy → 403 (visto en `/debug-all` dyt) |
| `do7go.com` | familia Dood (kplay/dyt/pandrama) | la página `/e/` desafía TLS no-navegador (probado con egress Deno/.NET/CF Worker); el `pass_md5` sí funciona GET directo server-side |
| `playmogo.com` | familia Dood | mismo reto por infraestructura común con do7go |

La lista es extensible: un host que se descubra con el mismo patrón se añade a
`CHALLENGE_DOMAINS` (dominios exactos, no patrones). Relacionado: `extractMp4upload`
descarta sin llamada de red los embeds `embed-undef.html` (página de mp4upload para
archivo borrado upstream).

## Ejecución local

1. Arranca el proxy local:
   ```
   deno run -A deno\fetch.ts
   ```
2. Copia `.dev.vars.example` a `.dev.vars` y apunta ahí el Worker al proxy local. Tiene
   prioridad sobre `wrangler.toml` y no se sube al repo:
   ```
   FETCH_PROXY_URL="http://localhost:8000/fetch"
   ```
   Para probar el relay hace falta además `RELAY_ENABLED="true"` en `.dev.vars` y en el
   entorno del proceso de Deno (ver `docs/CONFIG.md`).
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
   Borra 500 claves por llamada; con `done: false`, repite añadiendo `&cursor=`.

6. Ejecuta el emulador de Android
   ```
   & "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -avd Pixel_7_API_34
   ```

7. Activar HTTPS
   ```
   cloudflared tunnel --url http://127.0.0.1:8787
   ```