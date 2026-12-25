# ERRORES.md

Registro de errores conocidos del addon **Stremio Doramas**.

- **Última revisión:** 2026-12-25 (rutas, estados y propuestas contrastados con el código; sin pruebas nuevas contra los sitios)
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
| [E-08](#e-08) | Crítico | ⚠️ Sin verificar | Deno Deploy sin desplegar con los cambios del relay |
| [E-09](#e-09) | Medio | ➖ Sin efecto hoy | `www.blogger.com` fuera de la allowlist de `/fetch` |
| [E-10](#e-10) | Alto (latente) | ⚠️ Pendiente | `kplay`/`yandi` tienen el mismo bug de ids de 3 segmentos |
| [E-11](#e-11) | Medio | ⚠️ Pendiente | `epIdPattern` permisivo: `.` casa con `:` |
| [E-12](#e-12) | Bajo | ⚠️ Parcial | `buildPageUrl` y `getStreams` duplican la resolución de URL |
| [E-13](#e-13) | Bajo | ⚠️ Pendiente | Selector de búsqueda frágil, caché por episodio, nombre duplicado |
| [E-14](#e-14) | Bajo | ⚠️ Parcial | Documentación y versiones desactualizadas |
| [E-15](#e-15) | Alto | ✅ Arreglado (parcial en meta) | La temporada se ignoraba: `S2E1` devolvía el vídeo de `S1E1` |
| [E-16](#e-16) | Alto | ⚠️ Pendiente | `/hls` bloquea `media.dramasub.top` (403) |
| [E-17](#e-17) | Medio | ⚠️ Pendiente | Fichas sin `data-post-id` → 1 episodio fantasma y 0 streams |
| [E-18](#e-18) | Medio (seguridad) | ⚠️ Parcial | Allowlists por subcadena (arreglado); redirecciones sin revalidar en algunas rutas |
| [E-19](#e-19) | Bajo | ⚠️ Pendiente | La detección de zudrama cablea `.top` |
| [E-20](#e-20) | Bajo | ⚠️ Pendiente | Ids `korg:series:…` caen a `/tvshows/series:…` |
| [E-21](#e-21) | Bajo | ⚠️ Pendiente | Descripción basura cuando TMDB no matchea |
| [E-22](#e-22) | Bajo | ⚠️ Pendiente | Títulos con año (`TAMED (2026)`): el selector `<h3><a>` no casa |
| [E-23](#e-23) | Bajo | ⚠️ Pendiente | El primer blog ID devuelve 404 en todos los posts probados |
| [E-24](#e-24) | Bajo | ⚠️ Pendiente | La cabecera de idiomas del feed se descarta |
| [E-25](#e-25) | Alto (seguridad) | ⚠️ Pendiente | `/fetch` de Deno es un proxy abierto |

---

## Arreglados

### E-01
**`catalogId` colisionaba por prefijo.** Arreglado en el commit `44f4809` (hoy en `src/services/catalog.ts`): el match exige igualdad o el separador `-`.

### E-02
**`/mp4` rechazaba `zudrama.top`.** Arreglado en el commit `118cfbb` (hoy, `MP4_DOMAINS` en `shared/hosts.ts`). Requiere que Deno esté desplegado con ello (E-08) y `RELAY_ENABLED=true`.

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
**Paginación con huecos.** `pageSize` por defecto 24 frente a 35 tarjetas reales por página. Sin revisar en esta pasada. Propuesta: `pageSize = 35` en korg y `page: 35` en su entrada de `src/registry.ts`.

### E-07
**Películas como `type: "series"`.** `toMetaPreview` (`src/lib/html.ts`) sigue hardcodeando `series` y el manifest solo declara catálogo `series`. Opciones: filtrar películas del catálogo, catálogo `movie` propio, o aceptar el tipo mientras E-04 esté resuelto.

### E-08
**Deno Deploy sin los cambios.** Los arreglos del relay (E-02 y E-18, en `shared/hosts.ts` y `deno/routes/`) solo afectan a producción cuando Deno se despliega con ellos. Pendiente: comprobar `/fetch` para kisskh.org y `/mp4` para zudrama.top; esta última responde 503 mientras `RELAY_ENABLED` no sea `true`.

### E-09
**`www.blogger.com` fuera de la allowlist de `/fetch`.** **Sin efecto hoy**: la allowlist de `/fetch` está comentada y acepta cualquier host (E-25), y `fetchHtml` lanza a la vez el directo y Deno, con Browser Rendering y proxies públicos detrás. Vuelve a importar si se reactiva la allowlist: tendría que incluir `www.blogger.com`.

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
Estado: **parcial**.
- La versión de `package.json` no sigue a la de `src/manifest.ts`, que es la que cuenta. Sin arreglar.
- **Arreglado** (2026-12-25): `README.md`, `deno/README.md`, `CLAUDE.md` y `docs/` se contrastaron con el código. Quedan sin corregir los comentarios obsoletos del código (`docs/analisis-stremio-doramas-s.md`, sección 8.15).

### E-15
Ver arriba (arreglado en la temporada; la meta sigue en temporada 1).

### E-16
**`/hls` bloquea `media.dramasub.top`.** Confirmado: `HLS_DOMAINS` (`shared/hosts.ts`) no incluye `dramasub.top`. Los episodios de esa fuente en `.m3u8` devuelven 403 en el proxy (sin referer da 403; con referer `https://kisskh.org/` da 200). Propuesta: añadir el dominio exacto `dramasub.top` a `HLS_DOMAINS`.

### E-17
**Fichas sin `data-post-id`.** `getMeta` sin `Episodes` genera 1 episodio fantasma y `getStreams` devuelve 0 (ej. `/tvshows/sweet-home/`, `alchemy-of-souls-season-2`). El vídeo de esas fichas va por `/wp-json/dooplayer/v2/`, no implementado. Propuesta: o implementarlo, o no listar esas fichas.

### E-18
**Allowlists por subcadena.** Estado: **parcial**.
- **Arreglado** (commit `5441445`): `/hls`, `/mp4` y el host de StreamWish pasaron a usar `famRe`, que exigía que el token empezara etiqueta y el host acabara en `.<tld>`. Sustituido el 2026-12-25 por dominios exactos (último punto).
- **Arreglado** (2026-12-25): `/hls`, el embed de StreamWish y los masters de StreamWish, Morencius, savefiles y VOE validan cada redirección con `fetchAllowed` (`deno/safeFetch.ts`). Los saltos de página de VOE rotan de dominio, así que `isAllowedVoePage` exige https, dominio público y la misma ruta `/e/<code>` en vez de una allowlist.
- **Pendiente:** `/mp4` y las páginas iniciales de Morencius, savefiles y ok.ru siguen redirecciones sin revalidar. `/fetch` tampoco valida la URL inicial (E-25).
- **Arreglado** (2026-12-25): eliminado `famRe`. `shared/hosts.ts` y `shared/stream-hosts.ts` usan dominios exactos; `dood-algo.com` o `streamwish.xyz` ya no pasan.

### E-19
**La detección de zudrama cablea `.top`.** `getStreams` en `src/sources/kiss/kisskhorg.ts` busca `zudrama\.top` literal. Si el CDN cambia de TLD, el stream va directo y muere con 403. Propuesta: usar la lista compartida `MP4_DOMAINS` y añadir ahí el dominio nuevo. Un comodín de TLD no sirve: contradice la decisión de dominios exactos (`docs/DECISIONES.md`, 2026-12-25).

### E-20
**Ids `korg:series:…`.** `getStreams` y `buildPageUrl` solo quitan `ep:`; con `series:x` piden `/tvshows/series:x/` (404). Misma familia que E-05.

### E-21
**Descripción basura sin TMDB.** `ogMetaFromHtml` toma la línea de keywords (`… | Kisskh, Vivamax, Dramacool`) como sinopsis cuando TMDB no matchea (`src/sources/dooplay/parser.ts`). `cleanTitle` limpia el título pero no la descripción.

### E-22
**Títulos con año.** La ficha trae `<h3 class="title">TAMED (2026)</h3>`; el selector `<h3><a…>` no casa y `cleanTitle` no quita el año. Propuesta: quitar `\s*\((?:19|20)\d{2}\)\s*$` en el parseo de korg (antes comprobar el efecto en otras fuentes).

### E-23
**Primer blog ID inútil.** `1057291146892246657` devuelve 404 en todos los posts probados; `7579509578995758860` es el que sirve. Cada petición gasta un intento extra: `fetchHtml` lo pide directo y por `/fetch` en paralelo. Propuesta: reordenar `KISSKHORG_BLOG_IDS`.

### E-24
**Cabecera de idiomas descartada.** Cada sección empieza por `URL|idiomas|`, pero solo se usa la URL. Los subtítulos se etiquetan por nombre de fichero, así que casi todo sale `xx`. Propuesta: parsear la cabecera y emparejarla con los `.vtt`.

### E-25
**`/fetch` de Deno es un proxy abierto.** La allowlist de `deno/routes/fetch.ts` está comentada: acepta cualquier URL válida, sigue redirecciones y no depende de `RELAY_ENABLED`. Cualquiera puede usar nuestra IP y nuestra cuota de Deno Deploy. Comprobado en producción; el detalle está en `docs/analisis-stremio-doramas-s.md` (P1). Propuesta: reactivar la allowlist con la lista completa de dominios de las fuentes, incluido `www.blogger.com` (E-09), y validar cada redirección.

---

## Notas de verificación

- Verificación estática: `npx tsc --noEmit`, `npm test` y `deno check deno/fetch.ts` pasaban en `main` en la revisión del 2026-12-23. El 2026-12-25 se repitió `npm test`, que pasa.
- Las pruebas en vivo de la revisión del 2026-12-23 (temporadas, películas, playlists de dramasub) se hicieron contra kisskh.org y el proxy local (`localhost:8000`); no contra el despliegue de Deno.
- Commits relevantes: `44f4809` (E-01), `118cfbb` (E-02), `bdf4a30` (E-03), `f9ac1d2` (E-04/E-15), `5441445` (E-18 parcial), `fcdcb91` (propagación de errores de búsqueda, relacionado con el negativo de 7 días).
