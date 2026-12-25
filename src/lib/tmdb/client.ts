import { Env } from "../types";
import { netFetch } from "../http";
import { cacheGet, cacheSet } from "../cache";

// ─── Cliente TMDB ───────────────────────────────────────────────────────────
// Identidad canónica de una serie (id TMDB + tt IMDb + nombres ES/original) y
// catálogo propio del addon. Todo cacheado en KV: una serie es la misma para
// siempre (30 días), las páginas de catálogo cambian a diario (1 h).

export const TMDB_BASE = "https://api.themoviedb.org/3";
export const TMDB_IMG = "https://image.tmdb.org/t/p/w500";
export const TMDB_BACKDROP = "https://image.tmdb.org/t/p/w1280";

export const TTL_SERIES = 30 * 24 * 3600;
/** Negativos (TMDB no tiene ficha): 24 h. Ojo: un fallo de red, timeout o
 *  HTTP ≠ 2xx NO es un negativo y no se cachea (se reintenta). */
export const TTL_MISSING = 24 * 3600;
/** 404 de una ficha por id: 1 h (TMDB puede publicarla o recuperarla). */
export const TTL_NOT_FOUND = 3600;

/** Claves de caché de la búsqueda título→ficha. v2: el v1 guardaba negativos
 *  y fichas decididas con nombres solo es-ES (falsos "no encontrado"). */
export const FIND_KEY_PREFIX = "tmdb:find:v2:";
/** Ficha por id. v2: `names` incluye también alternative_titles. */
const SERIES_KEY_PREFIX = "tmdb:series:v2:";
/** Score mínimo para aceptar un resultado de /search/tv como la misma serie. */
export const TMDB_SCORE_MIN = 0.5;

export type TmdbSeries = {
  tmdbId: number;
  /** id IMDb ("tt…") si TMDB lo conoce; "" cuando no. */
  imdbId: string;
  /** nombre en es-ES (lo que buscan los sitios en español). */
  name: string;
  originalName: string;
  /** variantes para buscar en cada fuente, sin duplicados ni vacíos. */
  names: string[];
  year: string;
  poster: string;
  background: string;
  description: string;
  genres: string[];
  /** Temporadas que conoce TMDB (0 si no se pidió el dato). */
  seasonsCount?: number;
  /** Score del match título→ficha y título contra el que se calculó. */
  matchScore?: number;
  matchTitle?: string;
  /** Cómo se aceptó el match: por score, por resultado único de la búsqueda o
   *  por pista de slug. Las dos últimas se aceptan sin score (ver
   *  `tmdbLookupByTitle`). */
  matchVia?: TmdbMatchVia;
};

export type TmdbMatchVia = "score" | "single" | "slug";

/** "tmdb:1234" (serie) o "tmdb:1234:2:5" (episodio). */
export function isTmdbId(rawId: string): boolean {
  return /^tmdb:\d+/.test(rawId);
}

export function parseTmdbId(
  rawId: string
): { id: number; s: number; e: number } | null {
  const m = rawId.match(/^tmdb:(\d+)(?::(\d+):(\d+))?$/);
  if (!m) return null;
  return {
    id: parseInt(m[1], 10),
    s: m[2] ? parseInt(m[2], 10) : 0,
    e: m[3] ? parseInt(m[3], 10) : 0,
  };
}

export function tmdbKey(env: Env): string {
  return typeof env?.TMDB_KEY === "string" ? env.TMDB_KEY.trim() : "";
}

export async function tmdbSearchTv(
  query: string,
  lang: string,
  key: string
): Promise<any[] | null> {
  const qs = new URLSearchParams({
    query,
    language: lang,
    include_adult: "false",
  });
  const data = await tmdbGet(`/search/tv?${qs.toString()}`, key);
  if (!data) return null;
  return Array.isArray(data.results) ? data.results : [];
}

/** Respuesta de TMDB. `not_found` es solo el 404 (TMDB confirma que no existe);
 *  red, timeout y cualquier otro HTTP son `error` y nunca se cachean. */
export type TmdbResponse =
  | { status: "ok"; data: any }
  | { status: "not_found" }
  | { status: "error" };

