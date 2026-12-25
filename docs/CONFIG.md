# Configuración y despliegue

**Qué es privado y qué no**

- Los secretos van en `.dev.vars` (excluido por `.gitignore`) o como secretos de Cloudflare
  y Deno. Nunca en el repositorio.
- `wrangler.toml` **no es una plantilla**: lleva la URL real del proxy de Deno y el id real
  del namespace KV de este despliegue. No son secretos, pero en un fork hay que cambiarlos.

## 1. Variables

Todas son opcionales. El addon arranca sin ninguna, con menos funciones.

| Variable | Worker | Deno | Para qué sirve | Si falta |
|---|---|---|---|---|
| `TMDB_KEY` | sí | — | Clave v3 de TMDB (32 hexadecimales) | «Doramas (TMDB)» sale vacío, las fichas `tmdb:` no cargan, los ids `tt` usan Cinemeta y las fichas de las fuentes, solo los datos de su web |
| `FETCH_PROXY_URL` | sí | — | URL del servicio Deno, terminada en `/fetch`. De ella sale también la base de `/embed`, `/hls` y `/mp4` | El HTML de las fuentes solo se pide directo, y no hay relay de Deno aunque `RELAY_ENABLED` esté activo |
| `RELAY_ENABLED` | sí | sí | `true` activa los relays de media. Debe valer lo mismo en ambos | Relay apagado: esos streams salen como `externalUrl` y Deno responde 503 |
| `MEDIAFLOW_URL` | sí | sí | mediaflow-proxy-light propio. En el Worker, para los MP4 de Dood; en Deno, para Mixdrop y `/mp4` | Dood va por `/mp4` de Deno; Mixdrop no se reproduce |
| `MEDIAFLOW_API_PASSWORD` | sí | sí | Contraseña de mediaflow, si la tiene | Se llama a mediaflow sin contraseña |
| `CF_ACCOUNT_ID` | sí | — | Cuenta de Cloudflare, para Browser Rendering | Browser Rendering desactivado |
| `CF_API_TOKEN` | sí | — | Token con permiso «Browser Rendering: Edit» | Browser Rendering desactivado |

- mediaflow también necesita `RELAY_ENABLED=true`. Su contraseña **viaja en la URL que
  recibe el cliente**.
- `CLOUDFLARE_ACCOUNT_ID` es una variable de `wrangler`, no del addon: no sustituye a
  `CF_ACCOUNT_ID`.
- Deno lee además `PORT` (8000 por defecto).
- `STREAM_CACHE` no es una variable, sino el binding KV de `wrangler.toml`.

## 2. Desarrollo local

```sh
cp .dev.vars.example .dev.vars   # Windows: copy .dev.vars.example .dev.vars
npm install
npm run dev                      # http://localhost:8787
```

- `.dev.vars` tiene prioridad sobre `[vars]` de `wrangler.toml`, también con valores vacíos:
  con la plantilla sin rellenar, `FETCH_PROXY_URL` queda vacía. Borra la línea para usar la
  URL de `wrangler.toml`.
- KV se emula en local; no hay que configurarlo.
- Para usar el servicio Deno en local: `deno run -A deno/fetch.ts` y
  `FETCH_PROXY_URL=http://localhost:8000/fetch`.

## 3. wrangler.toml

| Campo | Valor versionado | En un fork |
|---|---|---|
| `kv_namespaces.id` | Id real | Crear uno con `wrangler kv namespace create STREAM_CACHE` |
| `FETCH_PROXY_URL` | URL real | La de tu servicio Deno (sección 5) |
| `TMDB_KEY` | Vacío | Ver el aviso de la sección 4 |
| `CF_ACCOUNT_ID` | Vacío | Tu id de cuenta, si usas Browser Rendering |

`RELAY_ENABLED`, `MEDIAFLOW_URL`, `MEDIAFLOW_API_PASSWORD` y `CF_API_TOKEN` no están
definidas en el archivo.

## 4. Despliegue del Worker

Lo hace **Cloudflare Workers Builds** en cada push a `main`. No añadir otro deployer. Un
despliegue manual (`npm run deploy`) usa el mismo `wrangler.toml`.

**Cuidado con las variables puestas en el dashboard.** Según la documentación de Cloudflare:

- `wrangler deploy` sobrescribe las variables de texto del dashboard con lo que diga
  `wrangler.toml`. Para conservarlas hace falta `keep_vars = true` o `--keep-vars`, y este
  repo no define `keep_vars`.
- Los secretos se conservan, salvo que `wrangler.toml` defina una variable **con el mismo
  nombre**: en ese caso la variable sustituye al secreto y lo borra.

Por eso:

- Las que no están en `wrangler.toml` conviene ponerlas como secretos, aunque no lo sean:

  ```sh
  wrangler secret put CF_API_TOKEN
  wrangler secret put RELAY_ENABLED
  wrangler secret put MEDIAFLOW_URL
  wrangler secret put MEDIAFLOW_API_PASSWORD
  ```

- `TMDB_KEY` y `CF_ACCOUNT_ID` **sí** están en `wrangler.toml`, vacías. Un despliegue normal
  las deja vacías aunque exista un secreto con ese nombre. Hay que pasarlas en el comando de
  despliegue (`wrangler deploy --var TMDB_KEY:<clave>`) o quitar la línea de `wrangler.toml`
  y crear el secreto.

Fuentes: [origen de la configuración](https://developers.cloudflare.com/workers/wrangler/configuration/#source-of-truth)
y [secretos](https://developers.cloudflare.com/workers/configuration/secrets/).

Tras desplegar, `/debug` muestra qué variables están definidas, sin sus valores.
`/debug?check=1` prueba además TMDB, KV y Deno, y avisa si `RELAY_ENABLED` no coincide.

## 5. Servicio Deno

El Worker funciona sin él, pero los sitios de doramas suelen bloquear el egress de
Cloudflare: es la vía fiable para descargar su HTML, además de la base de los relays.
Despliegue y rutas en [`deno/README.md`](../deno/README.md).

> **Deno Deploy cierra en abril de 2027** ([anuncio](https://deno.com/blog/cloudflare)).
> Antes habrá que mover este servicio a otro alojamiento.

## Antes de publicar un fork o un cambio

- [ ] `git status` no muestra `.dev.vars`.
- [ ] No hay claves, tokens ni contraseñas en ningún archivo versionado.
- [ ] En un fork: `wrangler.toml` tiene tu id de KV y tu `FETCH_PROXY_URL`, no los de este
  despliegue.
