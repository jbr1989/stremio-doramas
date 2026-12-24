import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEnv } from "../helpers/fakeEnv";

const mocks = vi.hoisted(() => {
  const mk = (prefix: string, label: string) => ({
    prefix,
    label,
    siteUrl: `https://${prefix}.example`,
    catalogId: prefix,
    getCatalog: vi.fn(async () => ({ metas: [] })),
    getMeta: vi.fn(async () => ({ meta: null })),
    getStreams: vi.fn(async () => [] as StreamLink[]),
    toEpSlug: (id: string) => id.replace(/^[a-z]+:/, ""),
    buildId: (epSlug: string) => `${prefix}:${epSlug}`,
    isEpisodeId: () => true,
  });
  const a = mk("aaa", "Alfa");
  const b = mk("bbb", "Bravo");
  return {
    a,
    b,
    resolveEmbed: vi.fn(async (): Promise<unknown[]> => [{ kind: "external" }]),
    resolveIdentity: vi.fn(async () => null),
    parseSeasonEpisode: vi.fn(() => ({ s: 1, e: 1 })),
    resolveEpisodeIds: vi.fn(async () => new Map<string, string>()),
  };
});

vi.mock("../../src/registry", () => ({
  SOURCES: [mocks.a, mocks.b],
  sourceByPrefix: (p: string) => (p === "aaa" ? mocks.a : p === "bbb" ? mocks.b : undefined),
}));
vi.mock("../../src/lib/identity/seriesIdentity", () => ({
  resolveIdentity: mocks.resolveIdentity,
  parseSeasonEpisode: mocks.parseSeasonEpisode,
}));
vi.mock("../../src/lib/identity/seriesMatch", () => ({
  resolveEpisodeIds: mocks.resolveEpisodeIds,
}));
vi.mock("../../src/lib/extractors", () => ({
  resolveEmbed: mocks.resolveEmbed,
}));

import { getStreams, sourceRows } from "../../src/services/streams";
import type { StreamLink } from "../../src/lib/types";

describe("paso común de enlaces (StreamLink → StreamObject)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.a.getStreams.mockResolvedValue([]);
    mocks.b.getStreams.mockResolvedValue([]);
  });

  it("(a) un embed idéntico de dos fuentes se extrae UNA vez", async () => {
    const embed = "https://dood.example/e/abc123";
    mocks.a.getStreams.mockResolvedValue([{ source: "aaa", url: embed }]);
    mocks.b.getStreams.mockResolvedValue([
      { source: "bbb", url: "https://dood.example/d/abc123?x=1" },
    ]);
    mocks.resolveEmbed.mockResolvedValue([
      { kind: "direct", url: "https://relay/mp4?u=1", family: "dood", ext: "mp4" },
    ]);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    expect(mocks.resolveEmbed).toHaveBeenCalledTimes(1);
    expect(res.streams).toHaveLength(1);
    // Ambas fuentes cuentan su enlace aunque el embed se extrajo una vez.
    expect(res.sources.map((s) => s.count)).toEqual([1, 1]);
  });

  it("(b) el StreamLink de la fuente se normaliza: solo {source,url} llega al paso común", async () => {
    // La fuente devuelve campos extra; el paso común solo usa source/url y
    // construye el StreamObject desde la fuente del registro (name "Alfa HLS").
    mocks.a.getStreams.mockResolvedValue([
      { source: "aaa", url: "https://cdn/x.m3u8", name: "x", title: "y" } as any,
    ]);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    expect(res.streams[0].name).toBe("Alfa HLS");
    expect(res.streams[0].title).toBe("▶ Alfa");
    expect(mocks.resolveEmbed).not.toHaveBeenCalled();
  });

  it("(b2) SourceBase.getStreams devuelve StreamLink[] {source,url} sin extraer", async () => {
    const { SourceBase } = await import("../../src/sources/base");
    class Probe extends SourceBase {
      readonly prefix = "probe";
      readonly label = "Probe";
      readonly siteUrl = "https://probe.example";
      readonly catalogId = "probe";
      protected buildPageUrl(slug: string) { return `https://probe.example/${slug}`; }
      protected async fetchEpisodePage() { return "<html>"; }
      protected async extractEmbeds() { return ["https://e.example/e/1", ""]; }
    }
    const links = await new Probe().getStreams("probe:serie-1x1", makeEnv());
    expect(links).toEqual([{ source: "probe", url: "https://e.example/e/1" }]);
  });

  it("(c) un embed solo externo produce externalUrl y nunca url", async () => {
    const embed = "https://unknown.example/page/zzz";
    mocks.a.getStreams.mockResolvedValue([{ source: "aaa", url: embed }]);
    mocks.resolveEmbed.mockResolvedValue([{ kind: "external" }]);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    expect(res.streams).toHaveLength(1);
    expect(res.streams[0].externalUrl).toBe(embed);
    expect(res.streams[0]).not.toHaveProperty("url");
  });

  it("(d) una fuente con 0 enlaces genera fila 'no devuelve nada'", async () => {
    mocks.a.getStreams.mockResolvedValue([{ source: "aaa", url: "https://cdn/x.m3u8" }]);
    mocks.b.getStreams.mockResolvedValue([]);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    const rows = sourceRows(res.sources);
    expect(rows).toEqual([
      {
        name: "Bravo",
        title: "❌ No devuelve nada",
        externalUrl: "https://bbb.example",
      },
    ]);
  });

  it("media final de fuente se emite sin extracción y con filename del epSlug", async () => {
    mocks.a.getStreams.mockResolvedValue([{ source: "aaa", url: "https://cdn/v.m3u8" }]);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    expect(mocks.resolveEmbed).not.toHaveBeenCalled();
    expect(res.streams[0]).toMatchObject({
      url: "https://cdn/v.m3u8",
      behaviorHints: { filename: "serie-1x1.m3u8", bingeGroup: "aaa-hls" },
    });
  });
