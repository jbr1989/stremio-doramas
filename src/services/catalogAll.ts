import { Env } from "../lib/types";
import { mapLimit, withTimeout } from "../lib/streams";
import { SOURCES } from "../registry";
import type { SourceDef } from "../sources/types";
import { titleKey } from "../lib/titleMatch";
import { tmdbBaseTitle, tmdbMetaTitle } from "../lib/tmdb";
import {
  resolveTmdbMeta,
  type TmdbLookupBudget,
  type TmdbMetaMatch,
} from "../lib/tmdb/catalog";
import {
  computeCoverage,
  readCoverage,
  type SeriesCoverage,
} from "../lib/identity/coverage";

// ---------------------------------------------------------------------------
// /catalog-all — primera página del catálogo de cada fuente en una sola
// llamada. Llama directo a getCatalog({}, env) de cada fuente del registry
// (sin pasar por el consolidado), así que no hay dedupe entre fuentes ni
// filtros: los metas salen crudos y agrupados por fuente. ?source=<prefijo o
// catalogId> limita a una sola (útil para diagnosticar un sitio concreto).
//
// /catalog-all-tmdb — lo mismo, pero resolviendo el id TMDB de cada meta.
// Cache-first: KV (ficha o negativo de 24 h) antes de consultar TMDB; así las
// llamadas repetidas no repiten búsquedas y los no encontrados también quedan
// guardados. El presupuesto de red evita pasarse del límite de subrequests.
// ---------------------------------------------------------------------------

/** Techo por fuente: una colgada no debe arrastrar la respuesta entera
 *  (el Worker tiene 30 s de muro). */
const CATALOG_ALL_TIMEOUT_MS = 20000;

/** Búsquedas de red de TMDB por petición (los aciertos de KV son gratis). */
const DEFAULT_TMDB_BUDGET = 60;
const MAX_TMDB_BUDGET = 90;
/** No arrancar búsquedas TMDB después de este punto: una búsqueda puede
 *  encadenar search + detail (hasta ~16 s con los timeouts del cliente), así
 *  que 12 s deja margen para terminar antes del muro de 30 s del Worker. */
const TMDB_DEADLINE_MS = 12000;
const TMDB_CONCURRENCY = 8;

export async function collectCatalogAll(
  source: string | null | undefined,
  env: Env
): Promise<{ status: number; data: any }> {
  const wanted = (source || "").trim();
  const sources =
    wanted && wanted !== "all"
      ? SOURCES.filter(
          (s) =>
            s.prefix === wanted ||
            s.catalogId === wanted ||
            s.label === wanted
        )
      : SOURCES;

  if (!sources.length) {
    return {
      status: 400,
      data: {
        error: `Unknown ?source=${wanted}`,
        known: SOURCES.map((s) => s.prefix),
      },
    };
  }

  const t0 = Date.now();
  const results = await Promise.all(
    sources.map(async (s: SourceDef) => {
      const start = Date.now();
      try {
        const cat: any = await withTimeout(
          s.getCatalog({}, env),
          CATALOG_ALL_TIMEOUT_MS,
          s.prefix
        );
        const metas = Array.isArray(cat?.metas) ? cat.metas : [];
        return {
          source: s.prefix,
          catalogId: s.catalogId,
          label: s.label,
          ok: true,
          count: metas.length,
          ms: Date.now() - start,
          metas,
        };
      } catch (e) {
        return {
          source: s.prefix,
          catalogId: s.catalogId,
          label: s.label,
          ok: false,
          count: 0,
          ms: Date.now() - start,
          error: String(e).slice(0, 300),
          metas: [],
        };
      }
    })
  );

  return {
    status: 200,
    data: {
      modo: "catalog-all",
      totalMs: Date.now() - t0,
      totalCount: results.reduce((n, r) => n + r.count, 0),
      sources: results,
    },
  };
}

export function parseBudget(rawBudget: string | null | undefined): number {
  const raw = parseInt(rawBudget || "", 10);
  if (!Number.isFinite(raw)) return DEFAULT_TMDB_BUDGET;
  return Math.max(0, Math.min(raw, MAX_TMDB_BUDGET));
}

