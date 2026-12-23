# ERRORES.md

Registro de errores conocidos del addon **Stremio Doramas**.

- **Última revisión:** 2026-12-23 (contrastado con el código de `main`, commits `fcdcb91`…`5441445`)
- **Origen:** revisión de la fuente `korg:` (kisskh.org) y del proxy Deno, 2026-11-04. Actualizado tras los arreglos de temporadas, películas, allowlists y propagación de errores de búsqueda.

Escala de severidad:

| Nivel | Significado |
|---|---|
| **Crítico** | Rompe la reproducción o contamina a todas las fuentes. |
| **Alto** | Una función entera no funciona (p. ej. todas las películas de una fuente). |
| **Medio** | Funciona a medias, se pierden resultados o hay riesgo de fallo intermitente. |
| **Bajo** | Calidad, documentación, mantenimiento. |

---

## Resumen

| ID | Severidad | Estado | Título |
|---|---|---|---|
| [E-01](#e-01) | Crítico | ✅ Arreglado | `catalogId` colisionaba por prefijo (`kisskhorg-directory` → fuente `kisskh`) |
| [E-02](#e-02) | Crítico | ✅ Arreglado | `/mp4` rechazaba `zudrama.top` (403) |
| [E-03](#e-03) | Alto | ✅ Arreglado | `FETCH_PROXY_URL` apuntaba a `localhost` en `wrangler.toml` |
| [E-04](#e-04) | Alto | ✅ Arreglado | Películas de korg: 0 streams (la rama `isMovie` no parseaba Blogger) |
| [E-05](#e-05) | Crítico | ⚠️ Parcial | Ids de 3 segmentos (`korg:series:{slug}`) rompen la ruta IMDb y el fan-out |
| [E-06](#e-06) | Medio | ⚠️ Pendiente | Paginación con huecos: `pageSize = 24` vs 35 reales |
| [E-07](#e-07) | Medio | ⚠️ Pendiente | Películas publicadas como `type: "series"` |
| [E-08](#e-08) | Crítico | ⚠️ Pendiente | Deno Deploy sin desplegar con los cambios de `deno/fetch.ts` |
| [E-09](#e-09) | Medio | ⚠️ Pendiente | `www.blogger.com` fuera de la allowlist de `/fetch` |
| [E-10](#e-10) | Alto (latente) | ⚠️ Pendiente | `kplay`/`yandi` tienen el mismo bug de ids de 3 segmentos |
| [E-11](#e-11) | Medio | ⚠️ Pendiente | `epIdPattern` permisivo: `.` casa con `:` |
| [E-12](#e-12) | Bajo | ⚠️ Parcial | `buildPageUrl` y `getStreams` duplican la resolución de URL |
| [E-13](#e-13) | Bajo | ⚠️ Pendiente | Selector de búsqueda frágil, caché por episodio, nombre duplicado |
| [E-14](#e-14) | Bajo | ⚠️ Pendiente | Documentación y versiones desactualizadas |
| [E-15](#e-15) | Alto | ✅ Arreglado (parcial en meta) | La temporada se ignoraba: `S2E1` devolvía el vídeo de `S1E1` |
| [E-16](#e-16) | Alto | ⚠️ Pendiente | `/hls` bloquea `media.dramasub.top` (403) |
| [E-17](#e-17) | Medio | ⚠️ Pendiente | Fichas sin `data-post-id` → 1 episodio fantasma y 0 streams |
| [E-18](#e-18) | Medio (seguridad) | ⚠️ Parcial | Allowlists de `/mp4`, `/hls` y `/streamwish` por subcadena; redirecciones seguidas |
| [E-19](#e-19) | Bajo | ⚠️ Pendiente | `isZudrama` cablea `.top` |
| [E-20](#e-20) | Bajo | ⚠️ Pendiente | Ids `korg:series:…` caen a `/tvshows/series:…` |
| [E-21](#e-21) | Bajo | ⚠️ Pendiente | Descripción basura cuando TMDB no matchea |
| [E-22](#e-22) | Bajo | ⚠️ Pendiente | Títulos con año (`TAMED (2026)`): el selector `<h3><a>` no casa |
| [E-23](#e-23) | Bajo | ⚠️ Pendiente | El primer blog ID devuelve 404 en todos los posts probados |
| [E-24](#e-24) | Bajo | ⚠️ Pendiente | La cabecera de idiomas del feed se descarta |

---

## Arreglados

### E-01
**`catalogId` colisionaba por prefijo.** Arreglado en `src/resolve.ts` (commit `44f4809`): el match exige igualdad o el separador `-`.

### E-02
**`/mp4` rechazaba `zudrama.top`.** Arreglado en `deno/fetch.ts` (commit `118cfbb`). Requiere redeploy del proxy (E-08).

### E-03
**`FETCH_PROXY_URL` apuntaba a `localhost`.** En `wrangler.toml` la línea de `localhost` está comentada y la activa es `https://stremio-doramas.jbr1989.deno.net/fetch` (commit `bdf4a30`). El uso de `localhost` queda para desarrollo con `wrangler dev`.

### E-04
**Películas de korg: 0 streams.** Arreglado en `src/sources/kiss/kisskhorg.ts` (commit `f9ac1d2`): `getStreams` usa el feed de Blogger también para películas (`epNum = 1`) y se eliminó la rama de iframes, que no devolvía nada. Pendiente de validar en producción.

### E-15
**La temporada se ignoraba.** Arreglado en `kisskhorg.ts` (`korgStreamTarget`, commit `f9ac1d2`): para `S > 1` se pide la ficha `{base}-season-{S}`, que es como publica el sitio cada temporada (medido: `good-partner-season-2` tiene su propio post de Blogger). El `epSlug` conserva la temporada (`base-2x1`).
- **Resta:** `getMeta` sigue listando solo la temporada 1 (`season: 1`). Una temporada 2 solo tiene streams si Stremio la pide por id directo; la resolución cruzada desde otras fuentes busca en la meta y no la encuentra.

---

## Abiertos

### E-05
**Ids de 3 segmentos (`korg:series:{slug}`).** Estado: **parcial**.
- **Cara A (películas por fan-out):** sin arreglar. El fan-out envía `korg:ep:{slug}-1x1` también para películas ajenas; `getStreams` busca en `/tvshows/{slug}/`, da 404 y devuelve 0 streams. Propuesta: si la ficha de serie da 404 o no trae `data-post-id`, reintentar `/movies/{slug}/`.
- **Cara B (contaminación con `movie:`/`series:`):** sin arreglar. `cardId` sigue generando `korg:series:{slug}`. Propuesta: limpiar `series:`/`movie:` en `buildId` y `toEpSlug`.

### E-06
**Paginación con huecos.** `pageSize` por defecto 24 frente a 35 tarjetas reales por página. Sin revisar en esta pasada. Propuesta: `pageSize = 35` en korg y `page: 35` en `src/alldoramas.ts`.

### E-07
**Películas como `type: "series"`.** `toMetaPreview` (`src/lib/utils.ts`) sigue hardcodeando `series` y el manifest solo declara catálogo `series`. Opciones: filtrar películas del catálogo, catálogo `movie` propio, o aceptar el tipo mientras E-04 esté resuelto.

### E-08
**Deno Deploy sin los cambios.** Los arreglos de `deno/fetch.ts` (E-02, anclado de allowlists de E-18, E-16 pendiente) solo afectan a producción tras redesplegar. Pendiente: desplegar y comprobar `/fetch` y `/mp4` para kisskh.org y zudrama.top.

### E-09
**`www.blogger.com` fuera de la allowlist de `/fetch`.** Confirmado: no aparece en `deno/fetch.ts`. Hoy el Worker pide el feed directo, pero `fetchHtml` no tiene plan B si el egress falla. Propuesta: añadirlo a la allowlist de `/fetch`.

### E-10
**`kplay`/`yandi` con ids de 3 segmentos.** `yandispoiler.ts` (`cardId`, `toEpSlug`) tiene el mismo mecanismo que E-05. Sin tocar. Si se corrige E-05, aplicar el mismo arreglo aquí.

### E-11
**`epIdPattern` permisivo.** `(?:ep:.+-\d+x\d+|movie:.+)` acepta ids malformados como `korg:ep:series:…-1x2`. Propuesta: restringir el slug (`[a-z0-9-]+`). Patrón por fuente.

### E-12
**Resolución de URL duplicada.** Estado: parcial. `korgStreamTarget` centraliza ahora la decisión de temporada, ficha y episodio para `getStreams`, pero `buildPageUrl` sigue con su propia lógica. Propuesta: que `buildPageUrl` use `korgStreamTarget`.

### E-13
**Menores.** Búsqueda con selector `<div class="result-item">` frágil; caché por episodio (mitigada por `stream:v5:`); nombre "KissKH" (kisskh.co) y "KissKH.org" conviven en el manifest. Ver E-22, E-23 y E-24.

### E-14
**Documentación y versiones desactualizadas.**
- `src/manifest.ts:28` → `1.18.0`; `package.json:3` → `1.10.0`.
- `README.md` y `deno/README.md` no reflejan `korg:` ni las 12 fuentes activas (de 15 registradas; `kplay`, `kissasia` y `goplay` están desactivadas en `src/registry.ts`).
- `deno/README.md` no lista `kisskh.org` ni `zudrama.top` en las allowlists.
- `CLAUDE.md` ya usa `com.doramasweb.stremio` como ID del addon.

### E-15
Ver arriba (arreglado en la temporada; la meta sigue en temporada 1).

### E-16
**`/hls` bloquea `media.dramasub.top`.** Confirmado: `hlsHostAllowed` (`deno/fetch.ts`) no incluye `dramasub`. Los episodios de esa fuente en `.m3u8` devuelven 403 en el proxy (sin referer da 403; con referer `https://kisskh.org/` da 200). Propuesta: añadir `dramasub\.top` a la allowlist de `/hls`.

### E-17
**Fichas sin `data-post-id`.** `getMeta` sin `Episodes` genera 1 episodio fantasma y `getStreams` devuelve 0 (ej. `/tvshows/sweet-home/`, `alchemy-of-souls-season-2`). El vídeo de esas fichas va por `/wp-json/dooplayer/v2/`, no implementado. Propuesta: o implementarlo, o no listar esas fichas.

### E-18
**Allowlists por subcadena.** Estado: **parcial**.
- **Arreglado** (commit `5441445`): `/hls`, `/mp4` y el host de `/streamwish` en `deno/fetch.ts` usan `famRe`, que exige que el token empiece etiqueta y el host acabe en `.<tld>`. `evildood.example` y `dood.attacker.com` ya no pasan.
- **Pendiente:** las redirecciones siguen seguidas (`redirect: "follow"` en `deno/fetch.ts`, líneas 113, 130, 202, 322 y 358). Un host permitido puede redirigir a cualquier destino. Propuesta: `redirect: "manual"` o revalidar la URL final.
- **Residual:** `famRe` sigue aceptando dominios propios tipo `dood-algo.com`. Los regex del Worker (`src/lib/hosts.ts`) siguen sin anclar porque se aplican a URLs completas.

### E-19
**`isZudrama` cablea `.top`.** `src/sources/kiss/kisskhorg.ts` detecta `zudrama\.top` literal. Si el CDN cambia de TLD, el stream va directo y muere con 403. Propuesta: `zudrama\.[a-z]+` o la allowlist compartida de `/mp4`.

### E-20
**Ids `korg:series:…`.** `getStreams` y `buildPageUrl` solo quitan `ep:`; con `series:x` piden `/tvshows/series:x/` (404). Misma familia que E-05.

### E-21
**Descripción basura sin TMDB.** `ogMetaFromHtml` toma la línea de keywords (`… | Kisskh, Vivamax, Dramacool`) como sinopsis cuando TMDB no matchea (`src/lib/dooplay.ts`). `cleanTitle` limpia el título pero no la descripción.

### E-22
**Títulos con año.** La ficha trae `<h3 class="title">TAMED (2026)</h3>`; el selector `<h3><a…>` no casa y `cleanTitle` no quita el año. Propuesta: quitar `\s*\((?:19|20)\d{2}\)\s*$` en el parseo de korg (antes comprobar el efecto en otras fuentes).

### E-23
**Primer blog ID inútil.** `1057291146892246657` devuelve 404 en todos los posts probados; `7579509578995758860` es el que sirve. Cada petición gasta un intento extra, y ese intento pasa primero por `/fetch`, que devuelve 403 (E-09). Propuesta: reordenar `KISSKHORG_BLOG_IDS`.

### E-24
**Cabecera de idiomas descartada.** Cada sección empieza por `URL|idiomas|`, pero solo se usa la URL. Los subtítulos se etiquetan por nombre de fichero, así que casi todo sale `xx`. Propuesta: parsear la cabecera y emparejarla con los `.vtt`.

---

## Notas de verificación

- Verificación estática: `npx tsc --noEmit`, `npm test` (22 archivos, 104 tests) y `deno check deno/fetch.ts` pasan en `main`.
- Las pruebas en vivo de esta revisión (temporadas, películas, playlists de dramasub) se hicieron contra kisskh.org y el proxy local (`localhost:8000`); no contra el despliegue de Deno.
- Commits relevantes: `44f4809` (E-01), `118cfbb` (E-02), `bdf4a30` (E-03), `f9ac1d2` (E-04/E-15), `5441445` (E-18 parcial), `fcdcb91` (propagación de errores de búsqueda, relacionado con el negativo de 7 días).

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
