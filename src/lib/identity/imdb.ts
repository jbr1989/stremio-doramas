import { Env } from "../types";
import { netFetch } from "../http";
import { cacheGet, cacheSet } from "../cache";

// ---------------------------------------------------------------------------
// Capa IMDb: traduce ids de Stremio con prefijo "tt" (IMDb) a ids internos de
// las fuentes. Dos traducciones encadenadas, cada una cacheada en KV:
//
//   tt0385326  --TMDB find-->  nombre de la serie ("Hana Yori Dango")
//              --search en las fuentes--> id de serie interno ("kplay:slug-…")
//
// El consumidor llama a resolveImdb() para `{ imdb, title }` y a
// imdbToInternal() para obtener el id de EPISODIO "dlat:slug-sxe" que se
// entregará al fan-out de resolve.getStreams (que reúne streams de TODAS las
// fuentes, como con cualquier id interno).
// ---------------------------------------------------------------------------

/** Ids de IMDb de Stremio: "tt…" puro (meta / stream sin episodio) o
 *  "tt…:s:e" (stream de un episodio; Stremio lo envía cuando la meta declara
 *  videos con ese id, como hace Torrentio). Sin s/e se asume 1x1. */
export type ImdbRef = { imdbId: string; season: number; episode: number };

const IMDB_RE = /^(tt\d{6,})(?::(\d+))?(?::(\d+))?$/;

export function parseImdbId(rawId: string): ImdbRef | null {
  const m = rawId.match(IMDB_RE);
  if (!m) return null;
  return {
    imdbId: m[1],
    season: m[2] ? parseInt(m[2], 10) : 1,
    episode: m[3] ? parseInt(m[3], 10) : 1,
  };
}

export function isImdbId(rawId: string): boolean {
  return IMDB_RE.test(rawId);
}

// ─── TMDB: tt → título ──────────────────────────────────────────────────────

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG = "https://image.tmdb.org/t/p/w500";
const IMDB_INFO_TTL = 30 * 24 * 3600; // 30 días: un tt siempre será la misma serie
const IMDB_NEG_TTL = 24 * 3600; // ausencia confirmada: puede añadirse a TMDB después
const IMDB_DEGRADED_TTL = 3600; // ficha incompleta porque TMDB falló: reintentar pronto

export type ImdbSeriesInfo = {
  imdbId: string;
  /** id TMDB (para la meta: detalles + lista de temporadas); 0 = fallback
   *  Cinemeta (sin detalles TMDB) */
  tmdbId: number;
  name: string;
  originalName: string;
  /** nombres alternativos de TMDB (incluye el título inglés que usan los sitios). */
  names?: string[];
  poster: string;
  background: string;
  description: string;
  year: string;
  /** videos del fallback Cinemeta: episodes con "tt:s:e" reasignados */
  cinemetaVideos?: { id: string; name: string; season: number; episode: number }[];
};

/** `failed`: alguna consulta falló (red o HTTP), así que `info: null` no
 *  prueba que la serie no exista y una ficha es provisional (de Cinemeta, o
 *  de TMDB sin alguno de sus detalles). */
export type ImdbLookup = { info: ImdbSeriesInfo | null; failed: boolean };

/** find/{tt}?external_source=imdb_id → ficha TMDB de la serie.
 *  Solo series (tv_results): los streams de este addon son de doramas/series.
 *  Fallback sin TMDB_KEY: el nombre sale de Cinemeta (API pública de Stremio,
 *  mismo upstream que las fichas nativas) — la búsqueda en las fuentes solo
 *  necesita el título, y la meta minimal se arma con lo que devuelva. */
export async function fetchImdbSeries(
  imdbId: string,
  tmdbKey: string
): Promise<ImdbLookup> {
  let failed = false;
  if (tmdbKey) {
    try {
      const find = await netFetch(
        "tmdb",
        `${TMDB_BASE}/find/${imdbId}?api_key=${tmdbKey}&external_source=imdb_id&language=es-ES`,
        { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000) }
      );
      if (!find.ok) throw new Error(`tmdb find HTTP ${find.status}`);
      const data: any = await find.json();
      const hit = data.tv_results?.[0];
      if (!hit?.id) return await fetchCinemetaSeries(imdbId);

      const [details, detailsEn]: [any, any] = await Promise.all([
        netFetch(
          "tmdb",
          `${TMDB_BASE}/tv/${hit.id}?api_key=${tmdbKey}&language=es-ES&append_to_response=alternative_titles`,
          { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000) }
        ).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        // El nombre en inglés (el que usan los sitios) solo sale con en-US:
        // en es-ES TMDB devuelve el título doblado/coreano y alternative_titles
        // no siempre incluye el inglés.
        netFetch(
          "tmdb",
          `${TMDB_BASE}/tv/${hit.id}?api_key=${tmdbKey}&language=en-US`,
          { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000) }
        ).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      const d: any = details;
      const name = (d?.name || hit.name || "").trim();
      const originalName = (d?.original_name || hit.original_name || "").trim();
      const enName = String(detailsEn?.name || "").trim();
      const alt = Array.isArray(d?.alternative_titles?.results)
        ? d.alternative_titles.results
            .map((r: any) => String(r?.title || "").trim())
            .filter(Boolean)
        : [];
      const names = [...new Set([enName, name, originalName, ...alt].filter(Boolean))];

      const info: ImdbSeriesInfo = {
        imdbId,
        tmdbId: hit.id,
        name,
        originalName,
        names,
        poster: hit.poster_path
          ? `${TMDB_IMG}${hit.poster_path}`
          : d?.poster_path
          ? `${TMDB_IMG}${d.poster_path}`
          : "",
        background: d?.backdrop_path
          ? `https://image.tmdb.org/t/p/w1280${d.backdrop_path}`
          : "",
        description: d?.overview || "",
        year: (d?.first_air_date || hit.first_air_date || "").slice(0, 4),
      };
      return { info, failed: !details || !detailsEn };
    } catch (e) {
      failed = true;
      console.log(`[imdb] TMDB falló (${e}), fallback Cinemeta: ${imdbId}`);
    }
  }

  const cinemeta = await fetchCinemetaSeries(imdbId);
  return { info: cinemeta.info, failed: failed || cinemeta.failed };
}

