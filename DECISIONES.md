## ok.ru depende de RELAY_ENABLED

- **Decisión (25/12/2026):** se elimina `OKRU_ENABLED`. `ok.ru/videoembed/<id>` se relaya por Deno con `RELAY_ENABLED=true` y sale solo como enlace externo sin él, igual que el resto de servidores con relay.
- **Coste aceptado:** el MP4 va firmado con la IP de quien lo pide, así que cada reproducción consume cuota de salida de Deno Deploy (tres vídeos medidos el 25/12/2026: 341, 847 y 1.520 MB completos).
- **Por qué no mediaflow:** su extractor `Okru` falla con `metadata not found` en dos vídeos distintos (probado el 23/12/2026). Además sale por otra IP, así que `/mp4` sirve siempre `okcdn.ru` desde Deno, aunque haya `MEDIAFLOW_URL`.
- **Sin cubrir:** `ok.ru/video/<id>` (DoramaSub) sigue como enlace externo.
- **Despliegue:** Deno antes que el Worker. Si el Worker sondea el Deno antiguo recibe un 410 y guarda la negativa 1 h (`embedprobe:v1:ok.ru`).
- **Para volver a apagar solo ok.ru:** marcar `okru` y `okru-cdn` como `desactivado` en `shared/stream-hosts.ts`.

## primeload.co no se resuelve

- **Qué es:** `primeload.co/embed/<código>` (el código coincide con `data-token`). El reproductor usa `/api/v1/player/<código>`, que devuelve `master_manifest` y `sources` en `ny1.primecdn.co`.
- **Por qué falla:** esas URLs responden 403 `Token validation failed`, con y sin `Referer`. El token se obtiene en la sesión (`/stream/session` → `/stream/attest` → `/stream/ticket`), y el paso de atestación exige una huella del navegador (canvas, WebGL, audio, medidas del DOM).
- **Por qué no se arregla aquí:** ni el Worker ni Deno tienen un navegador real. Fabricar la huella sería saltarse la protección anti-bot del sitio, y no se hace.
- **Estado actual:** se trata como enlace externo. `primeload.co` figura como `descartado` en `shared/stream-hosts.ts`, así que `resolveEmbed` devuelve solo el enlace externo, sin sondear Deno.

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
- **Pendiente relacionado:** resuelto. `src/sources/pandrama.ts` solo devuelve enlaces y la sonda (`embedProbe`) se hace en el paso común, `resolveEmbed`.

## lulustream.com descartado de momento

- **Decisión:** `lulustream.com` queda fuera del addon. Se quita de todas las allowlists y regex (`deno/pure.ts`, `deno/routes/streamwish.ts`, `src/debug/extractor.ts`, `CLAUDE.md`, `docs/ENDPOINTS.md`, `README.md`). `luluvdo.com` sigue activo. `lulu.st` también lo estaba entonces, pero se retiró el 25/12/2026 (ver `docs/DECISIONES.md`, «Allowlists con dominios exactos»).
- **Motivo:** `lulustream.com/e/<código>` responde 301 a `lplaygo.com`, así que el dominio ha cambiado. El relay `/hls` para la familia lulu exige el Referer exacto del embed, y con el cambio de dominio no está verificado.
- **Mediaflow:** el extractor `FileLions` de mediaflow devuelve un master m3u8 para `lulustream.com/e/d1hwi9oipe2o` (200), pero `Lulustream` responde 502 `source URL not found`. El master no se pudo reproducir desde fuera de la LAN (403 también con Referer), así que no se considera validado y no se añade a mediaflow.
- **Para reabrirlo:** confirmar el dominio actual del embed, probar el relay `/hls` con el Referer correcto desde Deno y, si hace falta, pasar por mediaflow `FileLions` desde la LAN.

## streamtape.com solo enlace externo

- **Decisión (25/12/2026):** se elimina el extractor de Streamtape. Sus embeds salen como enlace externo (`externalUrl`).
- **Motivo:** la URL final de `tapecontent.net` solo sirve en la red que la pidió. Obtenida desde la red de casa responde 206 allí; abierta desde otra red devuelve 403 `This download link is not for you (199496,57269)`. Los números parecen los ASN de ambas redes (deducción por el formato). El Worker la pediría desde Cloudflare y el usuario la abriría desde su operador.
- **También:** el token de `get_video` obtenido por Deno dio `Access Denied` desde la red de casa (3 vídeos). Además, el extractor ya no funcionaba: Streamtape cambió el HTML de `robotlink` y el regex no casaba.
- **Por qué no un relay:** Deno tendría que extraer y servir el vídeo entero (450-815 MB en los tres probados).
- **Para reabrirlo:** asumir ese coste de salida y hacer extracción y relay desde la misma red. No basta con arreglar el regex.
