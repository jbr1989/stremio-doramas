import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveStreamLinks } from "../../src/services/streams";
import { tudoramaSource } from "../../src/sources/dooplay/tudorama";
import { makeEnv } from "../helpers/fakeEnv";

const pad = " ".repeat(600);

/** tudorama.com con un servidor por episodio; `name` lo decide el test. */
function stubSite(name: (postId: string) => string | undefined) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith("/admin-ajax.php")) {
        const id = new URLSearchParams(String(init?.body)).get("post_id")!;
        return new Response(
          JSON.stringify([{ url: `https://voe.sx/e/${id}`, name: name(id) }])
        );
      }
      const id = url.pathname.match(/serie-(\d+)-/)?.[1];
      return new Response(
        `<div data-id="${id}" data-nonce="abc123"></div>${pad}`
      );
    })
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("nombre del servidor en los enlaces externos", () => {
  const env = makeEnv({ FETCH_PROXY_URL: "", RELAY_ENABLED: "" });

  it("Tudorama: dos peticiones simultáneas conservan sus nombres", async () => {
    stubSite((id) => `Servidor ${id}`);
    const res = await Promise.all(
      ["1", "2"].map((n) =>
        tudoramaSource.getStreams(`tudorama:serie-${n}-1x1`, env)
      )
    );
    expect(res).toEqual([
      [{ source: "tudorama", url: "https://voe.sx/e/1", server: "Servidor 1" }],
      [{ source: "tudorama", url: "https://voe.sx/e/2", server: "Servidor 2" }],
    ]);
  });

  it("Tudorama: sin nombre no inventa uno", async () => {
    stubSite(() => undefined);
    const [link] = await tudoramaSource.getStreams("tudorama:serie-1-1x1", env);
    expect(link.url).toBe("https://voe.sx/e/1");
    expect(link.server).toBeUndefined();
  });

  // Con las fuentes reales del registro: el fallo venía de llamar a un método
  // de la fuente sin su `this`, algo que las fuentes simuladas no reproducen.
  it.each([
    ["dlat", undefined, "🌐 voe — Doramas Latino"],
    ["dyt", undefined, "🌐 voe — DoramasYT"],
    ["tudorama", "Voe HD", "🌐 Voe HD — TuDorama"],
  ])("%s con servidor %s muestra «%s»", async (source, server, title) => {
    const url = "https://voe.sx/e/abc123";
    const streams = await resolveStreamLinks([{ links: [{ source, url, server }] }], {
      env,
      epSlug: "serie-1x1",
      budgetMs: 3000,
    });
    expect(streams).toEqual([
      { externalUrl: url, name: expect.stringContaining("🌐"), title },
    ]);
  });
});