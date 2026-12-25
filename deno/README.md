# Proxy de fetch/HLS de doramas — Deno Deploy

`fetch.ts` es el servicio auxiliar (no Cloudflare) del addon: además de relayar
el fetch de HTML, **resuelve y sirve HLS** de los hosts limitados por IP.
Los sitios de doramas bloquean el egress del Worker de Cloudflare, y los hosts
IP-bound (StreamWish, savefiles/streamhls) acuñan URLs firmadas atadas a la IP
del que resuelve — por eso la extracción y cada segmento se sirven desde esta
única IP estable de Deno Deploy (edge siempre cálido, sin cold starts).

## Rutas (todas con CORS `*`)

| Ruta | Qué hace | Allowlist |
|---|---|---|
| `/fetch?url=` | Relay de HTML de una página de dorama. Sin `url` da 400 | **Ninguna activa**: está comentada en `routes/fetch.ts`, hoy acepta cualquier URL |
| `/embed?url=` | Elige backend con `embedRouteFor` (VOE, StreamWish, savefiles, mixdrop, morencius) y sirve el resultado; `probe=1` solo devuelve el backend | Los hosts que reconoce `embedRouteFor`; el resto da 404 |
| `/mp4?url=&r=` | Relay de MP4 de la familia Dood con `Range` | `doodMp4HostAllowed` (`shared/hosts.ts`) |
| `/hls?u=&r=` | Sirve variantes y segmentos HLS con el referer correcto | CDNs: `savefiles.com`, `streamhls.to`, `premilkyway.com` |

`/` responde un JSON con los formatos de uso y cualquier otra ruta da 404
(router en `handler.ts`). Los logs van
a consola con tags `[req]`, `[fetch]`, `[savefiles]`, `[streamwish]`,
`[hls]`
(visibles en el dashboard de Deno Deploy). Timeouts de 11–15s por fetch.

> `devcorp.me` (API de OneTouch TV) está en el allowlist de `/fetch` porque el
> Worker intenta la API directa y, si el egress de Cloudflare está bloqueado,
> reintenta por aquí el cuerpo cifrado (intacto, en texto plano). `devcorp.me`
> también está en el allowlist de `/hls` por el mismo motivo.

## Deploy (integración GitHub — recomendado)

1. Ir a <https://dash.deno.com> → **New Project** → enlazar este repo de GitHub.
2. Fijar el **entry point** a `deno/fetch.ts`. Sin build step, sin variables de
   entorno.
3. Desplegar. Obtendrás una URL del tipo `https://<proyecto>.deno.net`.
4. Comprobación: abrir
   `https://<proyecto>.deno.net/fetch?url=https://doramaslat.com/` — debe
   devolver el HTML del sitio.
5. Apuntar el Worker: define `FETCH_PROXY_URL` como variable del Worker
   (dashboard de Cloudflare o `wrangler deploy --var
   FETCH_PROXY_URL:https://<proyecto>.deno.net/fetch`). No la escribas en el
   `wrangler.toml` versionado para no publicar tu instancia.

Alternativa: pegar `fetch.ts` en un **playground de Deno Deploy** (setup sin
repo), o usar `deployctl deploy --entrypoint deno/fetch.ts`.

## Relay de media (`RELAY_ENABLED`)

Las rutas de relay de media (`/embed`, `/mp4`, `/hls`) solo responden si la
variable `RELAY_ENABLED` vale `true` (sin distinguir mayúsculas). Por defecto está
desactivada y esas rutas devuelven **503** `relay disabled` sin llamar al
proveedor. `/fetch` (HTML) no es relay de media y sigue activo. Definir la variable
en Deno Deploy (Settings > Environment Variables) con el mismo valor que en el
Worker. Documentado en `CLAUDE.md` (sección de relays).

## Notas

- El free tier de Deno Deploy es generoso (muy por encima del tráfico de un addon
  personal) y no duerme, así que la latencia se mantiene plana (~1s por fetch).
- `deno.json` en la raíz del repo fija el entrypoint (`deploy.runtime.entrypoint`)
  para que Deno Deploy ejecute este archivo, no el Worker de `src/`.
- Cambiar la allowlist aquí requiere redeploy del proyecto en Deno Deploy, no
  basta con push del Worker.
