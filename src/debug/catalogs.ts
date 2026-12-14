import { Env } from "../lib/types";
import { json, mapLimit } from "../lib/utils";
import { SOURCES, type SourceDef } from "../registry";
import { normTitle } from "../lib/titleMatch";
import { tmdbBaseTitle, tmdbMetaTitle } from "../lib/tmdb";
import {
  resolveTmdbMeta,
  type TmdbLookupBudget,
  type TmdbMetaMatch,
} from "../lib/tmdbCatalog";
import { withTimeout } from "./helpers";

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

async function collectCatalogAll(
  url: URL,
  env: Env
): Promise<{ status: number; data: any }> {
  const wanted = (url.searchParams.get("source") || "").trim();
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

export async function catalogAll(url: URL, env: Env): Promise<Response> {
  const { status, data } = await collectCatalogAll(url, env);
  return json(data, status);
}

function parseBudget(url: URL): number {
  const raw = parseInt(url.searchParams.get("budget") || "", 10);
  if (!Number.isFinite(raw)) return DEFAULT_TMDB_BUDGET;
  return Math.max(0, Math.min(raw, MAX_TMDB_BUDGET));
}

export async function catalogAllTmdb(
  url: URL,
  env: Env
): Promise<Response> {
  const t0 = Date.now();
  const collected = await collectCatalogAll(url, env);
  if (collected.status !== 200) return json(collected.data, collected.status);
  const data = collected.data;
  const tAfterCatalog = Date.now();

  const hasKey = !!(env.TMDB_KEY || "").trim();
  const requestedBudget = parseBudget(url);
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
    const key = `${normTitle(tmdbBaseTitle(title))}:${year}`;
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

  const now = Date.now();
  return json({
    modo: "catalog-all-tmdb",
    totalMs: now - t0,
    catalogMs: tAfterCatalog - t0,
    tmdbMs: now - tAfterCatalog,
    totalCount: data.totalCount,
    tmdbKey: hasKey ? "set" : "not set",
    kvBinding: env.STREAM_CACHE ? "set" : "not set",
    budget: requestedBudget,
    budgetLeft: budget.left,
    lookups: budget.lookups,
    cacheHits: budget.cacheHits,
    tmdbResolved: resolved,
    tmdbNotFound: notFound,
    tmdbPending: pending,
    sources: enrichedSources,
  });
}
