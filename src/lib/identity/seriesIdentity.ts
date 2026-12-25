import { Env } from "../types";
import { cacheGet, cacheSet } from "../cache";
import { getImdbSeries, isImdbId, parseImdbId } from "./imdb";
import {
  isTmdbId,
  parseTmdbId,
  tmdbFindByTitle,
  tmdbSeriesById,
  tmdbSlugHint,
} from "../tmdb";
import { titleKey } from "../titleMatch";

// ─── Identidad canónica de una serie ────────────────────────────────────────
// Pivote entre un id de cualquier fuente y las fuentes del registro: { tt, tmdbId,
// nombres ES/original, año }. La usan el resolvedor entre fuentes
// (seriesMatch.ts) y la meta de los ids `tmdb:`.
//
// Para ids de fuente el dato sale del índice que escribe metaRoute
// (`seriesinfo:v1:{videoBase}`), porque el slug del episodio NO siempre
// contiene el de la serie (dyt: episodio "…-latino-1x1" vs serie
// "…-latino-sub-espanol"). Sin índice se cae al título deducido del slug,
// como antes.

export type SeriesIdentity = {
  /** clave estable para las cachés por fuente: "tt:…", "tmdb:…" o "n:…". */
  key: string;
  /** nombres canónicos para buscar en cada sitio (ES primero). */
  names: string[];
  year?: string;
  imdbId?: string;
  tmdbId?: number;
};

export type SeasonEpisode = { s: number; e: number };

export type SeriesInfo = {
  seriesId: string;
  name: string;
  year?: string;
  imdbId?: string;
  tmdbId?: number;
  /** nombres TMDB (incluye alternative_titles) para buscar en otras fuentes. */
  names?: string[];
};

export const SERIES_INFO_TTL = 30 * 24 * 3600; // 30 días: la serie no cambia

/** Clave del índice: id de video sin el sufijo "-SxE". Es lo que metaRoute
 *  escribe y lo que getStreams recalcula a partir del id que envía Stremio. */
export function videoBase(rawId: string): string {
  return rawId.replace(/-\d+x\d+$/, "");
}

export async function writeSeriesInfo(
  rawId: string,
  info: SeriesInfo,
  env: Env
) {
  const kv = env?.STREAM_CACHE;
  if (!kv) return;
  await cacheSet(`seriesinfo:v1:${videoBase(rawId)}`, info, SERIES_INFO_TTL, kv);
}

export async function readSeriesInfo(
  rawId: string,
  env: Env
): Promise<SeriesInfo | null> {
  return (await cacheGet(
    `seriesinfo:v1:${videoBase(rawId)}`,
    env?.STREAM_CACHE
  )) as SeriesInfo | null;
}

/** Título deducido del slug (último recurso cuando no hay índice ni TMDB). */
function titleFromSlug(rawId: string): string {
  const slug = rawId.replace(/^[^:]+:/, "");
  return slug
    .replace(/-\d+x\d+$/, "")
    .replace(/-episodio-\d+$/i, "")
    .replace(/-/g, " ")
    .trim();
}

function makeIdentity(s: {
  imdbId?: string;
  tmdbId?: number;
  names: string[];
  year?: string;
}): SeriesIdentity | null {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of s.names) {
    const n = (raw || "").trim();
    if (!n) continue;
    const k = titleKey(n) || n.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    names.push(n);
  }
  if (!names.length) return null;
  const key = s.imdbId
    ? `tt:${s.imdbId}`
    : s.tmdbId
    ? `tmdb:${s.tmdbId}`
    : `n:${titleKey(names[0]) || names[0].toLowerCase()}`;
  return { key, names, year: s.year, imdbId: s.imdbId, tmdbId: s.tmdbId };
}

