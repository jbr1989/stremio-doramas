import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTmdbMeta } from "../../src/lib/tmdb/catalog";
import { tmdbSeriesById } from "../../src/lib/tmdb/client";
import { tmdbLookupByTitle } from "../../src/lib/tmdb/match";
import { createFakeKV, fakeJsonResponse, makeEnv } from "../helpers/fakeEnv";

function setup(handler: (url: URL) => Response) {
  const kv = createFakeKV();
  const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
  const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
    handler(new URL(String(input)))
  );
  vi.stubGlobal("fetch", fetchMock);
  return { kv, env, fetchMock };
}

const fail = (status: number) => fakeJsonResponse({ success: false }, status);

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("tmdbSeriesById: negativos", () => {
  const KEY = "tmdb:series:v2:9";

  it("un 404 se guarda 1 h y la segunda llamada no toca la red", async () => {
    const { kv, env, fetchMock } = setup(() => fail(404));
    expect(await tmdbSeriesById(9, env)).toBeNull();
    expect(kv.ttls.get(KEY)).toBe(3600);
    const before = fetchMock.mock.calls.length;
    expect(await tmdbSeriesById(9, env)).toBeNull();
    expect(fetchMock.mock.calls.length).toBe(before);
  });

  it.each([401, 429, 500])("un HTTP %i no se guarda", async (status) => {
    const { kv, env } = setup(() => fail(status));
    expect(await tmdbSeriesById(9, env)).toBeNull();
    expect(kv.store.size).toBe(0);
  });

  it("un fallo de red o timeout no se guarda", async () => {
    const { kv, env } = setup(() => {
      throw new Error("timeout");
    });
    expect(await tmdbSeriesById(9, env)).toBeNull();
    expect(kv.store.size).toBe(0);
  });
});

describe("tmdbLookupByTitle: candidatos con 404", () => {
  const result = (id: number) => ({ id, name: "Goblin", origin_country: ["KR"] });
  const KEY = "tmdb:find:v2:goblin:";

  it("descarta el candidato y usa el siguiente que puntúa", async () => {
    const { kv, env } = setup((url) => {
      if (url.pathname.endsWith("/search/tv")) {
        return fakeJsonResponse({ results: [result(1), result(2)] });
      }
      return url.pathname.endsWith("/tv/1")
        ? fail(404)
        : fakeJsonResponse({ id: 2, name: "Goblin" });
    });
    expect(await tmdbLookupByTitle("Goblin", undefined, env)).toMatchObject({
      status: "ok",
      series: { tmdbId: 2 },
    });
    expect(kv.ttls.get(KEY)).toBe(30 * 24 * 3600);
  });

  it("si no queda ninguno, el título es missing 1 h, no error", async () => {
    const { kv, env } = setup((url) =>
      url.pathname.endsWith("/search/tv")
        ? fakeJsonResponse({ results: [result(1)] })
        : fail(404)
    );
    expect(await tmdbLookupByTitle("Goblin", undefined, env)).toEqual({
      status: "missing",
    });
    expect(kv.ttls.get(KEY)).toBe(3600);
  });

  it("si el detalle falla por red, sigue siendo error y no se guarda", async () => {
    const { kv, env } = setup((url) =>
      url.pathname.endsWith("/search/tv")
        ? fakeJsonResponse({ results: [result(1)] })
        : fail(500)
    );
    expect(await tmdbLookupByTitle("Goblin", undefined, env)).toEqual({
      status: "error",
    });
    expect(kv.store.has(KEY)).toBe(false);
  });
});

describe("getTmdbMeta: temporadas que fallan", () => {
  const KEY = "tmdb:meta:v1:5";
  const withSeason2 = (second: () => Response) =>
    setup((url) => {
      if (url.pathname.endsWith("/season/1")) {
        return fakeJsonResponse({ episodes: [{ episode_number: 1 }] });
      }
      if (url.pathname.endsWith("/season/2")) return second();
      return fakeJsonResponse({
        id: 5,
        name: "Goblin",
        seasons: [{ season_number: 1 }, { season_number: 2 }],
      });
    });

  it("un fallo marca la ficha como incompleta y no la guarda 7 días", async () => {
    let ok = false;
    const { kv, env } = withSeason2(() =>
      ok ? fakeJsonResponse({ episodes: [{ episode_number: 1 }] }) : fail(500)
    );
    const partial = await getTmdbMeta("tmdb:5", env);
    expect(partial.incomplete).toBe(true);
    expect(partial.meta.videos.map((v: any) => v.id)).toEqual(["tmdb:5:1:1"]);
    expect(kv.store.has(KEY)).toBe(false);

    ok = true;
    const full = await getTmdbMeta("tmdb:5", env);
    expect(full.incomplete).toBeUndefined();
    expect(full.meta.videos).toHaveLength(2);
    expect(kv.ttls.get(KEY)).toBe(7 * 24 * 3600);
  });

  it.each([
    ["vacía", () => fakeJsonResponse({ episodes: [] })],
    ["con 404", () => fail(404)],
  ])("una temporada %s no es un fallo: se guarda", async (_, second) => {
    const { kv, env } = withSeason2(second);
    expect((await getTmdbMeta("tmdb:5", env)).incomplete).toBeUndefined();
    expect(kv.ttls.get(KEY)).toBe(7 * 24 * 3600);
  });
});
