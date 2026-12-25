import { Env } from "../types";
import { cacheGet, cacheSet } from "../cache";
import { mapLimit } from "../streams";
import { getAllAlldoramasCatalog } from "../../services/alldoramas";
import {
  TMDB_BACKDROP,
  TMDB_IMG,
  parseTmdbId,
  tmdbCachedByTitle,
  tmdbLookupByTitle,
  tmdbMatchAccepted,
  tmdbMetaTitle,
  tmdbSeason,
  tmdbSlugHint,
  tmdbTvDetail,
  type TmdbMatchVia,
  type TmdbSeries,
} from "./index";

// ─── Catálogo "Doramas (TMDB)" ──────────────────────────────────────────────
// El listado sale de las NOVEDADES DE LAS FUENTES (el mismo fan-out y la misma
// ventana de paginación que «Todos los Doramas»), no de TMDB: así todo lo que
// se muestra existe en algún sitio. Cada título se convierte a su ficha TMDB
// (`tmdb:{id}`) buscándolo por nombre; lo que no tiene ficha, o cuyo match es
// débil, se descarta.
//
// Presupuesto: solo las búsquedas de RED cuentan (los aciertos de KV son
// gratis), así la primera visita mapea ~40 títulos, la segunda los siguientes
// y a la tercera la página está completa.

const LOOKUP_BUDGET = 40;
const MAP_CONCURRENCY = 8;

export type TmdbLookupBudget = {
  /** Búsquedas de red restantes (los aciertos de KV no gastan). */
  left: number;
  /** Búsquedas de red realizadas en esta petición. */
  lookups: number;
  /** Aciertos servidos desde KV (ficha o negativo). */
  cacheHits: number;
  /** Epoch ms tras el cual no se lanza ninguna búsqueda de red más. */
  deadline?: number;
};

export type TmdbMetaMatch =
  | {
      status: "ok";
      series: TmdbSeries;
      score: number;
      via: TmdbMatchVia;
      title: string;
      year: string;
    }
  | { status: "not_found"; title: string; year: string }
  | { status: "pending"; title: string; year: string };

/** Resuelve el id TMDB de un meta de fuente. Orden: caché KV (ficha o
 *  `{missing}` de 24 h) → búsqueda de red si queda presupuesto/tiempo.
 *  El score ya viene decidido con TODOS los nombres de la ficha (en-US,
 *  es-ES, original, alternative_titles) y guardado en la caché; un fallo
 *  temporal de TMDB devuelve "pending" y no se cachea. */
export async function resolveTmdbMeta(
  meta: any,
  env: Env,
  budget: TmdbLookupBudget
): Promise<TmdbMetaMatch> {
  const { title, year } = tmdbMetaTitle(meta);
  if (!title) return { status: "not_found", title, year };

  const cached = await tmdbCachedByTitle(title, year, env);
  if (cached === "missing") {
    budget.cacheHits++;
    return { status: "not_found", title, year };
  }
  if (cached) {
    budget.cacheHits++;
    const score = cached.matchScore || 0;
    if (!tmdbMatchAccepted(cached, score)) {
      return { status: "not_found", title, year };
    }
    return {
      status: "ok",
      series: cached,
      score,
      via: cached.matchVia || "score",
      title,
      year,
    };
  }

  if (
    budget.left <= 0 ||
    (budget.deadline != null && Date.now() >= budget.deadline)
  ) {
    return { status: "pending", title, year };
  }
  budget.left--;
  budget.lookups++;
  const res = await tmdbLookupByTitle(
    title,
    year,
    env,
    tmdbSlugHint(String(meta?.id || ""))
  );
  if (res.status === "error") return { status: "pending", title, year };
  if (res.status === "missing") return { status: "not_found", title, year };
  if (!tmdbMatchAccepted(res.series, res.score)) {
    return { status: "not_found", title, year };
  }
  return {
    status: "ok",
    series: res.series,
    score: res.score,
    via: res.via,
    title,
    year,
  };
}

