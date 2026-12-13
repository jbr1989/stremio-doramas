# Configuración y despliegue

Este proyecto **no incluye ningún secreto ni dato de infraestructura personal**.
Toda la configuración privada vive en ficheros locales que `.gitignore`
excluye del repositorio.

## 1. Variables locales de desarrollo

```sh
cp .dev.vars.example .dev.vars   # Windows: copy .dev.vars.example .dev.vars
```

Edita `.dev.vars` y rellena los valores que necesites: `TMDB_KEY`,
`CF_ACCOUNT_ID`, `CF_API_TOKEN`. Ninguno es obligatorio salvo que quieras
esas integraciones (TMDB, Browser Rendering).

Arranque local:

```sh
npm install
wrangler dev      # http://localhost:8787
```

## 2. wrangler.toml

El `wrangler.toml` versionado es una plantilla. Antes de desplegar,
ajusta en **tu copia local**:

| Campo | Qué poner |
|---|---|
| `kv_namespaces.id` | Tu propio namespace KV (binding: `STREAM_CACHE`) |
| `FETCH_PROXY_URL` | URL de tu proxy de fetch (ver sección 3) |
| `CF_ACCOUNT_ID` | Déjalo vacío o pon tu account id |

> Consejo: no hagas commit de esos valores. Puedes sobreescribir el
> account id por entorno con `CLOUDFLARE_ACCOUNT_ID` al usar `wrangler`.

## 3. Proxy de fetch (Deno Deploy)

Opcional: solo es necesario si la fuente `latanime.org` bloquea el egreso
de Cloudflare Workers. Despliega tu propio proxy con el contenido de
[`deno/`](../deno/README.md) en Deno Deploy y apunta `FETCH_PROXY_URL`
a `https://<tu-app>.deno.dev/fetch`.

## 4. Despliegue en Cloudflare Workers

```sh
wrangler login
wrangler deploy
```

Secretos de producción (nunca en el fichero de configuración):

```sh
wrangler secret put CF_API_TOKEN   # y/o
wrangler secret put TMDB_KEY
wrangler secret put GOPLAY_COOKIES # jar de cookies de GoPlay.su (opcional)
```

### `GOPLAY_COOKIES` — jar de cookies de GoPlay.su

La fuente **GoPlay** (goplay.su) protege TODAS sus páginas con cookies
HttpOnly (`d`, `locl`) emitidas por su flujo "Access Token" (Turnstile);
sin ellas cada request responde 404. Y además GoPlay hace
fingerprinting del stack de red: solo un Chrome real (Browser Run con
binding `BROWSER`) pasa — workerd/Deno/curl reciben el muro aunque
lleven la jar. Con `CF_API_TOKEN` (REST /content) o el binding
`BROWSER` configurados NO hace falta donar nada: el addon mintea el jar
con su propio Chrome real. Sin ninguno de los dos, dónala a mano:

1. Abre `https://goplay.su/` en tu navegador y espera a la pantalla inicial.
2. DevTools → Application → Cookies → `https://goplay.su` → copia los
   valores de `d` y `locl` (son HttpOnly).
3. Dona el header tal cual (una única cadena):
   `d=…xz; locl=…x` vía `wrangler secret put GOPLAY_COOKIES`
   (también acepta JSON `{"d":"…","locl":"…"}` o en dev `.dev.vars`).
4. Alternativa sin redeploy: `POST /debug-goplay` con el header en el body
   (queda en KV hasta que se rote y vuelva a responder 404).

Cuando GoPlay rote el token, el catálogo de GoPlay devuelve
`{ metas: [] }` y las fichas/stream vacíos sin derribar el resto del
addon; basta donar una jarra nueva (o que el mint del browser la
renueve automáticamente).

### Binding `BROWSER` (Browser Run) — requerido para GoPlay streams

```toml
[browser]
binding = "BROWSER"
```

Con este binding el addon lanza Chrome real en la infra de Cloudflare
para: (1) mintear el jar de cookies de GoPlay automáticamente y
(2) capturar el stream del player de JW Player (la m3u8 sale de la red
del player). Sin el binding, GoPlay queda en modo catálogo (sin
streams: solo el fallback "abrir en el sitio"). Requiere plan con
Browser Run disponible (ver docs de Cloudflare).

## 5. Despliegue del proxy (opcional)

Ver [`deno/README.md`](../deno/README.md) para publicar el relay de fetch
en Deno Deploy.

## Checklist antes de publicar forks o cambios

- [ ] `.dev.vars` no está trackeado (`git status` no debe mostrarlo)
- [ ] No hay URLs de tus despliegues reales (workers.dev / deno.net) en el código
- [ ] No hay account ids ni ids de namespace reales en el repo
