# Decisiones de arquitectura

Registro histórico: cada entrada cuenta lo que se decidió en su fecha. Las notas
«Actualización» señalan lo que ha cambiado después.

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
   Worker y el uso de `@cloudflare/puppeteer` (ver "Red y tiempo").
   Además, eludir controles anti-bot no se hace en este proyecto (ver las entradas de
   primeload y byse en `DECISIONES.md` de la raíz).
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
  `docs/FLUJOS.md` (quedó una mención en el texto, quitada el 2026-12-25),
  `.dev.vars.example` y la mención en `ERRORES.md`.

### Consecuencias

- Los ids `gplay:...` que pudiera tener guardados un cliente dejan de resolverse.
  Ya no daban streams desde el 2026-12-14.
- Las claves KV `gplay:*` quedan huérfanas y caducan solas por TTL.

### Acciones manuales pendientes (fuera del repo)

- Borrar el secret en Cloudflare: `wrangler secret delete GOPLAY_COOKIES`.
- Confirmar en el dashboard que el binding Browser Run ya no aparece en el
  Worker tras el siguiente despliegue.


## 2026-12-24 — Allowlist de hosts compartida (paso 2 de 4)

> **Actualización (2026-12-25):** los pasos 3 y 4 están hechos. `famRe`,
> `DOOD_HOSTS_RE` y `HOST_FAMILY_RE` ya no existen; ver «Fuera DOOD_HOSTS_RE»,
> «Allowlists con dominios exactos» y «DoramaExpress: servidores por botón».

Las funciones de allowlist del relay Deno (`famRe`, `hlsHostAllowed`,
`doodMp4HostAllowed`) se movieron de `deno/pure.ts` a `shared/hosts.ts`, sin
cambios de código. `deno/pure.ts` las reexporta, así que los consumidores no
cambian. `tsconfig.json` activa `allowImportingTsExtensions` (ya es `noEmit`).

Pendiente (pasos 3 y 4): `DOOD_HOSTS_RE` (`src/lib/hosts.ts`) y
`HOST_FAMILY_RE` (`src/sources/doramaexpress.ts`) siguen sin anclar. Cambiarlos
altera qué hosts aceptan, así que se hace con un inventario de hosts reales
(logs de rechazos) y no a ciegas. Antes de Deno Deploy hay que confirmar que
`shared/` forma parte del despliegue.


## 2026-12-24 — Hosts descartados/desactivados → externalUrl

> **Actualización (2026-12-25):** `addEmbedStreams` ya no existe; lo hace `resolveEmbed`
> (`src/lib/extractors.ts`). La lista incluye además Streamtape y los dominios
> abandonados de StreamWish. La vigente es `shared/stream-hosts.ts`.

`shared/stream-hosts.ts` clasifica cada URL de embed con `classifyEmbedHost`:

- `resolve` (validado/parcial/pendiente): sigue el camino de extractores o relay.
- `external` (descartado/desactivado): `addEmbedStreams` devuelve `externalUrl` sin extraer ni relayar. Cubre la familia byse, lulustream, primeload y vk.
- `unknown` (no está en la lista): sin cambios, sigue el camino de siempre (fallback `externalUrl`). Pendiente decidir si pasa a descartarse.

Tests: `tests/lib/streamHosts.test.ts`.


## 2026-12-24 — Fuera DOOD_HOSTS_RE

> **Actualización (2026-12-25):** el patrón `^dood(?:stream)?\.<tld>$` se sustituyó por
> dominios exactos (`dood.la`, `dood.wf`, `doodstream.com`), y `pandrama.ts` ya no usa
> `isDoodHost`: la clasificación se hace en el paso común.

`DOOD_HOSTS_RE` (subcadena sobre la URL completa) se sustituye por `isDoodHost` (`shared/stream-hosts.ts`), que consulta la lista. Usos migrados: `extractors.ts` (rama Dood), `pandrama.ts`, `debug/extractor.ts`.