/** Convierte las novedades de las fuentes en items `tmdb:{id}`. */
async function mapMetasToTmdb(metas: any[], env: Env): Promise<any[]> {
  const budget: TmdbLookupBudget = {
    left: LOOKUP_BUDGET,
    lookups: 0,
    cacheHits: 0,
  };
  const seen = new Set<string>();
  const mapped = await mapLimit(metas, MAP_CONCURRENCY, async (m: any) => {
    const r = await resolveTmdbMeta(m, env, budget);
    if (r.status !== "ok") return null;
    const series = r.series;
    const id = `tmdb:${series.tmdbId}`;
    if (seen.has(id)) return null;
    seen.add(id);
    return {
      id,
      type: "series",
      name: series.name || m.name,
      poster: series.poster || m.poster || "",
      posterShape: "poster",
      description: series.description || m.description || "",
      releaseInfo: series.year || m.releaseInfo || "",
    };
  });
  return mapped.filter(Boolean);
}

export async function getTmdbCatalog(
  extra: Record<string, string>,
  env?: Env
): Promise<{ metas: any[] }> {
  if (!env) return { metas: [] };
  if (!(env.TMDB_KEY || "").trim()) {
    console.log(
      "[tmdb] TMDB_KEY vacía: el catálogo 'Doramas (TMDB)' no puede listar (configura la clave en .dev.vars / dashboard)"
    );
    return { metas: [] };
  }
  const base = await getAllAlldoramasCatalog(extra, env);
  return { metas: await mapMetasToTmdb(base?.metas || [], env) };
}

/** /meta/series/tmdb:{id} — ficha es-ES con todos los episodios. */
export async function getTmdbMeta(rawId: string, env: Env): Promise<any> {
  const p = parseTmdbId(rawId);
  if (!p) return { meta: null };
  if (!(env.TMDB_KEY || "").trim()) {
    console.log("[tmdb] TMDB_KEY vacía: meta 'tmdb:' no disponible");
    return { meta: null };
  }
  const kv = env?.STREAM_CACHE;
  const ck = `tmdb:meta:v1:${p.id}`;
  if (kv) {
    const cached = (await cacheGet(ck, kv)) as any | null;
    if (cached) return cached;
  }

  const d = await tmdbTvDetail(p.id, env);
  if (!d) return { meta: null };

  const seasons = (Array.isArray(d.seasons) ? d.seasons : [])
    .filter((s: any) => Number(s.season_number) > 0)
    .slice(0, 12);
  const videos: any[] = [];
  let incomplete = false;
  for (const sn of seasons) {
    const n = Number(sn.season_number);
    const eps = await tmdbSeason(p.id, n, env);
    if (!eps) {
      incomplete = true;
      continue;
    }
    for (const ep of eps) {
      const e = Number(ep.episode_number);
      if (!e) continue;
      videos.push({
        id: `tmdb:${p.id}:${n}:${e}`,
        name: ep.name || `Episodio ${e}`,
        season: n,
        episode: e,
        released: ep.air_date || undefined,
        overview: ep.overview || undefined,
        thumbnail: ep.still_path ? `${TMDB_IMG}${ep.still_path}` : undefined,
      });
    }
  }

  const meta = {
    id: `tmdb:${p.id}`,
    type: "series",
    name: d.name || d.original_name || "",
    poster: d.poster_path ? `${TMDB_IMG}${d.poster_path}` : "",
    background: d.backdrop_path ? `${TMDB_BACKDROP}${d.backdrop_path}` : "",
    description: d.overview || "",
    releaseInfo: String(d.first_air_date || "").slice(0, 4),
    genres: (Array.isArray(d.genres) ? d.genres : [])
      .map((g: any) => String(g?.name || ""))
      .filter(Boolean),
    videos,
  };
  const out = { meta };
  // Falta alguna temporada por un fallo: no se guarda 7 días (metaRoute la
  // cachea 10 min y se reintenta).
  if (incomplete) return { ...out, incomplete };
  if (kv && meta.name) await cacheSet(ck, out, 7 * 24 * 3600, kv);
  return out;
}