import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHtml } from "../../src/lib/fetchHtml";
import { isCfChallenge } from "../../src/lib/render";
import type { Env } from "../../src/lib/types";

const PAD = "<p>contenido</p>".repeat(60);
const CHALLENGE = `<html><head><title>Just a moment...</title></head><body>${PAD}<script>window._cf_chl_opt={cvId:"3"};</script></body></html>`;
// Página normal tras Cloudflare: lleva el script JSD, que no es un reto.
const REAL = `<html><head><title>Doramas</title></head><body>${PAD}<script>window.__CF$cv$params={r:"1"};a.src='/cdn-cgi/challenge-platform/scripts/jsd/main.js';</script></body></html>`;

const PROXY = "https://relay.test/fetch";
const RENDER = "https://api.cloudflare.com/";
const PROXY_ENV = { FETCH_PROXY_URL: PROXY } as unknown as Env;
const RENDER_ENV = { CF_ACCOUNT_ID: "acc", CF_API_TOKEN: "tok" } as unknown as Env;

/** Responde según la ruta de captura y anota el orden de las llamadas. */
function stubFetch(routes: { direct: string; proxy?: string; render?: string }) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.startsWith(RENDER)) {
        calls.push("render");
        return Response.json({ result: routes.render ?? "" });
      }
      if (url.startsWith(PROXY)) {
        calls.push("proxy");
        // Más lento que el directo: el reto llega primero a la carrera.
        await new Promise((resolve) => setTimeout(resolve, 10));
        return new Response(routes.proxy ?? "", { status: 200 });
      }
      if (/allorigins|codetabs|corsproxy/.test(url)) {
        calls.push("public");
        return new Response("", { status: 503 });
      }
      calls.push("direct");
      return new Response(routes.direct, { status: 200 });
    })
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("isCfChallenge", () => {
  it("reconoce el reto, también con el título traducido", () => {
    expect(isCfChallenge(CHALLENGE)).toBe(true);
    expect(isCfChallenge(CHALLENGE.replace("Just a moment...", "Un momento…"))).toBe(true);
    expect(
      isCfChallenge('<script src="/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1"></script>')
    ).toBe(true);
  });

  it("no confunde una página normal con el script JSD de Cloudflare", () => {
    expect(isCfChallenge(REAL)).toBe(false);
  });
});

describe("fetchHtml ante un reto servido con 200", () => {
  it("el reto del directo no gana la carrera al HTML bueno del relay", async () => {
    stubFetch({ direct: CHALLENGE, proxy: REAL });
    expect(await fetchHtml("https://doramaslat.com/", PROXY_ENV)).toBe(REAL);
  });

  it("si el directo da un reto, escala a Browser Rendering", async () => {
    const calls = stubFetch({ direct: CHALLENGE, render: REAL });
    expect(await fetchHtml("https://doramaslat.com/", RENDER_ENV)).toBe(REAL);
    expect(calls).toEqual(["direct", "render"]);
  });

  it("falla si todas las vías devuelven un reto", async () => {
    const calls = stubFetch({ direct: CHALLENGE, render: CHALLENGE });
    await expect(fetchHtml("https://doramaslat.com/", RENDER_ENV)).rejects.toThrow(
      "All fetch strategies failed"
    );
    expect(calls).toEqual(["direct", "render", "public", "public", "public"]);
  });

  it("host de reto: si el render da un reto, prueba el directo", async () => {
    const calls = stubFetch({ direct: REAL, render: CHALLENGE });
    expect(await fetchHtml("https://playmogo.com/e/abc", RENDER_ENV)).toBe(REAL);
    expect(calls).toEqual(["render", "direct"]);
  });

  it("host de reto: rechaza el reto del directo", async () => {
    stubFetch({ direct: CHALLENGE });
    await expect(fetchHtml("https://playmogo.com/e/abc")).rejects.toThrow("challenge");
  });
});
