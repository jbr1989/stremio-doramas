import { describe, expect, it, vi } from "vitest";
import { resolveEpisodeSlug } from "../../src/lib/slugmap";
import { resolveSourceEpisode } from "../../src/lib/identity/seriesMatch";
import { makeEnv } from "../helpers/fakeEnv";

// "mi" no es stopword: 2 de 3 palabras = 0,67, por debajo del mínimo 0,75.
const OTHER = "Mi vecino secreto";
const SAME = "Mi jefe secreto";

describe("mínimo de coincidencia de series (0,75)", () => {
  const bySlug = (name: string) =>
    resolveEpisodeSlug(
      {
        site: "test",
        searchSeries: async () => [name.toLowerCase().replace(/ /g, "-")],
        fetchEpisodes: async (slug) => [{ s: 1, e: 1, epSlug: `${slug}-ep-1` }],
      },
      "mi-jefe-secreto-1x1",
      makeEnv()
    );

  it("slugmap descarta 2 palabras de 3 y acepta la serie correcta", async () => {
    expect(await bySlug(OTHER)).toBeNull();
    expect(await bySlug(SAME)).toBe("mi-jefe-secreto-ep-1");
  });

  const byIdentity = (name: string) =>
    resolveSourceEpisode(
      {
        prefix: "test",
        getCatalog: vi.fn(async () => ({ metas: [{ id: "test:x", name }] })),
        getMeta: vi.fn(async () => ({
          meta: { videos: [{ id: "test:x-1x1", season: 1, episode: 1 }] },
        })),
      } as any,
      { key: "tmdb1", names: [SAME] } as any,
      { s: 1, e: 1 } as any,
      makeEnv()
    );

  it("seriesMatch descarta 2 palabras de 3 y acepta la serie correcta", async () => {
    expect(await byIdentity(OTHER)).toEqual({ id: null, reason: "no-series" });
    expect(await byIdentity(SAME)).toEqual({ id: "test:x-1x1", reason: "ok" });
  });
});