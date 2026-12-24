# Decisiones de arquitectura

## 2026-12-24 — Eliminación de la fuente GoPlay (gplay)

### Contexto

GoPlay (goplay.su) estaba registrada con `enabled: false` desde 2026-12-14
(`src/registry.ts`): no entraba en el fan-out de catálogo ni de streams. Aun
así su código seguía en el bundle y se importaba al arrancar el Worker.

Su cliente (`src/sources/goplay/client.ts`) dependía de:

- `@cloudflare/puppeteer` (`puppeteer.launch` sobre el binding `BROWSER`).
- Un flujo que esperaba el muro "Generating Access Token" (Turnstile) y
  extraía las cookies HttpOnly `d`, `locl` y `d17` con un Chrome real.
- Un secret manual `GOPLAY_COOKIES` y un jar cacheado en KV
  (`gplay:cookies:v1`).

El propio comentario del cliente reconoce que el sitio rechaza workerd, Deno y
curl "aunque envíen una jar válida", y que "solo un Chrome real pasa". Es decir,
el diseño consistía en pasar un control anti-bot con un navegador real.

### Decisión

Eliminar la fuente por completo, no dejarla desactivada.

### Motivos

1. **Política del proyecto.** `CLAUDE.md` prohíbe el navegador headless en el
   Worker y el uso de `@cloudflare/puppeteer` (ver "Extracción manual-first").
   También prohíbe la evasión de controles anti-bot.
2. **Código activo aunque esté desactivada.** Con `enabled: false` el módulo
   seguía importándose, así que el import de Puppeteer se cargaba en cada
   arranque y el binding `BROWSER` seguía provisionado.
3. **Coste sin uso.** El binding `[browser]` de Browser Run solo lo consumía
   GoPlay. Sin la fuente, era infraestructura pagada sin función.
4. **Superficie de seguridad.** El jar de cookies de sesión se guardaba en KV
   sin cifrar y se aceptaba como secret manual en el entorno del Worker.
5. **Sin ruta viable sin evasión.** Sin cookies de navegador el sitio responde
   404 (comprobado por el propio código). Un catálogo solo por REST no funciona.

### Alternativas descartadas

- **Dejarla con `enabled: false`.** Rechazada: el código y el import de
  Puppeteer se quedan en el bundle y el binding sigue cobrándose.
- **Catálogo solo HTML por REST (`/content`).** Rechazada: sin jar devuelve 404.
- **Reactivar con otro método.** Solo sería viable sin eludir el control
  anti-bot. Si se retoma, se plantea como decisión nueva.

### Qué se eliminó

- Código: `src/sources/goplay.ts`, `src/sources/goplay/`, `src/debug/goplay.ts`.
- Registro: import y entrada `goplaySource` en `src/registry.ts`.
- Manifest: prefijo `gplay:` en `idPrefixes`. Versión `1.19.0` → `1.19.1`.
- Ruta de debug `/debug-goplay`.
- Relay HLS: flag `?gp=1` y la excepción de `goplay.su` en `deno/routes/hls.ts`
  y `deno/fetch.ts`.
- Render: parámetro `cookies` de `renderPage` (solo lo usaba GoPlay). La REST
  de Browser Rendering para el resto de fuentes se mantiene.
- Tipos: `GOPLAY_COOKIES` y `BROWSER` en `src/lib/types.ts`.
- Dependencia `@cloudflare/puppeteer` (`package.json` y lock).
- Binding `[browser]` en `wrangler.toml`.
- Tests: `tests/sources/goplay.test.ts` y `tests/sources/goplayCookies.test.ts`.
- Docs: secciones de GoPlay y del binding en `docs/CONFIG.md`, filas `gplay:*`
  de `docs/CACHE.md`, `/debug-goplay` en `docs/ENDPOINTS.md`, subgrafo de
  `docs/FLUJOS.md`, `.dev.vars.example` y la mención en `ERRORES.md`.

### Consecuencias

- Los ids `gplay:...` que pudiera tener guardados un cliente dejan de resolverse.
  Ya no daban streams desde el 2026-12-14.
- Las claves KV `gplay:*` quedan huérfanas y caducan solas por TTL.

### Acciones manuales pendientes (fuera del repo)

- Borrar el secret en Cloudflare: `wrangler secret delete GOPLAY_COOKIES`.
- Confirmar en el dashboard que el binding Browser Run ya no aparece en el
  Worker tras el siguiente despliegue.
