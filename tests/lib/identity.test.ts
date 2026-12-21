import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveIdentity } from "../../src/lib/identity/seriesIdentity";
import { createFakeKV, fakeJsonResponse, makeEnv } from "../helpers/fakeEnv";

const IMDB = "tt50828583";

function tmdbFetch(calls: string[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes(`/find/${IMDB}`)) {
        return fakeJsonResponse({
          tv_results: [
            {
              id: 42,
              name: "보스의 노골적 취향",
              original_name: "보스의 노골적 취향",
              first_air_date: "2024-01-01",
            },
          ],
        });
      }
      if (url.includes("/search/tv")) {
        const q = (new URL(url).searchParams.get("query") || "").toLowerCase();
        return fakeJsonResponse({
          results: q.includes("boss")
            ? [
                {
                  id: 42,
                  name: "What a Boss Wants",
                  original_name: "보스의 노골적 취향",
                  first_air_date: "2024-01-01",
                  origin_country: ["KR"],
                },
              ]
            : [],
        });
      }
      if (url.includes("/tv/42?")) {
        if (url.includes("language=en-US")) {
          return fakeJsonResponse({
            id: 42,
            name: "What a Boss Wants",
            original_name: "보스의 노골적 취향",
            first_air_date: "2024-01-01",
            alternative_titles: { results: [] },
          });
        }
        return fakeJsonResponse({
          id: 42,
          name: "보스의 노골적 취향",
          original_name: "보스의 노골적 취향",
          first_air_date: "2024-01-01",
          poster_path: "/p.jpg",
          backdrop_path: "/b.jpg",
          overview: "desc",
          genres: [],
          number_of_seasons: 1,
          external_ids: { imdb_id: IMDB },
          alternative_titles: {
            results: [
              { title: "BOSS露骨的取向" },
              { title: "Lo que quiere el jefe" },
            ],
          },
        });
      }
      return fakeJsonResponse({ results: [], tv_results: [] });
    })
  );
}

describe("resolveIdentity — nombres alternativos", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("id IMDb incluye el título en-US de TMDB además de es-ES/original/alternativos", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const calls: string[] = [];
    tmdbFetch(calls);
    const env = makeEnv();

    const id = await resolveIdentity(`${IMDB}:1:1`, env);
    expect(id).not.toBeNull();
    expect(id!.key).toBe(`tt:${IMDB}`);
    expect(id!.imdbId).toBe(IMDB);
    expect(id!.tmdbId).toBe(42);
    expect(id!.names).toContain("What a Boss Wants");
    expect(id!.names).toContain("보스의 노골적 취향");
    expect(id!.names).toContain("BOSS露骨的取向");
    expect(id!.names).toContain("Lo que quiere el jefe");
    expect(id!.names[0]).toBe("What a Boss Wants");
    expect(new Set(id!.names).size).toBe(id!.names.length);
    expect(
      calls.some((u) => u.includes(`/tv/42?`) && u.includes("language=en-US"))
    ).toBe(true);
    expect(
      calls.some((u) => u.includes(`/tv/42?`) && u.includes("language=es-ES"))
    ).toBe(true);
    expect(calls.some((u) => u.includes(`/find/${IMDB}`))).toBe(true);
  });

  it("entrada de imdb:v3 sin names completa la identidad vía tmdbSeriesById", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const calls: string[] = [];
    tmdbFetch(calls);
    const kv = createFakeKV();
    kv.store.set(
      `imdb:v3:${IMDB}`,
      JSON.stringify({
        imdbId: IMDB,
        tmdbId: 42,
        name: "보스의 노골적 취향",
        originalName: "보스의 노골적 취향",
        poster: "",
        background: "",
        description: "",
        year: "2024",
      })
    );
    const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });

    const id = await resolveIdentity(`${IMDB}:1:1`, env);
    expect(id!.names).toContain("Lo que quiere el jefe");
    expect(
      calls.some(
        (u) => u.includes("/tv/42?") && u.includes("alternative_titles")
      )
    ).toBe(true);
  });

  it("id de fuente con tmdbId une el nombre del sitio con los nombres TMDB", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const calls: string[] = [];
    tmdbFetch(calls);
    const kv = createFakeKV();
    kv.store.set(
      "seriesinfo:v1:dflix:what-a-boss-wants",
      JSON.stringify({
        seriesId: "dflix:what-a-boss-wants",
        name: "What a Boss Wants",
        year: "2024",
        imdbId: IMDB,
        tmdbId: 42,
      })
    );
    const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });

    const id = await resolveIdentity("dflix:what-a-boss-wants-1x1", env);
    expect(id).not.toBeNull();
    expect(id!.key).toBe(`tt:${IMDB}`);
    expect(id!.names).toContain("What a Boss Wants");
    expect(id!.names).toContain("보스의 노골적 취향");
    expect(id!.names).toContain("Lo que quiere el jefe");
    expect(new Set(id!.names).size).toBe(id!.names.length);
  });

  it("id de fuente sin seriesinfo resuelve identidad TMDB por el slug", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const calls: string[] = [];
    tmdbFetch(calls);
    const env = makeEnv();

    const id = await resolveIdentity("dflix:what-a-boss-wants-1x1", env);
    expect(id).not.toBeNull();
    expect(id!.key).toBe(`tt:${IMDB}`);
    expect(id!.imdbId).toBe(IMDB);
    expect(id!.tmdbId).toBe(42);
    expect(id!.names.some((n) => n.toLowerCase() === "what a boss wants")).toBe(
      true
    );
    expect(calls.some((u) => u.includes("/search/tv"))).toBe(true);
  });
});