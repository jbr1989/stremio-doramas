import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEnv } from "../helpers/fakeEnv";

const mocks = vi.hoisted(() => {
  const okSource = {
    prefix: "ok",
    label: "OK",
    catalogId: "ok-directory",
    siteUrl: "https://ok",
    getCatalog: vi.fn(async () => ({
      metas: [
        { id: "ok:1", name: "Uno" },
        { id: "ok:2", name: "Dos" },
      ],
    })),
  };
  const failSource = {
    prefix: "fail",
    label: "Fail",
    catalogId: "fail-directory",
    siteUrl: "https://fail",
    getCatalog: vi.fn(async () => {
      throw new Error("boom");
    }),
  };
  return {
    sources: [okSource, failSource],
    okSource,
    failSource,
    resolveTmdbMeta: vi.fn(async (meta: any) => {
      if (meta.id === "ok:1") {
        return {
          status: "ok",
          series: { tmdbId: 10 },
          score: 1,
          via: "score",
        };
      }
      return { status: "not_found" };
    }),
    readCoverage: vi.fn(async () => null),
    computeCoverage: vi.fn(async (id: number) =>
      id === 10
        ? {
            tmdbId: 10,
            key: "tmdb:10",
            found: 1,
            checked: 2,
            at: 123,
            sources: {
              dlat: { id: "dlat:serie-1x1" },
              dplay: { reason: "no-episode" },
            },
          }
        : null
    ),
  };
});

vi.mock("../../src/registry", () => ({ SOURCES: mocks.sources }));
vi.mock("../../src/lib/tmdb/catalog", () => ({
  resolveTmdbMeta: mocks.resolveTmdbMeta,
}));
vi.mock("../../src/lib/identity/coverage", () => ({
  readCoverage: mocks.readCoverage,
  computeCoverage: mocks.computeCoverage,
}));

import {
  buildCatalogAllTmdb,
  buildCatalogAllTmdbResult,
  collectCatalogAll,
  coverSeriesEntry,
  parseBudget,
  parseCoverBudget,
  parsePositiveInt,
} from "../../src/services/catalogAll";

