import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ fetchHtml: vi.fn() }));
vi.mock("../../src/lib/fetchHtml", () => ({ fetchHtml: mocks.fetchHtml }));

import { kisskhOrgSource, korgStreamTarget } from "../../src/sources/kiss/kisskhorg";

describe("korgStreamTarget", () => {
  it("serie temporada 1 usa la ficha base", () => {
    expect(korgStreamTarget("korg:ep:good-partner-1x3")).toEqual({
      isMovie: false, base: "good-partner", season: 1, epNum: 3,
      pageSlug: "good-partner", epSlug: "good-partner-1x3",
    });
  });
  it("temporada 2 usa la ficha -season-2 y conserva S2", () => {
    const t = korgStreamTarget("korg:ep:good-partner-2x1");
    expect(t.pageSlug).toBe("good-partner-season-2");
    expect(t.season).toBe(2);
    expect(t.epNum).toBe(1);
    expect(t.epSlug).toBe("good-partner-2x1");
  });
  it("película: 1x1 sobre la ficha de película", () => {
    expect(korgStreamTarget("korg:movie:love-arumirai")).toEqual({
      isMovie: true, base: "love-arumirai", season: 1, epNum: 1,
      pageSlug: "love-arumirai", epSlug: "love-arumirai-1x1",
    });
  });
});

describe("korg getStreams", () => {
  beforeEach(() => mocks.fetchHtml.mockReset());

  // Mock por URL: cada página con su post id, cada post con su feed.
  function mockSite(posts: Record<string, string>, feeds: Record<string, string>) {
    mocks.fetchHtml.mockImplementation(async (rawUrl?: string) => {
      const url = String(rawUrl ?? "");
      const feed = url.match(/posts\/default\/(\d+)/);
      if (feed) {
        const content = feeds[feed[1]];
        if (content === undefined) throw new Error("no feed");
        return JSON.stringify({ entry: { content: { "$t": content } } });
      }
      const slug = url.match(/\/(?:tvshows|movies)\/([^/]+)\//)?.[1] || "";
      const pid = posts[slug];
      if (!pid) return "<html></html>";
      return `<html><div data-post-id="${pid}"></div></html>`;
    });
  }

  it("2x1 pide la ficha -season-2 y devuelve su episodio 1 (no el 1x1)", async () => {
    mockSite(
      { "good-partner": "111", "good-partner-season-2": "222" },
      {
        "111": "https://s1.example/ep1.mp4|Languages|\nhttps://s1.example/en.vtt; https://s1.example/ep2.mp4|Languages|",
        "222": "https://s2.example/ep1.mp4|Languages|",
      }
    );
    const r = await kisskhOrgSource.getStreams("korg:ep:good-partner-2x1", {} as any);
    const urls = r.streams.map((s: any) => s.url ?? s.externalUrl ?? "");
    expect(urls.join(" ")).toContain("s2.example/ep1.mp4");
    expect(urls.join(" ")).not.toContain("s1.example");
    expect(mocks.fetchHtml.mock.calls.map((c) => c[0]).join(" ")).toContain("good-partner-season-2");
  });

  it("película usa el feed de Blogger, no el iframe", async () => {
    mockSite({ "love-arumirai": "333" }, { "333": "https://m.example/movie.mp4|Languages|" });
    const r = await kisskhOrgSource.getStreams("korg:movie:love-arumirai", {} as any);
    expect(JSON.stringify(r.streams)).toContain("m.example/movie.mp4");
  });
});
