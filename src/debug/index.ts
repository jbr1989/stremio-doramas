import { Env } from "../lib/types";
import { tmdbKey as tmdbKeyFromEnv } from "../lib/tmdb/client";
import { debugAll, debugExtract } from "./check";
import { debugExtractor } from "./extractor";
import { debugHost, debugRender } from "./network";
import { debugStatus } from "./status";
import {
  catalogAll,
  catalogAllTmdb,
  catalogAllTmdbResult,
} from "./catalogs";

/** Paths de debug que resuelve handleDebug(). Cada tipo vive en su módulo:
 *  ./status (/debug), ./check (/debug-extract + /debug-all), ./extractor (/debug-extractor),
 *  ./network (/debug-render + /debug-host). */
const DEBUG_PATHS = new Set([
  "/debug",
  "/debug-extract",
  "/debug-all",
  "/debug-render",
  "/debug-host",
  "/debug-extractor",
  "/catalog-all",
  "/catalog-all-tmdb",
  "/catalog-all-tmdb-result",
]);

export function isDebugPath(path: string): boolean {
  return DEBUG_PATHS.has(path);
}

/** Router de todas las rutas de debug. Devuelve la Response de la ruta, o
 *  null si `path` no es una ruta de debug (el caller sigue con las demás). */
export async function handleDebug(
  url: URL,
  path: string,
  env: Env
): Promise<Response | null> {
  if (!isDebugPath(path)) return null;
  const tmdbKey = tmdbKeyFromEnv(env);

  if (path === "/debug") return debugStatus(url, env);
  if (path === "/debug-extract") return debugExtract(url, env);
  if (path === "/debug-all") return debugAll(url, env, tmdbKey);
  if (path === "/debug-extractor") return debugExtractor(url, env);
  if (path === "/debug-render") return debugRender(url, env);
  if (path === "/debug-host") return debugHost(url);
  if (path === "/catalog-all") return catalogAll(url, env);
  if (path === "/catalog-all-tmdb") return catalogAllTmdb(url, env);
  if (path === "/catalog-all-tmdb-result")
    return catalogAllTmdbResult(url, env);

  return null;
}
