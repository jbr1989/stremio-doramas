import { Env } from "../lib/types";
import { SOURCES } from "../registry";
import { getAllAlldoramasCatalog } from "./alldoramas";
import { getTmdbCatalog } from "../lib/tmdb/catalog";

// Dispatch de catálogo: consolidado, TMDB o catálogo de una fuente.
export async function getCatalog(
  catalogId: string,
  extra: Record<string, string>,
  env?: Env
) {
  if (catalogId.startsWith("alldoramas"))
    return getAllAlldoramasCatalog(extra, env);
  // Catálogo propio de TMDB ("Doramas (TMDB)"): ids "tmdb:{id}".
  if (catalogId === "tmdb-doramas") return getTmdbCatalog(extra, env);
  // El match exige límite de id (igualdad o "catalogId-"): un startsWith a
  // secas hacía que "kisskhorg-directory" cayera en la fuente "kisskh"
  // (kisskh.co) por ser prefijo, no en "kisskhorg" (kisskh.org).
  const def = SOURCES.find(
    (s) => catalogId === s.catalogId || catalogId.startsWith(`${s.catalogId}-`)
  );
  // Un catalogId desconocido responde vacío en vez de recaer en otra fuente:
  // el fallback anterior (dflix) devolvía catálogo para id cualquiera y
  // catalogRoute cacheaba cada clave nueva → escrituras KV ilimitadas.
  return def ? def.getCatalog(extra, env) : { metas: [] };
}