describe("catalogAll service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("parseBudget aplica default, clamping y valores inválidos", () => {
    expect(parseBudget(null)).toBe(60);
    expect(parseBudget(undefined)).toBe(60);
    expect(parseBudget("abc")).toBe(60);
    expect(parseBudget("0")).toBe(0);
    expect(parseBudget("75")).toBe(75);
    expect(parseBudget("200")).toBe(90);
    expect(parseBudget("-5")).toBe(0);
  });

  it("parseCoverBudget aplica default y tope 40", () => {
    expect(parseCoverBudget(null)).toBe(6);
    expect(parseCoverBudget("x")).toBe(6);
    expect(parseCoverBudget("0")).toBe(0);
    expect(parseCoverBudget("10")).toBe(10);
    expect(parseCoverBudget("100")).toBe(40);
  });

  it("parsePositiveInt devuelve null para no positivos", () => {
    expect(parsePositiveInt("5")).toBe(5);
    expect(parsePositiveInt("0")).toBeNull();
    expect(parsePositiveInt("-1")).toBeNull();
    expect(parsePositiveInt("abc")).toBeNull();
    expect(parsePositiveInt(null)).toBeNull();
  });

  it("collectCatalogAll agrega fuentes, marca error por fuente y filtra por source", async () => {
    const env = makeEnv();
    const all = await collectCatalogAll(null, env);
    expect(all.status).toBe(200);
    expect(all.data.modo).toBe("catalog-all");
    expect(all.data.totalCount).toBe(2);
    expect(all.data.sources).toHaveLength(2);
    expect(all.data.sources[0]).toMatchObject({
      source: "ok",
      catalogId: "ok-directory",
      label: "OK",
      ok: true,
      count: 2,
    });
    expect(all.data.sources[1]).toMatchObject({
      source: "fail",
      ok: false,
      count: 0,
      error: "Error: boom",
    });

    const onlyOk = await collectCatalogAll("ok", env);
    expect(onlyOk.data.sources).toHaveLength(1);
    expect(onlyOk.data.sources[0].source).toBe("ok");
    expect((await collectCatalogAll("ok-directory", env)).data.sources).toHaveLength(1);
    expect((await collectCatalogAll("OK", env)).data.sources).toHaveLength(1);
  });

  it("collectCatalogAll rechaza ?source desconocido con 400", async () => {
    const out = await collectCatalogAll("nope", makeEnv());
    expect(out.status).toBe(400);
    expect(out.data.error).toContain("Unknown ?source=nope");
    expect(out.data.known).toEqual(["ok", "fail"]);
  });

  it("coverSeriesEntry pivota fuentes encontradas y ausentes", () => {
    const cov = {
      tmdbId: 7,
      key: "tmdb:7",
      found: 1,
      checked: 3,
      at: 123,
      sources: {
        dlat: { id: "dlat:x-1x1" },
        dplay: { reason: "no-series" },
        dyt: {},
      },
    } as any;
    expect(coverSeriesEntry(cov)).toEqual({
      tmdbId: 7,
      found: 1,
      checked: 3,
      sources: { dlat: "dlat:x-1x1" },
      absent: { dplay: "no-series", dyt: "error" },
      at: 123,
    });
  });

  it("buildCatalogAllTmdb enriquece metas y devuelve contadores", async () => {
    const env = makeEnv();
    const out = await buildCatalogAllTmdb({ source: "ok", budget: 10 }, env);
    expect(out.status).toBe(200);
    expect(out.data).toMatchObject({
      modo: "catalog-all-tmdb",
      totalCount: 2,
      tmdbKey: "set",
      kvBinding: "set",
      budget: 10,
      tmdbResolved: 1,
      tmdbNotFound: 1,
      tmdbPending: 0,
    });
    const metas = out.data.sources[0].metas;
    expect(metas[0]).toMatchObject({
      id: "ok:1",
      tmdbId: 10,
      tmdb: "tmdb:10",
      tmdbScore: 1,
      tmdbVia: "score",
      tmdbStatus: "ok",
    });
    expect(metas[1]).toMatchObject({
      id: "ok:2",
      tmdbId: null,
      tmdb: null,
      tmdbScore: null,
      tmdbVia: null,
      tmdbStatus: "not_found",
    });
  });

  it("buildCatalogAllTmdb comparte la búsqueda por título completo, no por título base", async () => {
    mocks.okSource.getCatalog.mockResolvedValueOnce({
      metas: [
        { id: "ok:1", name: "Amor: Primera Parte" },
        { id: "ok:2", name: "Amor: Segunda Parte" },
        { id: "ok:3", name: "Amor: primera parte" },
      ],
    });
    const out = await buildCatalogAllTmdb({ source: "ok", budget: 10 }, makeEnv());
    expect(mocks.resolveTmdbMeta).toHaveBeenCalledTimes(2);
    expect(out.data.sources[0].metas.map((m: any) => m.tmdbId)).toEqual([10, null, 10]);
  });

  it("buildCatalogAllTmdb propaga el 400 de source desconocido", async () => {
    const out = await buildCatalogAllTmdb({ source: "nope" }, makeEnv());
    expect(out.status).toBe(400);
    expect(out.data.error).toContain("Unknown ?source=nope");
  });

  it("buildCatalogAllTmdbResult pivota por TMDB, aplica limit y adjunta cobertura", async () => {
    const env = makeEnv();
    const out = await buildCatalogAllTmdbResult(
      { source: "ok", budget: 20, cover: 5 },
      env
    );
    expect(out.status).toBe(200);
    expect(out.data).toMatchObject({
      modo: "catalog-all-tmdb-result",
      totalCount: 2,
      coverBudget: 5,
      coverSeries: 1,
      coverComputed: 1,
      coverCached: 0,
      coverMissing: 0,
      coverFound: 1,
    });
    expect(out.data.unmatched).toEqual([
      { source: "ok", id: "ok:2", name: "Dos", tmdbStatus: "not_found" },
    ]);
    expect(out.data.series).toHaveLength(1);
    expect(out.data.series[0]).toMatchObject({
      tmdbId: 10,
      tmdb: "tmdb:10",
      name: "Uno",
      from: ["ok:1"],
      found: 1,
      checked: 2,
      sources: { dlat: "dlat:serie-1x1" },
      absent: { dplay: "no-episode" },
      at: 123,
    });

    const limited = await buildCatalogAllTmdbResult(
      { source: "ok", limit: 1 },
      env
    );
    expect(limited.data.totalCount).toBe(2);
    expect(limited.data.unmatched).toEqual([]);
    expect(limited.data.series[0].from).toEqual(["ok:1"]);
  });

  it("buildCatalogAllTmdbResult con ?tmdb resuelve solo la cobertura", async () => {
    const env = makeEnv();
    const out = await buildCatalogAllTmdbResult({ tmdb: 10 }, env);
    expect(out.status).toBe(200);
    expect(out.data).toMatchObject({
      modo: "cover-tmdb",
      cached: false,
      series: {
        tmdbId: 10,
        found: 1,
        checked: 2,
        sources: { dlat: "dlat:serie-1x1" },
        absent: { dplay: "no-episode" },
        at: 123,
      },
    });
  });
});