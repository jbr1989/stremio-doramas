import { Env } from "../lib/types";
import { sourceByPrefix } from "../registry";
import { getMetaFromImdb, isImdbId, parseImdbId } from "../lib/identity/imdb";
import { getTmdbMeta } from "../lib/tmdb/catalog";
import { isTmdbId } from "../lib/tmdb";

// Dispatch de meta: TMDB, IMDb o la fuente del prefijo del id.
export async function getMeta(id: string, tmdbKey: string, env?: Env) {
  // Catálogo propio de TMDB: ficha es-ES con todos los episodios.
  if (env && isTmdbId(id)) return getTmdbMeta(id, env);
  // Ids IMDb ("tt…" o "tt:s:e"): meta ligera desde TMDB con videos "tt:s:e",
  // para que Stremio pida stream por episodio con temporada y número.
  if (env && isImdbId(id)) {
    const ref = parseImdbId(id)!;
    return getMetaFromImdb(ref, tmdbKey, env);
  }
  const def = sourceByPrefix(id.split(":")[0]);
  return def ? def.getMeta(id, tmdbKey, env) : { meta: null };
}
