import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEnv } from "../helpers/fakeEnv";

const mocks = vi.hoisted(() => {
  const getStreams = vi.fn(async () => [
    { source: "kclub", url: "https://cdn/ok.m3u8" },
  ]);
  const source = {
    prefix: "kclub",
    label: "KissKH Club",
    siteUrl: "https://kisskh.club",
    catalogId: "kisskhclub",
    getCatalog: vi.fn(async () => ({ metas: [] })),
    getMeta: vi.fn(async () => ({ meta: null })),
    getStreams,
    toEpSlug: (id: string) => id.replace(/^kclub:/, ""),
    buildId: (epSlug: string) => `kclub:${epSlug}`,
    isEpisodeId: () => true,
  };
  return {
    source,
    getStreams,
    sourceByPrefix: vi.fn((prefix: string) =>
      prefix === "kclub" ? source : undefined
    ),
    resolveIdentity: vi.fn(async () => ({
      key: "tt:tt50828583",
      names: ["보스의 노골적 취향", "What a Boss Wants"],
      imdbId: "tt50828583",
      tmdbId: 326975,
    })),
    parseSeasonEpisode: vi.fn(() => ({ s: 1, e: 1 })),
    resolveEpisodeIds: vi.fn(async () => new Map<string, string>()),
  };
});

vi.mock("../../src/registry", () => ({
  SOURCES: [mocks.source],
  sourceByPrefix: mocks.sourceByPrefix,
}));
vi.mock("../../src/lib/identity/seriesIdentity", () => ({
  resolveIdentity: mocks.resolveIdentity,
  parseSeasonEpisode: mocks.parseSeasonEpisode,
}));
vi.mock("../../src/lib/identity/seriesMatch", () => ({
  resolveEpisodeIds: mocks.resolveEpisodeIds,
}));

import { getStreams } from "../../src/services/streams";

describe("getStreams — fallback de epSlug para ids sin fuente", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("un id IMDb sin resolución usa el slug del primer nombre ASCII válido", async () => {
    const env = makeEnv();
    const res = await getStreams("tt50828583:1:1", env);
    expect(mocks.resolveIdentity).toHaveBeenCalledWith("tt50828583:1:1", env);
    expect(mocks.resolveEpisodeIds).toHaveBeenCalled();
    expect(mocks.getStreams).toHaveBeenCalledWith(
      "kclub:what-a-boss-wants-1x1",
      env
    );
    expect(res.streams).toEqual([
      expect.objectContaining({
        url: "https://cdn/ok.m3u8",
        name: "KissKH Club HLS",
        behaviorHints: expect.objectContaining({
          filename: "what-a-boss-wants-1x1.m3u8",
          bingeGroup: "kclub-hls",
        }),
      }),
    ]);
    expect(res.sources).toEqual([
      {
        prefix: "kclub",
        label: "KissKH Club",
        siteUrl: "https://kisskh.club",
        count: 1,
        ok: true,
      },
    ]);
  });

  it("un id de fuente No usa el slug derivado de la identidad para el fallback", async () => {
    // Con prefijo kclub, sourceByPrefix existe: se usa su toEpSlug.
    const env = makeEnv();
    await getStreams("kclub:serie-1x1", env);
    expect(mocks.getStreams).toHaveBeenCalledWith("kclub:serie-1x1", env);
  });
});
