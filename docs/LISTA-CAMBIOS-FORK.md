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

### D. DoramaExpress (nueva fuente) — INCORPORADO en `feat/doramaexpress` (fuente propia sobre SourceBase, prefijo `dexpress:`; los commits del fork no se portaron tal cual)
1. `d4adaa2c`: añadir la fuente DoramaExpress (`src/sources/doramaexpress.ts`).
2. `56345185`: registrarla en el fan-out activo (`registry.ts`).
3. `a85ee9ee`: exponer sus IDs en el manifest.
4. `27b1fe11`: ruta de catálogo `/serie/` en singular.
5. `c9e95e0f`: normalizar URLs escapadas antes de escanear el HTML.
6. `3ed03044`: leer URLs escapadas de los scripts del player.
7. `c9591054`: parsear los botones del player y los 7 hosts.
8. `9900e8db`: permitir sus hosts de embed en el resolver del Worker.
9. `adcaa225`: rutear los alias Earnvid y Filemoon por el resolver genérico.
10. `e57f6f95`: permitir los alias del player en el proxy de media.
11. `e9736a20`: priorizar el matching de series y evitar búsquedas TMDB redundantes.

### E. Extractores
12. `9f8fcc50` y `0ea9430a`: decodificar URLs escapadas y corregir las regex del extractor.
13. `7679eb82` y `0651f50a`: decodificar entidades HTML en las URLs de media.
14. `1feb112f` y `fea80263`: extraer URLs de media desde el script del player y las etiquetas OpenGraph.
15. `7a021eba`: corregir el matcher de ok.ru en el proxy de embeds.
16. `0a34cf40` y `1bf8e68d`: test de URLs HLS de ok.ru escapadas (con su fixture corregido).
17. `04d63f00`, `28bc0096` y `c7e13832`: parsear los arrays `sources` de Uqload, con test de formato objeto.
18. `6b21b11d`: test de arrays de sources JWPlayer en Uqload.
19. `1c7c2db6` y `1f1004ee`: extraer la configuración empaquetada de StreamWish tras los fallbacks.
20. `f8c1a961` y `c6d4d125`: aceptar páginas de embed cortas que contengan la configuración del player.

### F. Familia Dood
21. `022d90df`: reconocer playmogo y do7go como mirrors de Dood.
22. `31dd14da`: resolver `pass_md5` a través del proxy MP4 con Range.
23. `cc6daf9d`: restringir el relay MP4 a hosts Dood conocidos.

### G. OneTouch y Pandrama
24. `8c65a684`: relay MP4 de OneTouch con referer y Range.
25. `a3238041` y `6e2b8e3f`: relay de segmentos y playlists HLS de OneTouch con referer del proveedor.
26. `ef658c9d`: proxy de MP4Upload en Pandrama con referer del embed y Range.
27. `b94be676`: usar la página real del episodio de Pandrama como referer HLS.
28. `f115b3a8` y `b24146d7`: relay HLS de Pandrama y fallback Worker para sus StreamWish.
29. `671bf817`: permitir los referers de OneTouch y Pandrama.

### H. Relays HLS y MP4
30. `fdbb84b1` y `a5444017`: mejorar la reescritura HLS y corregir el escape de playlists.
31. `cd94ff7b`, `62021933`, `cc58f793`, `4b3c98fd`: corregir la reescritura de URIs y el matching de rutas del relay HLS.
32. `dea6d49c`: resolver rutas relativas de HLS contra la URL de playlist redirigida.
33. `7d4b94c9` y `4197ff90`: pasar headers del request al proxy de segmentos y tiparlos para el Range.
34. `4388e5e3`: preservar los rangos de segmentos HLS.
35. `bcb7dddd` y `6d19636b`: rechazar playlists HLS malformadas o solo imágenes, y validar el formato de media antes de anunciarlo a Stremio.
36. `9abb4161`: probar cada stream y validar bytes HLS o MP4 reales.
37. `dfd61edc`: devolver solo media extraída, nunca embeds que requieran navegador.
38. `a528874e` y `703bb131`: reintentar playlists y segmentos con headers de Chrome.
39. `09ffc278`: reintentar CDN bloqueados con el Referer de la raíz del sitio.
40. `7531a8b3`, `7508a081`, `d6c0889a`, `1672b0de`: relay MP4 de KissKH con headers del proveedor y Range.
41. `bcb5ce19`: relay de MP4 directos de proveedores por el Worker.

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
