import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getImdbSeries } from "../../src/lib/identity/imdb";
import { createFakeKV, fakeJsonResponse, makeEnv } from "../helpers/fakeEnv";

const TT = "tt50828583";
const KEY = `imdb:v4:${TT}`;
const HOUR = 3600;
const DAY = 24 * HOUR;

type Reply = () => Response | Promise<Response>;

const http500: Reply = () => fakeJsonResponse({}, 500);
const netError: Reply = () => Promise.reject(new Error("timeout"));
const tmdbEmpty: Reply = () => fakeJsonResponse({ tv_results: [] });
const tmdbHit: Reply = () =>
  fakeJsonResponse({ tv_results: [{ id: 42, name: "Serie", original_name: "Serie" }] });
// Cinemeta responde 200 {} cuando no tiene la serie.
const cineEmpty: Reply = () => fakeJsonResponse({});
const cineHit: Reply = () => fakeJsonResponse({ meta: { name: "Serie", videos: [] } });

let replies: { tmdb: Reply; cinemeta: Reply };
let detailsFail: string | null;
let calls: string[];

function setup(tmdb: Reply, cinemeta: Reply, tmdbKey = "test-key") {
  replies = { tmdb, cinemeta };
  const kv = createFakeKV();
  const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
  return { kv, get: () => getImdbSeries(TT, tmdbKey, env) };
}

describe("getImdbSeries - caché negativa", () => {
  beforeEach(() => {
    calls = [];
    detailsFail = null;
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("cinemeta")) return replies.cinemeta();
        if (url.includes("/find/")) return replies.tmdb();
        if (detailsFail && url.includes(detailsFail)) return http500();
        return fakeJsonResponse({ id: 42, name: "Serie", original_name: "Serie" });
      })
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("ausencia confirmada por TMDB y Cinemeta: negativa de 24 h, sin más red", async () => {
    const { kv, get } = setup(tmdbEmpty, cineEmpty);
    expect(await get()).toBeNull();
    expect(JSON.parse(kv.store.get(KEY)!).name).toBe("");
    expect(kv.ttls.get(KEY)).toBe(DAY);
    const before = calls.length;
    expect(await get()).toBeNull();
    expect(calls.length).toBe(before);
  });

  it("sin TMDB_KEY basta con que Cinemeta confirme la ausencia", async () => {
    const { kv, get } = setup(netError, cineEmpty, "");
    expect(await get()).toBeNull();
    expect(kv.ttls.get(KEY)).toBe(DAY);
    expect(calls.every((u) => u.includes("cinemeta"))).toBe(true);
  });

  it.each<[string, Reply, Reply]>([
    ["TMDB HTTP 500 y Cinemeta vacío", http500, cineEmpty],
    ["TMDB sin red y Cinemeta vacío", netError, cineEmpty],
    ["TMDB vacío y Cinemeta HTTP 500", tmdbEmpty, http500],
    ["TMDB vacío y Cinemeta sin red", tmdbEmpty, netError],
    ["fallan los dos", netError, netError],
  ])("%s: no se cachea y el siguiente intento recupera la serie", async (_n, tmdb, cine) => {
    const { kv, get } = setup(tmdb, cine);
    expect(await get()).toBeNull();
    expect(kv.store.has(KEY)).toBe(false);
    replies.tmdb = tmdbHit;
    expect((await get())?.tmdbId).toBe(42);
    expect(kv.ttls.get(KEY)).toBe(30 * DAY);
  });

  it("ficha de Cinemeta por fallo de TMDB: solo 1 h", async () => {
    const { kv, get } = setup(http500, cineHit);
    expect((await get())?.name).toBe("Serie");
    expect(kv.ttls.get(KEY)).toBe(HOUR);
  });

  it.each(["language=es-ES", "language=en-US"])(
    "ficha de TMDB sin los detalles %s: solo 1 h",
    async (lang) => {
      const { kv, get } = setup(tmdbHit, cineEmpty);
      detailsFail = lang;
      expect((await get())?.tmdbId).toBe(42);
      expect(kv.ttls.get(KEY)).toBe(HOUR);
    }
  );

  it("ficha de Cinemeta con TMDB confirmando que no la tiene: 30 días", async () => {
    const { kv, get } = setup(tmdbEmpty, cineHit);
    expect((await get())?.name).toBe("Serie");
    expect(kv.ttls.get(KEY)).toBe(30 * DAY);
  });
});
