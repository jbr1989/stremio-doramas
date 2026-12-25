import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dlatSource } from "../../src/sources/dooplay/doramas";
import { tudoramaSource } from "../../src/sources/dooplay/tudorama";
import { doramaSubSource } from "../../src/sources/doramasub";
import { kisskhSource } from "../../src/sources/kiss/kisskh";
import type { SourceDef } from "../../src/sources/types";
import { makeEnv } from "../helpers/fakeEnv";

// Las fuentes son singletons: dos getMeta a la vez comparten la instancia. La
// búsqueda TMDB (el await entre leer la ficha y listar episodios) se retiene
// hasta que llegan las dos, así ambas fichas están ya parseadas al continuar.
const PAD = " ".repeat(600);
const posterOf = (slug: string) => `https://img.test/${slug}.jpg`;

const page = (slug: string, body: string) =>
  `<html><head><title>${slug}</title>
  <meta property="og:title" content="${slug}">
  <meta property="og:image" content="${posterOf(slug)}">
  </head><body>${body}${PAD}</body></html>`;

function stubFetch(site: (url: URL) => string) {
  let waiting: (() => void)[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.hostname === "api.themoviedb.org") {
        await new Promise<void>((resolve) => {
          waiting.push(resolve);
          if (waiting.length === 2) {
            waiting.forEach((release) => release());
            waiting = [];
          }
        });
        return new Response(JSON.stringify({ results: [] }));
      }
      return new Response(site(url));
    })
  );
}

async function videosOf(source: SourceDef, ids: string[]) {
  const env = makeEnv({ FETCH_PROXY_URL: "" });
  const results = await Promise.all(
    ids.map((id) => source.getMeta(id, "clave", env))
  );
  return results.map((r) =>
    ((r.meta as any)?.videos ?? []).map((v: any) => ({
      id: v.id,
      thumbnail: v.thumbnail,
    }))
  );
}

describe("getMeta simultáneos sobre el mismo singleton", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("kisskh: cada serie conserva su póster", async () => {
    stubFetch((url) => {
      const id = url.pathname.split("/").pop()!;
      return JSON.stringify({
        title: `Serie ${id}`,
        thumbnail: posterOf(id),
        episodes: [{ id: Number(id) * 10, number: 1 }],
      });
    });
    expect(await videosOf(kisskhSource, ["kisskh:1", "kisskh:2"])).toEqual([
      [{ id: "kisskh:ep:10", thumbnail: posterOf("1") }],
      [{ id: "kisskh:ep:20", thumbnail: posterOf("2") }],
    ]);
  });

  it("dlat: cada serie conserva su póster", async () => {
    stubFetch((url) => {
      const slug = url.pathname.split("/").filter(Boolean).pop()!;
      return page(
        slug,
        `<a href="https://doramaslat.com/episodes/${slug}-1x1/">1</a>`
      );
    });
    expect(await videosOf(dlatSource, ["dlat:goblin", "dlat:vincenzo"])).toEqual([
      [{ id: "dlat:goblin-1x1", thumbnail: posterOf("goblin") }],
      [{ id: "dlat:vincenzo-1x1", thumbnail: posterOf("vincenzo") }],
    ]);
  });

  it("tudorama: cada serie conserva su póster", async () => {
    stubFetch((url) => {
      const slug = url.pathname.split("/").filter(Boolean).pop()!;
      return page(
        slug,
        `<a href="https://tudorama.com/ver/${slug}-s1x1/">1</a>`
      );
    });
    expect(
      await videosOf(tudoramaSource, ["tudorama:goblin", "tudorama:vincenzo"])
    ).toEqual([
      [{ id: "tudorama:goblin-1x1", thumbnail: posterOf("goblin") }],
      [{ id: "tudorama:vincenzo-1x1", thumbnail: posterOf("vincenzo") }],
    ]);
  });

  it("doramasub: cada serie busca sus propios episodios en el feed", async () => {
    stubFetch((url) => {
      if (url.pathname.startsWith("/feeds/")) {
        const q = url.searchParams.get("q")!;
        return (
          JSON.stringify({
            feed: {
              entry: [
                {
                  title: { $t: `${q} capitulo 1` },
                  link: [
                    {
                      rel: "alternate",
                      href: `https://www.doramasub.com/2026/10/${q.toLowerCase()}-capitulo-1.html`,
                    },
                  ],
                },
              ],
            },
          }) + PAD
        );
      }
      return page(url.pathname.split("/").pop()!.replace(".html", ""), "");
    });
    const [goblin, vincenzo] = await videosOf(doramaSubSource, [
      "dsub:2026/10/goblin",
      "dsub:2026/10/vincenzo",
    ]);
    expect(goblin).toEqual([
      {
        id: expect.stringContaining("goblin"),
        thumbnail: posterOf("goblin"),
      },
    ]);
    expect(vincenzo).toEqual([
      {
        id: expect.stringContaining("vincenzo"),
        thumbnail: posterOf("vincenzo"),
      },
    ]);
  });
});