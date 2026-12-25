# Servidores de stream: validados y pendientes

Estado a 24/12/2026. Una fila por URL/dominio de servidor. Fuentes: `docs/PRUEBA-STREAMS.md` (muestra en vivo), `DECISIONES.md`, `CLAUDE.md`. Rutas en `src/lib/extractors.ts`, `src/lib/drive.ts`, `src/lib/hosts.ts` y `deno/routes/*.ts`.

Ejecución: **Worker** = extractor en `src/`; **Deno** = relay o handler en `deno/`. Los extractores Worker de savefiles, streamwish y mixdrop solo sirven para `/debug-extractor`; el camino primario es Deno.

| URL / dominio de servidor | Estado | Ejecución | Función principal | Notas / pendiente |
|---|---|---|---|---|
| `voe.sx/e/<código>` | Validado | Worker + Deno | `decodeVoe` (`extractors.ts:219`) → `handleVoe` (`deno/routes/voe.ts:8`) | HLS verificado (12 en muestra). |
| `streamwish.to` | Validado | Deno | `extractStreamwish` (`extractors.ts:191`) → `handleStreamwish` (`deno/routes/streamwish.ts:46`) | Allowlist en `shared/hosts.ts` (dominios exactos). |
| `embedwish.com`, `swishsrv.com` | Validado (familia) | Deno | `handleStreamwish` (`deno/routes/streamwish.ts:46`) | Sirven la página del reproductor (sonda del 25/12/2026); sin vídeo probado. |
| `lulu.st`, `sfastwish.com`, `streamaly.com`, `wishfast.top` | Descartado | — | — | En venta o redirigen a webs ajenas (25/12/2026): `externalUrl`. |
| `luluvdo.com/e/<código>` | Validado | Deno (`/streamwish` + `/hls`) | `handleHls` (`deno/routes/hls.ts:6`) | HLS verificado (10). Referer = URL exacta del embed + UA Chrome. |
| `mixdrop.top/e/<código>` | Validado | Worker (mediaflow) + Deno | `extractMixdrop` (`extractors.ts:173`) → `handleMixdrop` (`deno/routes/mixdrop.ts:5`) | HLS vía mediaflow (10). Requiere `MEDIAFLOW_URL`. |
| `m1xdrop.bz/e/<código>` | Validado (familia) | Worker (mediaflow) + Deno | `extractMixdrop` (`extractors.ts:173`) | Probado con mediaflow. |
| `dood.la`, `dood.wf`, `doodstream.com` `/e/<código>` | Validado (familia) | Worker + Deno (`/mp4`) | `extractDood` (`extractors.ts:129`) → `handleDoodMp4` (`deno/routes/mp4.ts:9`) | MP4 verificado (CLAUDE.md). Requiere Referer del host del embed. |
| `ds2play.com/e/<código>` | Validado (familia) | Worker + Deno (`/mp4`) | `extractDood` (`extractors.ts:129`) | Misma familia Dood. |
| `pandrama.vip` (`sealed_src`) | Pendiente | Worker | `getStreams` en `src/sources/pandrama.ts` (`isPandramaDeadHls`) | Servidor "Brocoli" (shaka): segmentos que son imágenes de tiktokcdn, casi todas sin vídeo; no reproducible, se descarta por origen (E-26). Servidor "Chita" (DASH de Viki con DRM): siempre `externalUrl` a `pandrama.vip/ver/{id}`. Resto de servidores son embeds: ver `docs/PRUEBA-STREAMS.md`. |
| Google Drive (`drive.google.com`) | Validado | Worker | `extractDriveStream` (`src/lib/drive.ts:19`) | Funciona correctamente (confirmado por el usuario, 24/12/2026). Sin filas en `PRUEBA-STREAMS.md`. |
| `do7go.com/e/<código>` | Pendiente | Worker + Deno | `fetchHtml` (Browser Rendering como último recurso) | Challenge CF. Validar en producción con Deno. |
| `playmogo.com/e/<código>` | Pendiente | Worker + Deno | `fetchHtml` | Challenge CF. Validar en producción. |
| `dsvplay.*/e/<código>` | Parcial | Worker + Deno | `extractDood` (`extractors.ts:129`) | `external` (10) en muestra. Revisar en vivo. |
| `savefiles.com/<código>` | Parcial | Deno (primario) | `extractSavefiles` (`extractors.ts:88`) → `handleSavefiles` (`deno/routes/savefiles.ts:43`) | `external` (10) en muestra. Confirmar que sale de Deno. |
| `streamhls.*` | Parcial | Deno (primario) | `handleSavefiles` (`deno/routes/savefiles.ts:43`) | Mismo flujo que savefiles. |
| `mp4upload.com/embed-<código>` | Parcial | Worker | `extractMp4upload` (`extractors.ts:28`) | `external` (10) en muestra. |
| `hexload.*` | Pendiente | Worker | `extractHexload` (`extractors.ts:50`, no exportada) | Sin filas en docs. |
| `morencius.com` | Parcial | Deno | `handleMorencius` (`deno/routes/morencius.ts:7`) | HLS 11 y MP4 6 en prueba local; `external` en otra muestra. |
| `streamtape.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#streamtapecom-solo-enlace-externo) |
| `ok.ru/videoembed/<id>` | Pendiente | Deno (`/embed` + `/mp4`) | `handleOkru` (`deno/routes/okru.ts:8`) | Requiere `RELAY_ENABLED=true`; sin él, enlace externo. Probado en local (3 vídeos, 206); falta producción. `ok.ru/video/<id>` siempre externo. [Ver decisión](../DECISIONES.md#okru-depende-de-relay_enabled) |
| `bysekoze.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#familia-byse-hosts-que-no-se-tratan) |
| `bysesukior.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#familia-byse-hosts-que-no-se-tratan) |
| `bysevepoin.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#familia-byse-hosts-que-no-se-tratan) |
| `bysefujedu.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#familia-byse-hosts-que-no-se-tratan) |
| `lulustream.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#lulustreamcom-descartado-de-momento) |
| `primeload.co/embed/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#primeloadco-no-se-resuelve) |
| `vk.com/video_ext.php?oid=…&id=…` | Descartado | — | — | [Ver decisión](../DECISIONES.md#vkcomvideo_extphp-sin-backend) |