it("StreamLink con server: el título usa ese nombre", async () => {
    mocks.a.getStreams.mockResolvedValue([
      { source: "aaa", url: "https://srv.example/e/abc", server: "XServer" },
    ]);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    const row = res.streams.find((s) => s.externalUrl === "https://srv.example/e/abc");
    expect(row?.title).toContain("XServer");
  });

  it("StreamLink sin server conserva el título de fallback (host)", async () => {
    mocks.a.getStreams.mockResolvedValue([{ source: "aaa", url: "https://srv.example/e/abc" }]);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    const row = res.streams.find((s) => s.externalUrl === "https://srv.example/e/abc");
    expect(row?.title).toContain("srv");
    expect(row?.title).not.toContain("XServer");
  });

  it("(s1) un enlace final con subtítulos emite subtitles {id,url,lang}", async () => {
    mocks.a.getStreams.mockResolvedValue([
      {
        source: "aaa",
        url: "https://cdn/v.m3u8",
        subtitles: [
          { id: "aaa-sub-1", url: "https://subs/es.vtt", lang: "es" },
          { url: "https://subs/en.srt", lang: "en" },
        ],
      },
    ]);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    expect(res.streams[0].subtitles).toEqual([
      { id: "aaa-sub-1", url: "https://subs/es.vtt", lang: "es" },
      { id: "aaa-en-1", url: "https://subs/en.srt", lang: "en" },
    ]);
  });

  it("(s2) un enlace sin subtítulos no lleva la clave subtitles", async () => {
    mocks.a.getStreams.mockResolvedValue([{ source: "aaa", url: "https://cdn/v.m3u8" }]);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    expect(res.streams[0]).not.toHaveProperty("subtitles");
  });

  it("(s3) dedupe: si el primer duplicado no tiene subtítulos, se conservan los del segundo", async () => {
    mocks.a.getStreams.mockResolvedValue([{ source: "aaa", url: "https://cdn/v.m3u8" }]);
    mocks.b.getStreams.mockResolvedValue([
      {
        source: "bbb",
        url: "https://cdn/v.m3u8",
        subtitles: [{ url: "https://subs/es.vtt", lang: "es" }],
      },
    ]);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    expect(res.streams).toHaveLength(1);
    expect(res.streams[0].subtitles).toEqual([
      { id: "aaa-es-0", url: "https://subs/es.vtt", lang: "es" },
    ]);
  });

  it("(s4) el saneado descarta subtítulos sin url o lang string", async () => {
    mocks.a.getStreams.mockResolvedValue([
      {
        source: "aaa",
        url: "https://cdn/v.m3u8",
        subtitles: [
          { url: 1, lang: "es" },
          { url: "https://subs/x.vtt", lang: 2 },
        ],
      } as any,
    ]);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    expect(res.streams[0]).not.toHaveProperty("subtitles");
  });

  it("un embed que lanza NO tumba la respuesta: su fila es externa y el otro se resuelve", async () => {
    const good = "https://dood.example/e/good123";
    const bad = "https://dsvplay.example/e/bad456";
    mocks.a.getStreams.mockResolvedValue([
      { source: "aaa", url: bad },
      { source: "aaa", url: good },
    ]);
    mocks.resolveEmbed.mockImplementation((async (args: { embed: string }) => {
      if (args.embed === bad) throw new Error("internal error");
      return [{ kind: "direct", url: "https://relay/mp4?u=good", family: "dood", ext: "mp4" }];
    }) as any);
    const res = await getStreams("aaa:serie-1x1", makeEnv());
    expect(res.streams).toHaveLength(2);
    expect(res.streams).toContainEqual(
      expect.objectContaining({ url: "https://relay/mp4?u=good" })
    );
    expect(res.streams).toContainEqual({
      externalUrl: bad,
      name: "Alfa 🌐",
      title: "🌐 dsvplay — Alfa",
    });
  });

  it("la forma de StreamLink solo usa source, url, server y subtitles", () => {
    const link: StreamLink = {
      source: "aaa",
      url: "https://x",
      server: "S",
      subtitles: [{ url: "https://s.vtt", lang: "es" }],
    };
    const allowed = new Set(["source", "url", "server", "subtitles"]);
    for (const k of Object.keys(link)) expect(allowed.has(k)).toBe(true);
  });
});