export async function tmdbRequest(
  path: string,
  key: string,
  timeoutMs = 8000
): Promise<TmdbResponse> {
  if (!key) return { status: "error" };
  const sep = path.includes("?") ? "&" : "?";
  try {
    const r = await netFetch("tmdb", `${TMDB_BASE}${path}${sep}api_key=${key}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) {
      console.log(`[tmdb] ${path.split("?")[0]} HTTP ${r.status}`);
      return { status: r.status === 404 ? "not_found" : "error" };
    }
    return { status: "ok", data: await r.json() };
  } catch (e) {
    console.log(`[tmdb] ${path.split("?")[0]} falló: ${e}`);
    return { status: "error" };
  }
}

/** Atajo para quien no distingue "no existe" de "ha fallado". */
export async function tmdbGet(
  path: string,
  key: string,
  timeoutMs = 8000
): Promise<any | null> {
  const r = await tmdbRequest(path, key, timeoutMs);
  return r.status === "ok" ? r.data : null;
}

export function toSeries(d: any): TmdbSeries {
  const name = String(d?.name || "").trim();
  const originalName = String(d?.original_name || "").trim();
  const imdbId = String(d?.external_ids?.imdb_id || "").trim();
  const alt = Array.isArray(d?.alternative_titles?.results)
    ? d.alternative_titles.results.map((r: any) =>
        String(r?.title || "").trim()
      )
    : [];
  const names = [...new Set([name, originalName, ...alt].filter(Boolean))];
  return {
    tmdbId: Number(d?.id) || 0,
    imdbId,
    name,
    originalName,
    names,
    year: String(d?.first_air_date || "").slice(0, 4),
    poster: d?.poster_path ? `${TMDB_IMG}${d.poster_path}` : "",
    background: d?.backdrop_path ? `${TMDB_BACKDROP}${d.backdrop_path}` : "",
    description: d?.overview || "",
    genres: Array.isArray(d?.genres)
      ? d.genres.map((g: any) => String(g?.name || "")).filter(Boolean)
      : [],
    seasonsCount: Number(d?.number_of_seasons) || 0,
  };
}

export type TmdbSeriesLookup =
  | { status: "ok"; series: TmdbSeries }
  | { status: "not_found" }
  | { status: "error" };

/** Ficha TMDB por id (con `external_ids` para el tt). Cache: ficha 30 días,
 *  `{missing:true}` 1 h si TMDB responde 404; los demás fallos no se cachean. */
export async function tmdbSeriesLookup(
  id: number,
  env: Env
): Promise<TmdbSeriesLookup> {
  const kv = env?.STREAM_CACHE;
  const ck = `${SERIES_KEY_PREFIX}${id}`;
  if (kv) {
    const cached = (await cacheGet(ck, kv)) as TmdbSeries | null;
    if (cached) {
      return cached.tmdbId
        ? { status: "ok", series: cached }
        : { status: "not_found" };
    }
  }
  const r = await tmdbRequest(
    `/tv/${id}?append_to_response=external_ids,alternative_titles&language=es-ES`,
    tmdbKey(env)
  );
  if (r.status === "not_found") {
    if (kv) await cacheSet(ck, { missing: true }, TTL_NOT_FOUND, kv);
    return r;
  }
  if (r.status === "error") return r;
  const series = toSeries(r.data);
  if (!series.tmdbId) return { status: "error" };
  if (kv) await cacheSet(ck, series, TTL_SERIES, kv);
  return { status: "ok", series };
}

/** Atajo: ficha o null. */
export async function tmdbSeriesById(
  id: number,
  env: Env
): Promise<TmdbSeries | null> {
  const r = await tmdbSeriesLookup(id, env);
  return r.status === "ok" ? r.series : null;
}

export async function tmdbTvDetail(id: number, env: Env): Promise<any | null> {
  const kv = env?.STREAM_CACHE;
  const ck = `tmdb:detail:v1:${id}`;
  if (kv) {
    const cached = (await cacheGet(ck, kv)) as any | null;
    if (cached) return cached;
  }
  const d = await tmdbGet(`/tv/${id}?language=es-ES`, tmdbKey(env));
  if (!d) return null;
  if (kv) await cacheSet(ck, d, 7 * 24 * 3600, kv);
  return d;
}

/** Temporada completa (episodios en es-ES). Cache 7 días. `null` si la petición
 *  falló; `[]` si TMDB respondió sin episodios o con 404. */
export async function tmdbSeason(
  id: number,
  season: number,
  env: Env
): Promise<any[] | null> {
  const kv = env?.STREAM_CACHE;
  const ck = `tmdb:season:v1:${id}:${season}`;
  if (kv) {
    const cached = (await cacheGet(ck, kv)) as any[] | null;
    if (cached) return cached;
  }
  const r = await tmdbRequest(
    `/tv/${id}/season/${season}?language=es-ES`,
    tmdbKey(env)
  );
  if (r.status === "error") return null;
  const data = r.status === "ok" ? r.data : null;
  const eps: any[] = Array.isArray(data?.episodes) ? data.episodes : [];
  if (kv && eps.length) await cacheSet(ck, eps, 7 * 24 * 3600, kv);
  return eps;
}
