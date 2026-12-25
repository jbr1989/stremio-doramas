# Servidores de stream: validados y pendientes

Una fila por URL/dominio de servidor. El estado sale de `docs/PRUEBA-STREAMS.md` (muestra
local de diciembre de 2026), `DECISIONES.md` y la lista `STREAM_HOSTS` de
`shared/stream-hosts.ts`, que es la que aplica el Worker.

## Cómo se resuelve un embed

- El único punto de decisión es `resolveEmbed` (`src/lib/extractors.ts`).
- **Worker**: el extractor corre en `src/` y no necesita relay, salvo Dood.
- **Deno**: el Worker solo construye `/embed?url=<embed>`; `embedRouteFor`
  (`deno/pure.ts`) elige el backend. Antes de ofrecerlo, el Worker pregunta con
  `probe=1` si lo hay (excepto en VOE) y lo cachea por host.
- **Todo lo que pasa por Deno exige `RELAY_ENABLED=true` en el Worker y en Deno.** Sin él,
  que es lo predeterminado, esos hosts salen como enlace externo.
- A la sonda solo llegan las URLs `/e/<código>`, `/embed/<código>` o
  `/videoembed/<código>`. Cualquier otra forma sale como enlace externo.
- Dominios exactos y sus subdominios: otro TLD del mismo nombre es un host desconocido y
  sale como enlace externo.
- `extractSavefiles`, `extractStreamwish` y `extractMixdrop` existen en el Worker solo
  para `/debug-extractor`.

## Tabla

«Muestra» son los resultados de `docs/PRUEBA-STREAMS.md`, tomados con el relay local
activo.

| URL / dominio de servidor | Estado | Ejecución | Función principal | Notas / pendiente |
|---|---|---|---|---|
| `voe.sx/e/<código>` | Validado | Deno (`/embed` + `/hls`) | `handleVoe` (`deno/routes/voe.ts`) | HLS verificado (12 en muestra). Deno decodifica el payload; el Worker no. |
| `streamwish.to` | Validado | Deno (`/embed` + `/hls`) | `handleStreamwish` (`deno/routes/streamwish.ts`) | Allowlist en `shared/hosts.ts`. |
| `embedwish.com`, `swishsrv.com` | Validado (familia) | Deno (`/embed` + `/hls`) | `handleStreamwish` | Sirven la página del reproductor (sonda del 25/12/2026); sin vídeo probado. |
| `luluvdo.com/e/<código>` | Validado | Deno (`/embed` + `/hls`) | `handleStreamwish` → `handleHls` (`deno/routes/hls.ts`) | HLS verificado (10). Referer = URL exacta del embed + UA Chrome. |
| `lulu.st`, `sfastwish.com`, `streamaly.com`, `wishfast.top` | Descartado | — | — | En venta o redirigen a webs ajenas (25/12/2026): `externalUrl`. |
| `mixdrop.top/e/<código>`, `mixdrop.co` | Validado | Deno (`/embed`) → mediaflow | `handleMixdrop` (`deno/routes/mixdrop.ts`) | Deno redirige (302) al extractor de mediaflow, que sirve MP4, aunque el addon lo etiqueta «HLS» (10 en muestra). Requiere `MEDIAFLOW_URL` **en Deno**; si solo está en el Worker, da 502. |
| `m1xdrop.bz/e/<código>` | Validado (familia) | Deno (`/embed`) → mediaflow | `handleMixdrop` | Probado con mediaflow. |
| `dood.la`, `dood.wf`, `doodstream.com` `/e/<código>` | Validado (familia) | Worker + relay (mediaflow o Deno `/mp4`) | `extractDood` (`src/lib/extractors.ts`) → `handleDoodMp4` (`deno/routes/mp4.ts`) | MP4 verificado. Requiere Referer del host del embed. |
| `ds2play.com/e/<código>` | Validado (familia) | Worker + relay | `extractDood` | Misma familia Dood. |
| `dsvplay.com/e/<código>` | Parcial | Worker + relay | `extractDood` | Challenge CF, igual que los dos siguientes. `external` (10) en muestra. Revisar en vivo. |
| `do7go.com/e/<código>` | Pendiente | Worker + relay | `extractDood` | Challenge CF: `fetchHtml` usa primero Browser Rendering, si está configurado, y después un directo de 4 s; nunca pasa por `/fetch` de Deno. Falta validar en producción. |
| `playmogo.com/e/<código>` | Pendiente | Worker + relay | `extractDood` | Igual que `do7go.com`. |
| `savefiles.com/e/<código>` | Parcial | Deno (`/embed` + `/hls`) | `handleSavefiles` (`deno/routes/savefiles.ts`) | Solo esta forma llega a Deno. `savefiles.com/<código>` y `savefiles.com/embed-<código>.html`, la de toda la muestra (`external`, 10), salen siempre como enlace externo, incluso con el relay activo. |
| `streamhls.to` | Parcial | Deno (`/embed` + `/hls`) | `handleSavefiles` | Mismo flujo y misma limitación que savefiles. |
| `morencius.com/embed/<código>` | Parcial | Deno (`/embed` + `/hls`) | `handleMorencius` (`deno/routes/morencius.ts`) | HLS 11 y MP4 6 en prueba local; `external` en otra muestra. |
| `ok.ru/videoembed/<id>` | Pendiente | Deno (`/embed` + `/mp4`) | `handleOkru` (`deno/routes/okru.ts`) | Probado en local (3 vídeos, 206); falta producción. `ok.ru/video/<id>` siempre externo. [Ver decisión](../DECISIONES.md#okru-depende-de-relay_enabled) |
| `mp4upload.com/embed-<código>` | Parcial | Worker | `extractMp4upload` | `external` (10) en muestra. |
| `hexload.com` | Pendiente | Worker | `extractHexload` | Sin filas en la muestra. |
| `pixeldrain.com/u/<id>` | Pendiente | Worker | `resolveEmbed` | Construye la URL de descarga de su API; no se ha probado en la muestra. |
| Google Drive (`drive.google.com`) | Validado | Worker | `extractDriveStream` (`src/lib/drive.ts`) | Funciona (confirmado por el usuario, 24/12/2026). Añade además el enlace externo. Sin filas en la muestra. |
| `pandrama.vip` (`sealed_src`) | Pendiente | Worker | `getStreams` en `src/sources/pandrama.ts` (`isPandramaDeadHls`) | Servidor "Brocoli" (shaka): segmentos que son imágenes de tiktokcdn, casi todas sin vídeo; no reproducible, se descarta por origen. Servidor "Chita" (DASH de Viki con DRM): siempre `externalUrl` a `pandrama.vip/ver/{id}`. El resto son embeds de otros hosts. |
| `filemoon.sx` | Pendiente | — | — | Está en `STREAM_HOSTS`, pero ni el Worker ni Deno tienen extractor: `externalUrl`. |
| `streamtape.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#streamtapecom-solo-enlace-externo) |
| `bysekoze.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#familia-byse-hosts-que-no-se-tratan) |
| `bysesukior.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#familia-byse-hosts-que-no-se-tratan) |
| `bysevepoin.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#familia-byse-hosts-que-no-se-tratan) |
| `bysefujedu.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#familia-byse-hosts-que-no-se-tratan) |
| `lulustream.com/e/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#lulustreamcom-descartado-de-momento) |
| `primeload.co/embed/<código>` | Descartado | — | — | [Ver decisión](../DECISIONES.md#primeloadco-no-se-resuelve) |
| `vk.com/video_ext.php?oid=…&id=…` | Descartado | — | — | [Ver decisión](../DECISIONES.md#vkcomvideo_extphp-sin-backend) |
