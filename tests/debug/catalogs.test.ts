import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEnv } from "../helpers/fakeEnv";

const mocks = vi.hoisted(() => {
  const parseBudget = vi.fn((raw: string | null) =>
    raw == null ? 60 : Math.min(parseInt(raw, 10) || 60, 90)
  );
  const parseCoverBudget = vi.fn((raw: string | null) =>
    raw == null ? 6 : Math.min(parseInt(raw, 10) || 6, 40)
  );
  const parsePositiveInt = vi.fn((raw: string | null) => {
    const n = parseInt(raw || "", 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  });
  return {
    collectCatalogAll: vi.fn(async () => ({
      status: 200,
      data: { modo: "catalog-all" },
    })),
    buildCatalogAllTmdb: vi.fn(async () => ({
      status: 200,
      data: { modo: "catalog-all-tmdb" },
    })),
    buildCatalogAllTmdbResult: vi.fn(async () => ({
      status: 200,
      data: { modo: "catalog-all-tmdb-result" },
    })),
    parseBudget,
    parseCoverBudget,
    parsePositiveInt,
  };
});

vi.mock("../../src/services/catalogAll", () => ({
  collectCatalogAll: mocks.collectCatalogAll,
  buildCatalogAllTmdb: mocks.buildCatalogAllTmdb,
  buildCatalogAllTmdbResult: mocks.buildCatalogAllTmdbResult,
  parseBudget: mocks.parseBudget,
  parseCoverBudget: mocks.parseCoverBudget,
  parsePositiveInt: mocks.parsePositiveInt,
}));

import {
  catalogAll,
  catalogAllTmdb,
  catalogAllTmdbResult,
} from "../../src/debug/catalogs";

const u = (s: string) => new URL("https://addon.example" + s);

describe("handlers HTTP de /catalog-all*", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("catalogAll pasa ?source y respeta status", async () => {
    const env = makeEnv();
    const res = await catalogAll(u("/catalog-all?source=ok"), env);
    expect(mocks.collectCatalogAll).toHaveBeenCalledWith("ok", env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ modo: "catalog-all" });

    (mocks.collectCatalogAll as any).mockResolvedValueOnce({
      status: 400,
      data: { error: "Unknown ?source=x" },
    });
    const bad = await catalogAll(u("/catalog-all?source=x"), env);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "Unknown ?source=x" });
  });

  it("catalogAllTmdb parsea ?budget y delega en el servicio", async () => {
    const env = makeEnv();
    const res = await catalogAllTmdb(u("/catalog-all-tmdb?source=ok&budget=20"), env);
    expect(mocks.parseBudget).toHaveBeenCalledWith("20");
    expect(mocks.buildCatalogAllTmdb).toHaveBeenCalledWith(
      { source: "ok", budget: 20 },
      env
    );
    expect(await res.json()).toEqual({ modo: "catalog-all-tmdb" });
  });

  it("catalogAllTmdbResult parsea source, budget, cover, tmdb y limit", async () => {
    const env = makeEnv();
    const res = await catalogAllTmdbResult(
      u(
        "/catalog-all-tmdb-result?source=ok&budget=9&cover=5&tmdb=123&limit=10"
      ),
      env
    );
    expect(mocks.parseBudget).toHaveBeenCalledWith("9");
    expect(mocks.parseCoverBudget).toHaveBeenCalledWith("5");
    expect(mocks.parsePositiveInt).toHaveBeenCalledWith("123");
    expect(mocks.parsePositiveInt).toHaveBeenCalledWith("10");
    expect(mocks.buildCatalogAllTmdbResult).toHaveBeenCalledWith(
      { source: "ok", budget: 9, cover: 5, tmdb: 123, limit: 10 },
      env
    );
    expect(await res.json()).toEqual({ modo: "catalog-all-tmdb-result" });
  });

  it("catalogAllTmdbResult con query vacía pasa defaults y nulls", async () => {
    const env = makeEnv();
    await catalogAllTmdbResult(u("/catalog-all-tmdb-result"), env);
    expect(mocks.buildCatalogAllTmdbResult).toHaveBeenCalledWith(
      { source: null, budget: 60, cover: 6, tmdb: null, limit: null },
      env
    );
  });
});