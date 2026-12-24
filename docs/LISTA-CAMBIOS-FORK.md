# Lista de cambios del fork a incorporar

## Comparación realizada

| Concepto | Valor |
|---|---|
| Fork comparado | `yanastoya8-art/stremio-doramas-s`, rama `main` |
| **Commit HEAD del fork comparado (hasta)** | `671bf817643c045152c811dd821cb2558cd42d0e` (`671bf817`, "Allow OneTouch and Pandrama Referers and fix Lulu host matching", 2026-12-23 23:56 UTC) |
| Punto de bifurcación | `bdf4a304b77288214ebd1ca66c1abce783ab9174` ("fix: correct FETCH_PROXY_URL configuration for local development") |
| Nuestro HEAD de referencia | `d4475ff0bb9c56d01558e68f3a7f728ab5d07a1e` (rama `main` local, C:\PROYECTOS\stremio-doramas) |
| Commits del fork desde la bifurcación | 242 |
| Commits nuestros que el fork no tiene | 18 |

Todo lo de esta lista se refiere a los commits del fork **hasta `671bf817`** inclusive. El fork tiene commits posteriores (ver sección de pendientes); no están incluidos aquí.

Base del proyecto: nuestro `main`. Solo se incorporan los cambios válidos; no hay merge del fork.

## Lista de cambios

### C. Página de instalación y URL pública
42. `7de1fe67`: página web de instalación con el manifest copiable.
43. `7d14d24f`: validar la página de instalación.
44. `3cf460ed` y `71fdcd71`: configuración de URL pública del Worker, adaptada a `denoBase`.
45. Normalización de la URL base, como un solo cambio: `76901902`, `9ecc8039`, `0b26466e`, `95d5194e`, `3f66eb43`, `3221a601`.

## Pendientes: commits del fork posteriores a 671bf817 (no revisados)

Estos 16 commits aparecieron después de la comparación. Hay que revisarlos antes de incorporarlos:

- `8c65a684` Relay OneTouch MP4 with Referer and range support (ya incluido arriba como 24; se repite aquí porque figura en el listado del compare)
- `06697955` Relay Pandrama MP4 and avoid treating Shaka as HLS
- `c58451fa` Permit OneTouch and Pandrama provider Referers
- `a52c97a8` Correct Pandrama MP4 URL matching
- `23c2e2cb` Recognize Lulu dot-st mirrors in Worker resolver (relacionado con la decisión 2 de luluvid/Lulu)
- `f756aa00` Parse Uqload source objects using declared media type
- `cf7bab4e` Test Uqload typed media URLs without file extensions
- `bb1deac7` Fix Lulu dot-st hostname matching
- `b95471f5` Correct Pandrama HLS and MP4 route regexes
- `f56f4a9a` Correct Pandrama HLS URL matcher
- `cc70be91` Correct Pandrama MP4 relay matcher
- `1e0a20d9` Correct OneTouch MP4 relay matcher
- `98cc9624` Fix Lulu dot-st hostname matching
- `8a9be9fd` Fix Pandrama worker base URL trim expression
- `a9ea4b78` Remove duplicated OneTouch source tail
- `24e9fde7` Prefer HLS source in mixed Uqload source arrays

## Excluidos (no se incorporan)
- A. Ruido de caché y versiones (`Invalidate`, `Update stream cache tests`, `Release … 1.19.x`, `Trigger deploy`).
- B. Workflows de GitHub Actions y deploy desde Actions (choca con un solo deployer).
- J. Byse y luluvid (quitamos Byse y lulustream a propósito).
- L. Smoke tests y diagnósticos temporales.

## Decisiones que condicionan la lista
1. StreamWish/Lulu: relay por Deno primero; el Worker solo como fallback. Afecta a 28–41.
2. luluvid: no se añade por ahora.
3. Filas de fuentes vacías: se mantienen (`sourceRows`). El fork las quita (`bf0612a1`, `7d7f2e9b`), y no se incorpora.
4. Smoke test post-deploy: no se porta.
