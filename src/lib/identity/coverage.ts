import { Env } from "../types";
import { cacheGet, cacheSet } from "../cache";
import { SOURCES } from "../../registry";
import { resolveIdentity, type SeriesIdentity } from "./seriesIdentity";
import {
  resolveEpisodeResolutions,
  type SourceEpisodeResolution,
} from "./seriesMatch";

// ─── Cobertura de una serie TMDB ────────────────────────────────────────────
// "¿Qué fuentes tienen el episodio 1x1 de esta serie TMDB?" Se resuelve con la
// misma maquinaria que /stream (resolveSourceEpisode: búsqueda por nombre +
// getMeta por fuente, sin tocar extractores), así que no hay una segunda
// implementación del matching y el caché `seriesmap:v2:` que calienta este
// endpoint es el que luego lee /stream.
//
// El resultado se guarda entero en `tmdb:cover:v1:{id}` para poder leer la
// cobertura de todo el catálogo sin red. TTL 24 h, alineado con `seriesmap`;
// 1 h si alguna fuente no llegó a responder
// (los negativos por fuente ya tienen el suyo: 7 días en `seriesmap:v3nx`).

/** 24 h: lo mismo que vive el mapa por fuente del que sale este resumen. */
export const COVER_TTL = 24 * 3600;
/** 1 h si alguna fuente dio timeout/error: no se sabe si tiene la serie. Se
 *  guarda igualmente para que una fuente caída no gaste el presupuesto
 *  `?cover=` siempre en las mismas series. */
export const COVER_PARTIAL_TTL = 3600;

export type SourceCover = {
  /** id del episodio 1x1 en esa fuente (si lo tiene). */
  id?: string;
  /** por qué no lo tiene, cuando no lo tiene. */
  reason?: SourceEpisodeResolution["reason"];
};

export type SeriesCoverage = {
  tmdbId: number;
  /** identidad canónica usada ("tt:…" o "tmdb:…"): la clave de `seriesmap`. */
  key: string;
  sxe: string;
  /** epoch ms de cuándo se calculó. */
  at: number;
  /** fuentes con el episodio y fuentes consultadas. */
  found: number;
  checked: number;
  sources: Record<string, SourceCover>;
};

export function coverKey(tmdbId: number): string {
  return `tmdb:cover:v1:${tmdbId}`;
}

/** Cobertura ya calculada, sin red. */
export async function readCoverage(
  tmdbId: number,
  env: Env
): Promise<SeriesCoverage | null> {
  const kv = env?.STREAM_CACHE;
  if (!kv) return null;
  const cov = (await cacheGet(coverKey(tmdbId), kv)) as SeriesCoverage | null;
  return cov?.sources ? cov : null;
}

/** Calcula (y guarda) la cobertura del episodio 1x1. Sin TMDB_KEY o sin
 *  identidad devuelve null. */
export async function computeCoverage(
  tmdbId: number,
  env: Env,
  budgetMs?: number
): Promise<SeriesCoverage | null> {
  const identity: SeriesIdentity | null = await resolveIdentity(
    `tmdb:${tmdbId}`,
    env
  );
  if (!identity) return null;
  const resolutions = await resolveEpisodeResolutions(
    identity,
    { s: 1, e: 1 },
    env,
    new Set(),
    budgetMs
  );
  const sources: Record<string, SourceCover> = {};
  let found = 0;
  for (const def of SOURCES) {
    const r = resolutions.get(def.prefix);
    if (!r) {
      sources[def.prefix] = { reason: "timeout" };
      continue;
    }
    if (r.id) {
      sources[def.prefix] = { id: r.id };
      found++;
    } else {
      sources[def.prefix] = { reason: r.reason };
    }
  }
  const cov: SeriesCoverage = {
    tmdbId,
    key: identity.key,
    sxe: "1x1",
    at: Date.now(),
    found,
    checked: SOURCES.length,
    sources,
  };
  const kv = env?.STREAM_CACHE;
  if (kv) {
    const partial = Object.values(sources).some(
      (s) => s.reason === "timeout" || s.reason === "error"
    );
    await cacheSet(
      coverKey(tmdbId),
      cov,
      partial ? COVER_PARTIAL_TTL : COVER_TTL,
      kv
    );
  }
  return cov;
}
