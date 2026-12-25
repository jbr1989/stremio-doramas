import { afterEach, describe, expect, it, vi } from "vitest";
import { tudoramaSource } from "../../src/sources/dooplay/tudorama";

const pad = " ".repeat(400); // racerFetch descarta cuerpos < 300
const series = (slug: string) =>
  `<a href="/ver/${slug}-s1x7/">1x7</a><a href="/ver/${slug}-s2x7/">2x7</a>${pad}`;

/** Simula tudorama.com: buscador, ficha con dos temporadas y páginas /ver/. */
function stubSite(slug: string, episodePages: Record<string, string>) {
  const visited: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      visited.push(url.pathname);
      const body = url.searchParams.has("s")
        ? `<a href="/serie/${slug}/">x</a>${pad}`
        : url.pathname === `/serie/${slug}/`
        ? series(slug)
        : episodePages[url.pathname];
      return body
        ? new Response(body, { status: 200 })
        : new Response("", { status: 404 });
    })
  );
  return visited;
}

const fetchPage = (slug: string): Promise<string> =>
  (tudoramaSource as any).fetchEpisodePage(slug, {});

afterEach(() => vi.unstubAllGlobals());

describe("Tudorama: rescate de slug con varias temporadas", () => {
  it("resuelve un slug ajeno a la temporada pedida", async () => {
    stubSite("signal-kr", {
      "/ver/signal-kr-s1x7/": `S1E7${pad}`,
      "/ver/signal-kr-s2x7/": `S2E7${pad}`,
    });
    expect(await fetchPage("signal-2x7")).toContain("S2E7");
    expect(await fetchPage("signal-1x7")).toContain("S1E7");
  });

  it("si la página de S2 no carga, no abre el episodio de S1", async () => {
    const visited = stubSite("signal", {
      "/ver/signal-s1x7/": `S1E7${pad}`,
    });
    expect(await fetchPage("signal-2x7")).toBe("");
    expect(visited).toContain("/serie/signal/"); // el rescate sí corrió
    expect(visited).not.toContain("/ver/signal-s1x7/");
  });
});