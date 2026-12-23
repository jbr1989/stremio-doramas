## ok.ru desactivado en Deno

- **Decisión:** `/embed` responde 410 para `ok.ru/videoembed/<id>` (`OKRU_ENABLED = false` en `deno/routes/embed.ts`). El handler `deno/routes/okru.ts` se conserva para reactivarlo.
- **Motivo:** el MP4 de ok.ru va firmado con la IP de quien lo pide, así que tiene que relayarse desde Deno. Cada reproducción consume cuota de salida de Deno Deploy (un episodio ronda los 500 MB).
- **Por qué no mediaflow:** el extractor `Okru` de mediaflow-proxy-light falla con `metadata not found` en dos vídeos distintos (probado el 23/12/2026). Su URL local (`192.168.6.6`) tampoco es alcanzable desde Deno Deploy.
- **Para reactivar:** asumir el coste de salida, o tener mediaflow público con un extractor de ok.ru que funcione. Entonces poner `OKRU_ENABLED = true`.

## primeload.co no se resuelve

- **Qué es:** `primeload.co/embed/<código>` (el código coincide con `data-token`). El reproductor usa `/api/v1/player/<código>`, que devuelve `master_manifest` y `sources` en `ny1.primecdn.co`.
- **Por qué falla:** esas URLs responden 403 `Token validation failed`, con y sin `Referer`. El token se obtiene en la sesión (`/stream/session` → `/stream/attest` → `/stream/ticket`), y el paso de atestación exige una huella del navegador (canvas, WebGL, audio, medidas del DOM).
- **Por qué no se arregla aquí:** ni el Worker ni Deno tienen un navegador real. Fabricar la huella sería saltarse la protección anti-bot del sitio, y no se hace.
- **Estado actual:** se trata como enlace externo. Como `/embed/<código>` tiene forma de embed, la sonda de byse puede responder 200 y aparecer una fila de stream que falla. La familia byse se eliminó (ver «Familia byse: hosts que no se tratan»).

## Familia byse: hosts que no se tratan

- **Estado (23/12/2026):** el método byse se eliminó (`deno/byse.ts`, ruta `/byse`, sonda y `BYSE_HOSTS`). Los embeds de estos hosts salen como enlace externo. Código anterior en el commit `9951ecb`.
- **Qué hacía el método:** `embed/details` → `access/challenge` → attest ECDSA P-256 → PoW → `captcha/verify` → `embed/playback` (AES-GCM) → master HLS.
- **Por qué falla:** `embed/details` responde 200 con `embed_frame_url` en `ahetxy.org`, pero `POST /api/videos/access/challenge` en ese frame devuelve **403 de nginx (HTML)**, con y sin cookies y con cabeceras de navegador. Probado con `fetch` desde el equipo de desarrollo; no se probó desde Deno Deploy.
- **Hosts afectados (todos con el mismo frame):**
  - `bysevepoin.com` (fuente yandi, 12 filas en la muestra)
  - `bysesukior.com` (fuente tudorama, 15 filas)
  - `bysekoze.com` (fuente dyt, 8 filas)
  - `bysefujedu.com` (fuente dflix, 1 fila)
- **Por qué no se evade:** el bloqueo parece dirigido al cliente HTTP. Imitar la huella de un navegador para pasarlo sería saltarse la protección del sitio, y no se hace.
- **Para reabrirlo:** que el challenge responda JSON desde Deno Deploy. Entonces reintroducir el método con un host verificado en vivo.

## vk.com/video_ext.php sin backend

- **Decisión:** no implementar extractor para `vk.com/video_ext.php`. Se sirve como enlace externo (`externalUrl`).
- **Motivo:** el HTML del embed no trae URLs de vídeo. El reproductor las pide a `api.vk.com/method/video.getEmbed` (`client_id=6287487`, `vk_platform=vkvideo`) con un token anónimo de `login.vk.com`. Los segmentos salen de `vkvd*.okcdn.ru` con URLs firmadas (`expires`, `sig`, `srcIp`) que caducan en horas y van ligadas a IP. Dependería de una API no documentada cuyas firmas pueden cambiar sin aviso (investigado con navegador el 24/12/2026).
- **Por qué no se fuerza:** el token es anónimo, pero replicar la llamada privada sería ingeniería inversa de una API que no es pública. Si el vídeo exigiera sesión, tampoco se usaría una sesión ajena.
- **Para reabrirlo:** confirmar que `video.getEmbed` responde desde Deno con un vídeo público, y aceptar que puede romperse en cualquier momento.
- **Pendiente relacionado:** que `src/sources/pandrama.ts` (~475-482) pase por `embedProbe` para no generar el 404 de `/embed` en el log.
