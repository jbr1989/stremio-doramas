import { afterEach, describe, expect, it, vi } from "vitest";
import { tmdbCachedByTitle, tmdbLookupByTitle } from "../../src/lib/tmdb/match";
import { makeEnv, fakeJsonResponse, createFakeKV } from "../helpers/fakeEnv";

type FetchCall = { url: string };

function mockFetch(
  handler: (url: string) => Response | Promise<Response>
): FetchCall[] {
  const calls: FetchCall[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push({ url });
      return handler(url);
    })
  );
  return calls;
}

function seriesDetail(id: number, name: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    name,
    original_name: String(extra.original_name ?? name),
    first_air_date: "2024-01-01",
    poster_path: "/p.jpg",
    backdrop_path: "/b.jpg",
    overview: "desc",
    genres: [{ name: "Drama" }],
    number_of_seasons: 1,
    external_ids: { imdb_id: "tt1234567" },
    alternative_titles: { results: [] },
    ...extra,
  };
}

describe("tmdbLookupByTitle (fetch y KV mockeados)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("acierta por score, guarda la ficha y la segunda llamada sale de KV", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const kv = createFakeKV();
    const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
    const calls = mockFetch((url) => {
      if (url.includes("/search/tv")) {
        return fakeJsonResponse({
          results: [
            {
              id: 100,
              name: "Goblin",
              original_name: "Goblin",
              first_air_date: "2016-12-02",
              origin_country: ["KR"],
            },
          ],
        });
      }
      if (url.includes("/tv/100?")) return fakeJsonResponse(seriesDetail(100, "Goblin"));
      return fakeJsonResponse({ results: [] });
    });

    const res = await tmdbLookupByTitle("Goblin", "2016", env);
    expect(res.status).toBe("ok");
    if (res.status !== "ok") return;
    expect(res.series.tmdbId).toBe(100);
    expect(res.score).toBe(1);
    expect(res.via).toBe("score");
    expect(res.series.matchVia).toBe("score");
    expect(calls.length).toBeGreaterThanOrEqual(2);

    const key = "tmdb:find:v2:goblin:2016";
    expect(kv.store.has(key)).toBe(true);
    expect(kv.ttls.get(key)).toBe(30 * 24 * 3600);

    const before = calls.length;
    const second = await tmdbLookupByTitle("Goblin", "2016", env);
    expect(second.status).toBe("ok");
    expect(calls.length).toBe(before);
  });

  it("acepta un único resultado de país del addon como via single", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const env = makeEnv();
    mockFetch((url) => {
      if (url.includes("/search/tv")) {
        const q = new URL(url).searchParams.get("query") || "";
        if (q === "Grupo de Estudio") {
          return fakeJsonResponse({
            results: [
              {
                id: 200,
                name: "Study Group",
                original_name: "Study Group",
                first_air_date: "2024-01-01",
                origin_country: ["KR"],
              },
            ],
          });
        }
        return fakeJsonResponse({ results: [] });
      }
      if (url.includes("/tv/200?")) {
        return fakeJsonResponse(seriesDetail(200, "Study Group"));
      }
      return fakeJsonResponse({ results: [] });
    });

    const res = await tmdbLookupByTitle("Grupo de Estudio", undefined, env);
    expect(res.status).toBe("ok");
    if (res.status !== "ok") return;
    expect(res.via).toBe("single");
    expect(res.series.tmdbId).toBe(200);
    expect(res.series.matchVia).toBe("single");
  });

  it("usa la pista de slug con via slug solo sobre fichas del país del addon", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const env = makeEnv();
    mockFetch((url) => {
      if (url.includes("/search/tv")) {
        const q = new URL(url).searchParams.get("query") || "";
        if (q.toLowerCase().includes("yunchus")) {
          return fakeJsonResponse({
            results: [
              {
                id: 300,
                name: "Yunchu's Vengeance",
                original_name: "Yunchu's Vengeance",
                first_air_date: "2024-01-01",
                origin_country: ["KR"],
              },
            ],
          });
        }
        return fakeJsonResponse({ results: [] });
      }
      if (url.includes("/tv/300?")) {
        return fakeJsonResponse(seriesDetail(300, "Yunchu's Vengeance"));
      }
      return fakeJsonResponse({ results: [] });
    });

    const res = await tmdbLookupByTitle(
      "La Venganza de Yunchu",
      undefined,
      env,
      "yunchus-vengeance"
    );
    expect(res.status).toBe("ok");
    if (res.status !== "ok") return;
    expect(res.via).toBe("slug");
    expect(res.series.tmdbId).toBe(300);
  });

  it("cachea missing y la segunda llamada no toca la red", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const kv = createFakeKV();
    const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
    const calls = mockFetch(() => fakeJsonResponse({ results: [] }));

    const res = await tmdbLookupByTitle("Serie Inexistente", undefined, env);
    expect(res).toEqual({ status: "missing" });
    const key = "tmdb:find:v2:serie inexistente:";
    expect(JSON.parse(kv.store.get(key)!)).toEqual({ missing: true });
    expect(kv.ttls.get(key)).toBe(24 * 3600);

    const before = calls.length;
    const second = await tmdbLookupByTitle("Serie Inexistente", undefined, env);
    expect(second).toEqual({ status: "missing" });
    expect(calls.length).toBe(before);
  });

  it("un fallo de red devuelve error y no escribe negativo en KV", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const kv = createFakeKV();
    const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      })
    );

    const res = await tmdbLookupByTitle("Falla Red", undefined, env);
    expect(res).toEqual({ status: "error" });
    expect(kv.store.size).toBe(0);
  });

  it("sin TMDB_KEY devuelve error", async () => {
    const env = makeEnv({ TMDB_KEY: "" });
    expect(await tmdbLookupByTitle("Goblin", undefined, env)).toEqual({
      status: "error",
    });
  });

  describe("títulos sin letras latinas", () => {
    const goblin = {
      id: 400,
      name: "Goblin",
      original_name: "도깨비",
      first_air_date: "2016-12-02",
      origin_country: ["KR"],
    };

    it("un missing no se comparte con otro título del mismo año", async () => {
      const kv = createFakeKV();
      const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
      const calls = mockFetch(() => fakeJsonResponse({ results: [] }));

      await tmdbLookupByTitle("도깨비", "2016", env);
      expect([...kv.store.keys()]).toEqual(["tmdb:find:v2:도깨비:2016"]);
      expect(await tmdbCachedByTitle("도깨비", "2016", env)).toBe("missing");
      expect(await tmdbCachedByTitle("琅琊榜", "2016", env)).toBeNull();

      const before = calls.length;
      await tmdbLookupByTitle("琅琊榜", "2016", env);
      expect(calls.length).toBeGreaterThan(before);
    });

    it("una ficha resuelta por slug no se sirve a otro título", async () => {
      const kv = createFakeKV();
      const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
      mockFetch((url) => {
        if (url.includes("/search/tv")) {
          const q = new URL(url).searchParams.get("query");
          return fakeJsonResponse({ results: q === "goblin" ? [goblin] : [] });
        }
        return fakeJsonResponse(
          seriesDetail(400, "Goblin", { original_name: "도깨비" })
        );
      });

      const first = await tmdbLookupByTitle("도깨비", "2016", env, "goblin");
      expect(first).toMatchObject({ status: "ok", via: "slug" });
      expect(await tmdbCachedByTitle("도깨비", "2016", env)).toMatchObject({
        tmdbId: 400,
      });
      expect(await tmdbCachedByTitle("琅琊榜", "2016", env)).toBeNull();
      expect(await tmdbLookupByTitle("琅琊榜", "2016", env)).toEqual({
        status: "missing",
      });
    });

    it("un título sin letras ni números no escribe caché", async () => {
      const kv = createFakeKV();
      const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
      mockFetch(() => fakeJsonResponse({ results: [] }));
      expect(await tmdbLookupByTitle("!!!", "2016", env)).toEqual({
        status: "missing",
      });
      expect(kv.store.size).toBe(0);
    });
  });

  describe("negativos con título base compartido", () => {
    const setup = () => {
      const kv = createFakeKV();
      const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
      // Solo la consulta exacta de este título devuelve ficha.
      const calls = mockFetch((url) => {
        if (url.includes("/search/tv")) {
          const q = new URL(url).searchParams.get("query");
          return fakeJsonResponse({
            results:
              q === "Moonlit Garden: Second Bloom"
                ? [{ id: 500, name: "Second Bloom Garden", origin_country: ["KR"] }]
                : [],
          });
        }
        return fakeJsonResponse(seriesDetail(500, "Second Bloom Garden"));
      });
      return { kv, env, calls };
    };

    it("el missing de un subtítulo no bloquea a otro ni al título base", async () => {
      const { kv, env, calls } = setup();
      const first = "Moonlit Garden: First Snow";
      expect(await tmdbLookupByTitle(first, "2024", env)).toEqual({
        status: "missing",
      });
      expect([...kv.store.keys()]).toEqual([
        "tmdb:find:v2:moonlit garden first snow:2024",
      ]);
      expect(await tmdbCachedByTitle("Moonlit Garden", "2024", env)).toBeNull();

      const before = calls.length;
      expect(await tmdbLookupByTitle(first, "2024", env)).toEqual({
        status: "missing",
      });
      expect(calls.length).toBe(before);

      expect(
        await tmdbLookupByTitle("Moonlit Garden: Second Bloom", "2024", env)
      ).toMatchObject({ status: "ok", series: { tmdbId: 500 } });
    });

    it("un missing ya guardado en la clave base no responde por el subtítulo", async () => {
      const { kv, env } = setup();
      kv.store.set(
        "tmdb:find:v2:moonlit garden:2024",
        JSON.stringify({ missing: true })
      );
      const title = "Moonlit Garden: Second Bloom";
      expect(await tmdbCachedByTitle(title, "2024", env)).toBeNull();
      expect(await tmdbLookupByTitle(title, "2024", env)).toMatchObject({
        status: "ok",
      });
    });

    it("un acierto del título base sigue sirviendo al subtítulo sin red", async () => {
      const kv = createFakeKV();
      const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
      const calls = mockFetch((url) =>
        url.includes("/search/tv")
          ? fakeJsonResponse({
              results: [
                { id: 600, name: "Moonlit Garden", origin_country: ["KR"] },
              ],
            })
          : fakeJsonResponse(seriesDetail(600, "Moonlit Garden"))
      );
      await tmdbLookupByTitle("Moonlit Garden", "2024", env);
      const before = calls.length;
      expect(
        await tmdbLookupByTitle("Moonlit Garden: First Snow", "2024", env)
      ).toMatchObject({ status: "ok", series: { tmdbId: 600 } });
      expect(calls.length).toBe(before);
    });
  });
});