/** Fallback Cinemeta: nombre (+name) y poster; tmdbId=0 (sin detalles
 *  TMDB → meta ligera sin episode_count reales). Si no tiene la serie responde
 *  200 `{}`, así que un no-ok es siempre un fallo. */
async function fetchCinemetaSeries(imdbId: string): Promise<ImdbLookup> {
  try {
    const r = await netFetch(
      "cinemeta",
      `https://v3-cinemeta.strem.io/meta/series/${encodeURIComponent(imdbId)}.json`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) }
    );
    if (!r.ok) throw new Error(`cinemeta HTTP ${r.status}`);
    const m: any = await r.json();
    const meta = m.meta || {};
    if (!meta.name) return { info: null, failed: false };
    const info: ImdbSeriesInfo = {
      imdbId,
      tmdbId: 0,
      name: String(meta.name).trim(),
      originalName: String(meta.originalName || meta.name).trim(),
      poster: (meta.poster || "").replace(/^http:/, "https:"),
      background: meta.background || "",
      description: meta.description || "",
      year: String(meta.releaseInfo || "").split(/[-–]/)[0].trim(),
      cinemetaVideos: (meta.videos || [])
        .filter((v: any) => v.season > 0 && v.episode > 0)
        .map((v: any) => ({
          id: `${imdbId}:${v.season}:${v.episode}`,
          name: v.name || `${meta.name} · Episodio ${v.episode}`,
          season: v.season,
          episode: v.episode,
        })),
    };
    return { info, failed: false };
  } catch (e) {
    console.log(`[imdb] Cinemeta falló (${e}): ${imdbId}`);
    return { info: null, failed: true };
  }
}

/** Ficha IMDb → nombre, con caché KV `imdb:v4:{tt}` y caché negativa
 *  explícita (`name` vacío = el tt no es una serie conocida). La negativa solo
 *  se escribe con ausencia confirmada; tras un fallo se reintenta. */
export async function getImdbSeries(
  imdbId: string,
  tmdbKey: string,
  env: Env
): Promise<ImdbSeriesInfo | null> {
  const key = `imdb:v4:${imdbId}`;
  const cached = (await cacheGet(key, env.STREAM_CACHE)) as ImdbSeriesInfo | null;
  if (cached) return cached.name ? cached : null;
  const { info, failed } = await fetchImdbSeries(imdbId, tmdbKey);
  if (!info && failed) return null;
  if (env.STREAM_CACHE)
    await cacheSet(
      key,
      info ?? { imdbId, tmdbId: 0, name: "", originalName: "", poster: "", background: "", description: "", year: "" },
      !info ? IMDB_NEG_TTL : failed ? IMDB_DEGRADED_TTL : IMDB_INFO_TTL,
      env.STREAM_CACHE
    );
  return info;
}

// ─── meta mínima desde TMDB ─────────────────────────────────────────────────

/** Meta ligera por tt: ficha TMDB + videos "tt:s:e" por temporada (con
 *  episode_count de TMDB). Sin afinar con data de las fuentes: la ficha
 *  completa de la fuente interna sigue disponible con su id propio. */
export async function getMetaFromImdb(
  ref: ImdbRef,
  tmdbKey: string,
  env: Env
): Promise<{ meta: any }> {
  const series = await getImdbSeries(ref.imdbId, tmdbKey, env);
  if (!series) return { meta: null };
  const kv = env.STREAM_CACHE;
  const videosKey = `imdb:v1eps:${series.imdbId}`;
  let videos = (await cacheGet(videosKey, kv)) as any[] | null;

  if (!videos && series.cinemetaVideos?.length) {
    // Fallback Cinemeta: lista de episodios ya viene con temporada/número
    videos = series.cinemetaVideos;
    if (kv) await cacheSet(videosKey, videos, IMDB_INFO_TTL, kv);
  }

  if (!videos) {
    try {
      const details = await netFetch(
        "tmdb",
        `${TMDB_BASE}/tv/${series.tmdbId}?api_key=${tmdbKey}&language=es-ES`,
        { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000) }
      );
      if (!details.ok) return { meta: null };
      const d: any = await details.json();
      videos = (d.seasons || [])
        .filter((s: any) => (s.season_number || 0) > 0 && (s.episode_count || 0) > 0)
        .flatMap((s: any) =>
          Array.from({ length: s.episode_count }, (_, i) => ({
            id: `${series.imdbId}:${s.season_number}:${i + 1}`,
            name: `${s.name || `Temporada ${s.season_number}`} · Episodio ${i + 1}`,
            season: s.season_number,
            episode: i + 1,
          }))
        );
      if (kv) await cacheSet(videosKey, videos, IMDB_INFO_TTL, kv);
    } catch {
      return { meta: null };
    }
  }

  return {
    meta: {
      id: series.imdbId,
      type: "series",
      name: series.name || series.originalName,
      originalName: series.originalName,
      poster: series.poster,
      background: series.background,
      description: series.description,
      year: series.year,
      releaseInfo: series.year,
      posterShape: "poster",
      videos,
    },
  };
}