/** Identidad de la serie a la que pertenece un id de meta/stream. */
export async function resolveIdentity(
  rawId: string,
  env: Env
): Promise<SeriesIdentity | null> {
  // IMDb: la ficha (TMDB o Cinemeta) ya da nombre ES + original.
  if (isImdbId(rawId)) {
    const ref = parseImdbId(rawId)!;
    const s = await getImdbSeries(
      ref.imdbId,
      (env.TMDB_KEY || "").trim(),
      env
    );
    if (!s?.name) return null;
    let names = [...(s.names || []), s.name, s.originalName];
    // Si la entrada no trae names: completar con la ficha TMDB cacheada
    // (alternative_titles incluidos).
    if (!s.names?.length && s.tmdbId) {
      const tmdb = await tmdbSeriesById(s.tmdbId, env);
      if (tmdb?.names?.length) names = [...names, ...tmdb.names];
    }
    return makeIdentity({
      imdbId: ref.imdbId,
      tmdbId: s.tmdbId || undefined,
      names,
      year: s.year,
    });
  }

  // Catálogo propio: el id ya es TMDB.
  if (isTmdbId(rawId)) {
    const p = parseTmdbId(rawId)!;
    const s = await tmdbSeriesById(p.id, env);
    if (!s) return null;
    return makeIdentity({
      imdbId: s.imdbId || undefined,
      tmdbId: s.tmdbId,
      names: s.names,
      year: s.year,
    });
  }

  // Id de fuente: índice de metaRoute → tt/tmdb/nombre del sitio.
  const info = await readSeriesInfo(rawId, env);
  if (info?.name) {
    let imdbId = info.imdbId;
    let tmdbId = info.tmdbId;
    let names = [info.name, ...(info.names || [])];
    if (!imdbId && !tmdbId) {
      // Sin ficha en el índice (meta anterior al cambio): se intenta TMDB por
      // título, que además da las variantes para buscar en los demás sitios.
      const s = await tmdbFindByTitle(
        info.name,
        info.year,
        env,
        // El slug del id suele ser el título inglés real (ver tmdbSlugHint).
        tmdbSlugHint(videoBase(rawId))
      );
      if (s) {
        imdbId = s.imdbId || undefined;
        tmdbId = s.tmdbId;
        names = [...names, ...s.names];
      }
    } else if (tmdbId) {
      if (!info.names?.length) {
        const tmdb = await tmdbSeriesById(tmdbId, env);
        if (tmdb?.names?.length) names = [...names, ...tmdb.names];
      }
    } else if (imdbId) {
      const s = await getImdbSeries(
        imdbId,
        (env.TMDB_KEY || "").trim(),
        env
      );
      if (s) {
        tmdbId = s.tmdbId || undefined;
        names = [...names, s.name, s.originalName, ...(s.names || [])];
        if (!s.names?.length && s.tmdbId) {
          const tmdb = await tmdbSeriesById(s.tmdbId, env);
          if (tmdb?.names?.length) names = [...names, ...tmdb.names];
        }
      }
    }
    return makeIdentity({ imdbId, tmdbId, names, year: info.year });
  }

  const title = titleFromSlug(rawId);
  if (!title) return null;
  // Sin índice (p. ej. /stream directo sin abrir antes la ficha): intentar
  // TMDB por el slug para que la identidad sea la misma que la del id IMDb.
  const s = await tmdbFindByTitle(
    title,
    undefined,
    env,
    tmdbSlugHint(videoBase(rawId))
  );
  if (s) {
    return makeIdentity({
      imdbId: s.imdbId || undefined,
      tmdbId: s.tmdbId,
      names: [title, ...s.names],
      year: s.year,
    });
  }
  return makeIdentity({ names: [title] });
}

/** Escribe el índice seriesinfo para una ficha ya construida (metaRoute):
 *  una entrada por base de episodio, así getStreams puede ir del id de video
 *  que envía Stremio a la ficha de su serie. Resuelve tt/tmdb con TMDB por
 *  título (cacheado 30 d); sin TMDB_KEY queda solo el nombre, que sigue
 *  sirviendo para buscar en los sitios. */
export async function indexMetaSeries(meta: any, env: Env): Promise<void> {
  const kv = env?.STREAM_CACHE;
  if (!kv || !meta?.id || !meta?.name) return;
  const year = String(meta.releaseInfo || "").slice(0, 4);
  const s = await tmdbFindByTitle(
    String(meta.name),
    year,
    env,
    tmdbSlugHint(String(meta.id))
  );
  const info: SeriesInfo = {
    seriesId: String(meta.id),
    name: String(meta.name),
    year: year || undefined,
    imdbId: s?.imdbId || undefined,
    tmdbId: s?.tmdbId || undefined,
    names: s?.names?.length ? s.names : undefined,
  };
  const bases = new Set<string>([videoBase(String(meta.id))]);
  for (const v of meta.videos || []) {
    if (v?.id) bases.add(videoBase(String(v.id)));
  }
  for (const b of bases) await writeSeriesInfo(b, info, env);
}

/** SxE del id pedido: "…-1x2" en las fuentes, "tmdb:ID:1:2" en el catálogo
 *  propio. Las películas de los sitios (ids sin SxE) se tratan como 1x1. */
export function parseSeasonEpisode(rawId: string): SeasonEpisode {
  if (isImdbId(rawId)) {
    const p = parseImdbId(rawId);
    if (p && p.season > 0 && p.episode > 0) return { s: p.season, e: p.episode };
    return { s: 1, e: 1 };
  }
  if (isTmdbId(rawId)) {
    const p = parseTmdbId(rawId);
    if (p && p.s > 0 && p.e > 0) return { s: p.s, e: p.e };
    return { s: 1, e: 1 };
  }
  const m = rawId.match(/-(\d+)x(\d+)$/);
  return m
    ? { s: parseInt(m[1], 10), e: parseInt(m[2], 10) }
    : { s: 1, e: 1 };
}