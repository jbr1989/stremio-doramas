import { Env } from "./lib/types";
import { makeStreamDeduper } from "./lib/utils";
import { SOURCES, SourceDef, sourceByPrefix } from "./registry";
import { getAllAlldoramasCatalog } from "./alldoramas";
import { getMetaFromImdb, isImdbId, parseImdbId } from "./lib/imdb";
import { getTmdbCatalog, getTmdbMeta } from "./lib/tmdbCatalog";
import { isTmdbId } from "./lib/tmdb";
import {
  parseSeasonEpisode,
  resolveIdentity,
} from "./lib/seriesIdentity";
import { resolveEpisodeIds } from "./lib/seriesMatch";

// ---------------------------------------------------------------------------
// Camada de dispatch entre el router HTTP y las fuentes: dado un catalogId o
// un id de stream (con prefijo p.ej. `dflix:`), determinar la(s) fuente(s)
// que corresponden y delegar en ellas. getCatalog/getMeta resuelven a UNA
// fuente; getStreams hace fan-out a TODAS las fuentes para reunir el máximo
// de opciones de cada episodio.
// ---------------------------------------------------------------------------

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

/** Estado de una fuente en el fan-out de streams: cuántos streams devolvió
 *  (antes del dedupe — una fuente cuyos streams eran todos duplicados SÍ dio
 *  resultados) y si la promesa resolvió. Con esto el route puede explicar al
 *  usuario qué sitios se quedaron sin nada. */
export type SourceStreamStatus = {
  prefix: string;
  label: string;
  siteUrl: string;
  count: number;
  ok: boolean;
};

/** Tope del fan-out completo. El Worker tiene 30 s de muro y la fase de
 *  identidad ya gasta hasta 8-10 s: una fuente colgada no puede comerse la
 *  respuesta (antes `allSettled` esperaba para siempre). */
const FANOUT_BUDGET_MS = 18000;

/** Resuelve con `null` si la promesa no termina a tiempo (el cliente la ve
 *  como "⚠️ Error o timeout" en las filas del final). */
function withBudget<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p,
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), ms);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export async function getStreams(rawId: string, env: Env) {
  // Identidad canónica de la serie (tt/tmdb + nombres ES y original). Es el
  // pivote del fan-out: cada fuente busca la serie con SU buscador usando
  // esos nombres, en vez de reutilizar el slug de origen (que solo coincide
  // cuando los títulos están en el mismo idioma).
  const identity = await resolveIdentity(rawId, env);
  const sxe = parseSeasonEpisode(rawId);

  // Slug canónico compartido: fallback para las fuentes que no resuelvan
  // (la tabla registry soporta toEpSlug async, p.ej. pandrama vía KV).
  const def = sourceByPrefix(rawId.split(":")[0]);
  let epSlug = "";
  if (def) {
    epSlug = (await def.toEpSlug(rawId, env)) || "";
  }

  // Resolución por fuente ANTES del fan-out; la de origen se salta porque su
  // id ya es el correcto. Presupuesto y concurrencia dentro de seriesMatch.
  const originPrefix = rawId.split(":")[0];
  const resolved = identity
    ? await resolveEpisodeIds(
        identity,
        sxe,
        env,
        new Set([originPrefix]),
        // Sin slug canónico de respaldo (ids `tmdb:`) no hay segunda
        // oportunidad: se le da algo más de presupuesto a la resolución.
        epSlug ? 8000 : 10000
      )
    : new Map<string, string>();

  // Cada tarea conserva su fuente: sin esa atribución no se puede decir qué
  // sitio devolvió cero (el fan-out sigue siendo a TODAS las fuentes).
  const tasks: { src: SourceDef; p: Promise<{ streams: any[] }> }[] = [];

  for (const s of SOURCES) {
    let id = "";
    if (rawId.startsWith(`${s.prefix}:`)) id = rawId;
    else if (resolved.get(s.prefix)) id = resolved.get(s.prefix)!;
    else if (epSlug) id = s.buildId(epSlug);
    if (!id) continue;
    tasks.push({ src: s, p: s.getStreams(id, env) });
  }

  const results = await Promise.allSettled(
    tasks.map((t) => withBudget(t.p, FANOUT_BUDGET_MS))
  );
  const { add, streams } = makeStreamDeduper();
  const sources: SourceStreamStatus[] = [];

  results.forEach((res, i) => {
    const { src } = tasks[i];
    const list =
      res.status === "fulfilled" && Array.isArray(res.value?.streams)
        ? res.value.streams
        : [];
    for (const st of list) add(st);
    sources.push({
      prefix: src.prefix,
      label: src.label,
      siteUrl: src.siteUrl,
      count: list.length,
      ok: res.status === "fulfilled" && res.value != null,
    });
  });

  return { streams, sources };
}

/** Filas informativas del final de la lista de streams: una por fuente
 *  consultada que no devolvió ni un stream.
 *
 *  Stremio exige una fuente válida en cada stream (stremio-core deserializa
 *  StreamSource con un enum untagged: url / externalUrl / infoHash / ytId):
 *  un objeto sin ninguna de ellas invalida la lista ENTERA, así que la fila
 *  lleva `externalUrl` a la web del sitio. Solo `title`, nunca también
 *  `description`: son alias serde y un objeto con ambos también rompe el
 *  parseo (ver CLAUDE.md). */
export function sourceRows(sources: SourceStreamStatus[]) {
  return sources
    .filter((s) => s.count === 0)
    .map((s) => ({
      name: s.label,
      title: s.ok ? "❌ No devuelve nada" : "⚠️ Error o timeout",
      externalUrl: s.siteUrl,
    }));
}