export function parsePositiveInt(rawValue: string | null | undefined): number | null {
  const n = parseInt(rawValue || "", 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export type CatalogAllTmdbOptions = {
  source?: string | null;
  budget?: number;
};

export type CatalogAllTmdbResultOptions = {
  source?: string | null;
  budget?: number;
  cover?: number;
  tmdb?: number | null;
  limit?: number | null;
};

// ---------------------------------------------------------------------------
// Enriquecimiento TMDB compartido por /catalog-all-tmdb y
// /catalog-all-tmdb-result: resuelve el id TMDB de cada meta (KV primero,
// presupuesto de red después) y devuelve las fuentes con los campos extra.
// ---------------------------------------------------------------------------

type TmdbEnrichment = {
  sources: any[];
  budget: TmdbLookupBudget;
  requestedBudget: number;
  hasKey: boolean;
  resolved: number;
  notFound: number;
  pending: number;
  /** ids TMDB resueltos, en orden de aparición y sin repetir. */
  tmdbIds: number[];
};

async function enrichTmdb(
  requestedBudget: number,
  env: Env,
  data: any,
  t0: number
): Promise<TmdbEnrichment> {
  const hasKey = !!(env.TMDB_KEY || "").trim();
  const budget: TmdbLookupBudget = {
    // Sin TMDB_KEY no se puede consultar: los aciertos de KV siguen valiendo,
    // pero los misses quedan pending sin gastar red.
    left: hasKey ? requestedBudget : 0,
    lookups: 0,
    cacheHits: 0,
    deadline: t0 + TMDB_DEADLINE_MS,
  };

  // Memo por título+año: varias fuentes repiten el mismo dorama y solo debe
  // haber una consulta (o un acierto de KV) por título en esta respuesta.
  const memo = new Map<string, Promise<TmdbMetaMatch>>();
  const lookup = (meta: any): Promise<TmdbMetaMatch> => {
    // Se memoiza por título base+año: "Lovely Runner: Salvando a mi Ídolo" y
    // "Lovely Runner" son la misma búsqueda en esta respuesta.
    const { title, year } = tmdbMetaTitle(meta);
    const key = `${titleKey(tmdbBaseTitle(title)) || title}:${year}`;
    const inflight = memo.get(key);
    if (inflight) return inflight;
    const p = resolveTmdbMeta(meta, env, budget);
    memo.set(key, p);
    return p;
  };

  // Orden round-robin entre fuentes: el presupuesto se reparte y ninguna
  // fuente se queda sin mirar sus primeros títulos.
  const lists: any[][] = data.sources.map((s: any) =>
    Array.isArray(s.metas) ? s.metas : []
  );
  const maxLen = lists.reduce((n: number, l: any[]) => Math.max(n, l.length), 0);
  const entries: { source: number; meta: any }[] = [];
  for (let i = 0; i < maxLen; i++) {
    for (let s = 0; s < lists.length; s++) {
      if (lists[s][i]) entries.push({ source: s, meta: lists[s][i] });
    }
  }

  const matches = await mapLimit(entries, TMDB_CONCURRENCY, (e) =>
    lookup(e.meta)
  );

  const enrichedSources = data.sources.map((s: any) => ({
    ...s,
    metas: [] as any[],
  }));
  const tmdbIds: number[] = [];
  let resolved = 0;
  let notFound = 0;
  let pending = 0;
  entries.forEach((e, i) => {
    const r = matches[i];
    const meta: any = { ...e.meta };
    if (r.status === "ok") {
      meta.tmdbId = r.series.tmdbId;
      meta.tmdb = `tmdb:${r.series.tmdbId}`;
      meta.tmdbScore = Number(r.score.toFixed(3));
      meta.tmdbVia = r.via;
      if (!tmdbIds.includes(r.series.tmdbId)) tmdbIds.push(r.series.tmdbId);
      resolved++;
    } else {
      meta.tmdbId = null;
      meta.tmdb = null;
      meta.tmdbScore = null;
      meta.tmdbVia = null;
      if (r.status === "not_found") notFound++;
      else pending++;
    }
    meta.tmdbStatus = r.status;
    enrichedSources[e.source].metas.push(meta);
  });

  return {
    sources: enrichedSources,
    budget,
    requestedBudget,
    hasKey,
    resolved,
    notFound,
    pending,
    tmdbIds,
  };
}

export async function buildCatalogAllTmdb(
  opts: CatalogAllTmdbOptions,
  env: Env
): Promise<{ status: number; data: any }> {
  const t0 = Date.now();
  const collected = await collectCatalogAll(opts.source, env);
  if (collected.status !== 200) return collected;
  const data = collected.data;
  const tAfterCatalog = Date.now();

  const e = await enrichTmdb(opts.budget ?? DEFAULT_TMDB_BUDGET, env, data, t0);

  const now = Date.now();
  return {
    status: 200,
    data: {
      modo: "catalog-all-tmdb",
      totalMs: now - t0,
      catalogMs: tAfterCatalog - t0,
      tmdbMs: now - tAfterCatalog,
      totalCount: data.totalCount,
      tmdbKey: e.hasKey ? "set" : "not set",
      kvBinding: env.STREAM_CACHE ? "set" : "not set",
      budget: e.requestedBudget,
      budgetLeft: e.budget.left,
      lookups: e.budget.lookups,
      cacheHits: e.budget.cacheHits,
      tmdbResolved: e.resolved,
      tmdbNotFound: e.notFound,
      tmdbPending: e.pending,
      sources: e.sources,
    },
  };
}

// ---------------------------------------------------------------------------
// /catalog-all-tmdb-result — el mismo volcado, más "¿qué fuente tiene el
// episodio 1x1 de esta serie TMDB?". La resolución es la de /stream
// (resolveSourceEpisode: búsqueda por nombre + getMeta por fuente), sin
// extractores, así que además calienta `seriesmap:v2:` para las peticiones
// reales. El resumen por serie va a `tmdb:cover:v1:{id}` (24 h), y sólo se
// vuelve a la red cuando la clave falta o caducó.
// ---------------------------------------------------------------------------

/** Series a cubrir por petición cuando no se pasa ?cover=. */
const DEFAULT_COVER_BUDGET = 6;
const MAX_COVER_BUDGET = 40;
/** Tope de la fase de cobertura (el Worker muere a los 30 s de muro). */
const COVER_DEADLINE_MS = 22000;
const COVER_CONCURRENCY = 3;
/** Tope por serie: `resolveEpisodeResolutions` lo usa como presupuesto total. */
const COVER_SERIES_BUDGET_MS = 9000;

export function parseCoverBudget(rawCover: string | null | undefined): number {
  const raw = parseInt(rawCover || "", 10);
  if (!Number.isFinite(raw)) return DEFAULT_COVER_BUDGET;
  return Math.max(0, Math.min(raw, MAX_COVER_BUDGET));
}

type CoverPass = {
  covers: Map<number, SeriesCoverage>;
  budget: number;
  computed: number;
  cached: number;
  /** series que siguen sin cobertura (fuera de presupuesto o caducadas). */
  missing: number;
};

/** Lee de KV toda la cobertura posible y calcula las que falten dentro del
 *  presupuesto `?cover=` y del deadline. Nunca lanza. */
async function coverSeries(
  ids: number[],
  coverBudget: number,
  env: Env,
  deadline: number
): Promise<CoverPass> {
  const budget = coverBudget;
  const covers = new Map<number, SeriesCoverage>();

  // Sólo KV: 200 lecturas en paralelo no gastan subrequests.
  await mapLimit(ids, 16, async (id) => {
    const hit = await readCoverage(id, env);
    if (hit) covers.set(id, hit);
    return null;
  });
  const cached = covers.size;

  const missing = ids.filter((id) => !covers.has(id));
  // El presupuesto se gasta en orden de aparición (primeras metas del dump),
  // que es lo que ve el usuario al abrir el catálogo.
  const queue = missing.slice(0, budget);
  let computed = 0;

  await mapLimit(queue, COVER_CONCURRENCY, async (id) => {
    const left = deadline - Date.now();
    if (left < 1500) return null;
    const cov = await computeCoverage(
      id,
      env,
      Math.min(left, COVER_SERIES_BUDGET_MS)
    );
    if (cov) {
      covers.set(id, cov);
      computed++;
    }
    return null;
  });

  return {
    covers,
    budget,
    computed,
    cached,
    missing: ids.length - covers.size,
  };
}

/** Pivota la cobertura guardada a la forma de la respuesta: la serie con sus
 *  fuentes dentro (acierto → id del episodio 1x1, fallo → motivo). */
export function coverSeriesEntry(cov: SeriesCoverage) {
  const sources: Record<string, string> = {};
  const absent: Record<string, string> = {};
  for (const [prefix, s] of Object.entries(cov.sources)) {
    if (s.id) sources[prefix] = s.id;
    else absent[prefix] = s.reason || "error";
  }
  return {
    tmdbId: cov.tmdbId,
    found: cov.found,
    checked: cov.checked,
    sources,
    absent,
    at: cov.at,
  };
}

export async function buildCatalogAllTmdbResult(
  opts: CatalogAllTmdbResultOptions,
  env: Env
): Promise<{ status: number; data: any }> {
  const t0 = Date.now();

  // ?tmdb=<id> — caso suelto: sólo la cobertura, sin volcar el catálogo.
  const only = opts.tmdb ?? null;
  if (only != null && only > 0) {
    const hit = await readCoverage(only, env);
    const cover = hit || (await computeCoverage(only, env));
    return {
      status: 200,
      data: {
        modo: "cover-tmdb",
        totalMs: Date.now() - t0,
        cached: !!hit,
        series: cover ? coverSeriesEntry(cover) : null,
      },
    };
  }

  const collected = await collectCatalogAll(opts.source, env);
  if (collected.status !== 200) return collected;
  const data = collected.data;

  // ?limit= recorta metas por fuente: el payload con cobertura pesa ~1,4 KB
  // por meta y el volcado entero pasa de 400 KB.
  const limit = opts.limit ?? null;
  if (limit != null && limit > 0) {
    data.sources = data.sources.map((s: any) => ({
      ...s,
      metas: (s.metas || []).slice(0, limit),
    }));
  }

  const tAfterCatalog = Date.now();
  const e = await enrichTmdb(opts.budget ?? DEFAULT_TMDB_BUDGET, env, data, t0);
  const tAfterTmdb = Date.now();

  const pass = await coverSeries(
    e.tmdbIds,
    opts.cover ?? DEFAULT_COVER_BUDGET,
    env,
    Date.now() + COVER_DEADLINE_MS
  );

  // Pivote: el volcado por fuente se reordena a una fila por serie TMDB con
  // sus fuentes dentro (`from` = ids de catálogo que apuntan a esa serie, que
  // es justo lo que hacía ilegible el volcado anterior cuando 3 fuentes
  // listaban el mismo dorama).
  type SeriesRow = {
    tmdbId: number;
    tmdb: string;
    name: string;
    poster: string | null;
    year: string | null;
    score: number;
    via: string;
    found: number;
    checked: number;
    sources: Record<string, string>;
    absent: Record<string, string>;
    at?: number;
    from: string[];
  };
  const rows = new Map<number, SeriesRow>();
  const unmatched: any[] = [];
  for (const s of e.sources) {
    for (const meta of s.metas) {
      if (meta.tmdbId == null) {
        unmatched.push({
          source: s.source,
          id: meta.id,
          name: meta.name,
          tmdbStatus: meta.tmdbStatus,
        });
        continue;
      }
      let row = rows.get(meta.tmdbId);
      if (!row) {
        row = {
          tmdbId: meta.tmdbId,
          tmdb: meta.tmdb,
          name: meta.name,
          poster: meta.poster ?? null,
          year: meta.releaseInfo ?? null,
          score: meta.tmdbScore,
          via: meta.tmdbVia,
          found: 0,
          checked: 0,
          sources: {},
          absent: {},
          from: [],
        };
        rows.set(meta.tmdbId, row);
      }
      row.from.push(String(meta.id));
    }
  }

  for (const [id, cov] of pass.covers) {
    const row = rows.get(id);
    if (!row) continue;
    const entry = coverSeriesEntry(cov);
    row.found = entry.found;
    row.checked = entry.checked;
    row.sources = entry.sources;
    row.absent = entry.absent;
    row.at = entry.at;
  }

  // Primero lo que más fuentes tiene: es el orden útil para decidir.
  const series = Array.from(rows.values()).sort(
    (a, b) => b.found - a.found || a.name.localeCompare(b.name)
  );

  const now = Date.now();
  return {
    status: 200,
    data: {
    modo: "catalog-all-tmdb-result",
    totalMs: now - t0,
    catalogMs: tAfterCatalog - t0,
    tmdbMs: tAfterTmdb - tAfterCatalog,
    coverMs: now - tAfterTmdb,
    totalCount: data.totalCount,
    tmdbKey: e.hasKey ? "set" : "not set",
    kvBinding: env.STREAM_CACHE ? "set" : "not set",
    budget: e.requestedBudget,
    budgetLeft: e.budget.left,
    lookups: e.budget.lookups,
    cacheHits: e.budget.cacheHits,
    tmdbResolved: e.resolved,
    tmdbNotFound: e.notFound,
    tmdbPending: e.pending,
    coverBudget: pass.budget,
    coverSeries: e.tmdbIds.length,
    coverCached: pass.cached,
    coverComputed: pass.computed,
    coverMissing: pass.missing,
    coverFound: series.filter((s) => s.found > 0).length,
    series,
    unmatched,
    },
  };
}