Se estrecha el patrón de la familia `dood` a `^dood(?:stream)?\.<tld>$`. Antes `dood[a-z0-9-]*` dejaba pasar `dood-evil.com`. Riesgo: un dominio Dood con otro nombre (p. ej. `doodcdn.*`) dejará de resolverse hasta que se añada a la lista; los logs lo mostrarán.

`HOST_FAMILY_RE` de `doramaexpress.ts` se eliminó el 2026-12-25 (ver esa entrada).


## 2026-12-24 — Dos capas: relay (Deno) y política (Worker)

- **Capa 1 — `shared/hosts.ts`:** capacidad del relay Deno. Es la barrera contra abuso (nuestra IP pidiendo URLs ajenas) de `/embed`, `/hls` y `/mp4`. **No cubre `/fetch`**, que tiene la allowlist comentada y acepta cualquier URL. Solo lista lo que Deno procesa.
- **Capa 2 — `shared/stream-hosts.ts`:** política del Worker. Decide resolver o mostrar como `externalUrl`; un host `descartado` también sale como enlace externo. No implica capacidad de relay.
- **Invariante** (`tests/lib/relayInvariant.test.ts`): todo CDN de la política reproducible pasa la capa 1.


## 2026-12-24 — Migración de reglas del Worker a stream-hosts

`CHALLENGE_HOSTS_RE` y `VOE_EMBED_RE` salen de `src/lib/hosts.ts` y pasan a `shared/stream-hosts.ts` como `isChallengeHost` e `isVoeEmbed`, con la misma semántica (dominio exacto o subdominio; regex de path para VOE). Consumidores: `fetchHtml.ts`, `extractors.ts` y `tests/deno/pure.test.ts`.

`STREAMWISH_HOSTS_RE` ya no existía en el código; no hubo nada que migrar.

## 2026-12-25 — Allowlists con dominios exactos

- **Decisión:** se elimina `famRe`; el relay y la política del Worker solo aceptan dominios concretos y sus subdominios.
- **Motivo:** `streamwish-loquesea.com` o `streamwish.xyz` los puede registrar cualquiera y pasaban el filtro.
- **Retirados:** `lulu.st`, `sfastwish.com`, `streamaly.com` y `wishfast.top` (en venta o redirigen a webs ajenas), `streamwish.top` y `flaswish.com` (no responden), y los comodines `streamis`, `luluvido`, `owphbf24`, `doodcdn`, `dscdn` y `dood.<tld>`.
- **Coste:** un dominio nuevo se añade a mano. Riesgo principal: `cdn-tnmr`, que rota de TLD y solo tiene `.org` documentado.
- **Excepciones:** el Worker detecta mp4upload, hexload y pixeldrain buscando el dominio dentro de la URL completa, y en Deno las páginas a las que salta VOE pueden estar en cualquier dominio público con https si la ruta es `/e/<código>`.
- **Mixdrop:** mismo criterio (`isMixdropHost`): solo `mixdrop.top`, `mixdrop.co` y `m1xdrop.bz`. Antes pasaban `mixdrop.evil.com` y cualquier host con `m1xdrop`.

## 2026-12-25 — ok.ru pasa a depender de RELAY_ENABLED

`okru` y `okru-cdn` pasan de `desactivado` a `pendiente` y se elimina `OKRU_ENABLED`. Motivo, coste y orden de despliegue en `DECISIONES.md` de la raíz.


## 2026-12-25 — DoramaExpress: servidores por botón, no por host

`extractEmbeds` (`src/sources/doramaexpress.ts`) lee solo los `<button data-yan-act="pick-src">` del reproductor (`data-url` y `data-name`). Se eliminan `HOST_FAMILY_RE` y el escaneo de todo el HTML.

- **Motivo:** en 75 episodios de 38 series, todos los servidores estaban en esos botones, y la regex descartaba VOE, StreamWish (`swishsrv.com`), Streamtape, VK y otros.
- **Coste:** si el sitio cambia el botón, la fuente da 0 streams y deja `[dexpress] sin botones de servidor` en el log. Los hosts sin extractor salen como `externalUrl`.
