# Servicio auxiliar de doramas — Deno Deploy

Servicio fuera de Cloudflare con dos funciones:

- **Relayar el HTML** de los sitios de doramas, que suelen bloquear el egress del Worker.
- **Resolver y servir vídeo** de los hosts que atan la URL a la IP que la pide (VOE,
  StreamWish, savefiles/streamhls, ok.ru): la extracción y cada segmento salen de aquí.
  Requiere `RELAY_ENABLED=true`.

`fetch.ts` solo arranca el servidor; el router es `handler.ts` y cada ruta está en `routes/`.

> **Deno Deploy cierra en abril de 2027** ([anuncio](https://deno.com/blog/cloudflare)): las
> aplicaciones siguen funcionando hasta entonces. Habrá que mover este servicio a otro
> alojamiento que no salga por la red de Cloudflare.

## Rutas

| Ruta | Qué hace | Hosts admitidos |
|---|---|---|
| `/fetch?url=` | Devuelve el HTML de una página. Sin `url` da 400 | **Cualquiera**: la allowlist está comentada en `routes/fetch.ts` |
| `/embed?url=` | Elige backend con `embedRouteFor`: VOE, StreamWish, savefiles, ok.ru, Morencius o Mixdrop. `probe=1` solo devuelve el backend | Los que reconoce `embedRouteFor` (`pure.ts`); el resto da 404 |
| `/hls?u=&r=` | Reescribe playlists y transmite segmentos con el referer `r` | `HLS_DOMAINS` (`shared/hosts.ts`), revalidado en cada redirección; el resto da 403 |
| `/mp4?url=&r=` | Transmite un MP4 con `Referer` y `Range` (Dood, ok.ru, kisskh.org, kisskh.club) | `MP4_DOMAINS` (`shared/hosts.ts`), solo en la URL inicial; el resto da 403 |

- `/` devuelve un JSON con el uso. Cualquier otra ruta da 404: no existen `/savefiles`,
  `/streamwish` ni `/voe`.
- **`/fetch` es un proxy abierto**: acepta cualquier URL y sigue redirecciones, aunque el
  relay esté apagado.
- Hay tres redirecciones 302: Mixdrop a mediaflow, ok.ru a `/mp4` y `/mp4` a mediaflow. No
  llevan la cabecera CORS `*` que sí añade el resto de respuestas.
- La API de OneTouch (`devcorp.me`) usa `/fetch` cuando el acceso directo del Worker falla.
- Las peticiones a los proveedores tienen un timeout de 11-15 s, salvo la de `/mp4`: el
  cuerpo se transmite al ritmo del reproductor.
- Los logs llevan etiquetas: `[req]`, `[fetch]`, `[embed]`, `[hls]`, `[mp4]` y una por backend
  (`[voe]`, `[streamwish]`, `[savefiles]`, `[okru]`, `[morencius]`, `[mixdrop]`). Un host
  rechazado aparece ahí.

## Variables de entorno

| Variable | Para qué sirve |
|---|---|
| `RELAY_ENABLED` | `true` (sin distinguir mayúsculas) activa `/embed`, `/hls` y `/mp4`. Sin ella responden **503** `relay disabled` sin llamar al proveedor; `/fetch` sigue activo. Mismo valor que en el Worker |
| `MEDIAFLOW_URL` | mediaflow-proxy-light. Mixdrop la necesita: sin ella da 502, aunque `probe=1` responda 200. Si está definida, `/mp4` redirige a mediaflow, salvo `okcdn.ru` |
| `MEDIAFLOW_API_PASSWORD` | Contraseña de mediaflow. Viaja en la URL de la redirección, visible para el cliente |
| `PORT` | Puerto en local (8000 por defecto) |

## Despliegue

Con la integración de GitHub, desde <https://console.deno.com>. El panel antiguo
(`dash.deno.com`) y `deployctl` se retiraron en julio de 2026.

1. Crear una aplicación y enlazar este repo. `deno.json`, en la raíz, ya fija el entrypoint
   `deno/fetch.ts`. No hay paso de build.
2. Definir `RELAY_ENABLED` y las de mediaflow si se quiere el relay. Solo para `/fetch` no
   hace falta ninguna.
3. Comprobar que `https://<tu-app>.deno.net/fetch?url=https://doramaslat.com/` devuelve el
   HTML del sitio.
4. Poner esa URL, terminada en `/fetch`, en `FETCH_PROXY_URL` del Worker. En este repo está
   en `wrangler.toml`; en un fork hay que cambiarla.

`fetch.ts` no funciona pegado suelto en un playground: importa `handler.ts`, `routes/` y
`../shared/`.

Cada push a `main` vuelve a desplegar el servicio. Es independiente del despliegue del
Worker: un cambio en `shared/` afecta a los dos.

En local: `deno run -A deno/fetch.ts`, desde la raíz del repo.
