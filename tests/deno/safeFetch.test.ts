import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handler } from "../../deno/handler";

const BASE = "https://proxy.test";
const EVIL = "http://interno.example/privado?x=.m3u8";
const M3U8 = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nv/index.m3u8\n";
const upstream = vi.fn();
let routes: Record<string, () => Response>;

const embed = (url: string) =>
  handler(new Request(`${BASE}/embed?url=${encodeURIComponent(url)}`), { relayEnabled: true });
const hls = (url: string) =>
  handler(new Request(`${BASE}/hls?u=${encodeURIComponent(url)}`), { relayEnabled: true });
const redirect = (to: string) => () => new Response(null, { status: 302, headers: { Location: to } });
const requested = () => upstream.mock.calls.map((c) => String(c[0]));
// Script p.a.c.k.e.r mínimo: sin diccionario, el payload sale tal cual.
const packed = (js: string) => `eval(function(p,a,c,k,e,d){}('${js}',10,0,''.split('|')))`;

beforeEach(() => {
  routes = {};
  upstream.mockReset();
  upstream.mockImplementation(async (url: string) => {
    const route = routes[String(url)];
    if (!route) throw new Error(`petición inesperada: ${url}`);
    return route();
  });
  vi.stubGlobal("fetch", upstream);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Cada caso: página que controla el upstream y cómo declara el master.
const SITES = [
  { name: "streamwish", embedUrl: "https://streamwish.to/e/abc123", page: "https://streamwish.to/e/abc123",
    html: (m: string) => `file:"${m}"`, master: "https://x.premilkyway.com/a/master.m3u8" },
  { name: "morencius", embedUrl: "https://morencius.com/embed/abc123", page: "https://morencius.com/embed/abc123",
    html: (m: string) => packed(`{"hls2":"${m}"}`), master: "https://x.acek-cdn.com/a/master.m3u8" },
  { name: "savefiles", embedUrl: "https://savefiles.com/abc123", page: "https://streamhls.to/dl",
    html: (m: string) => `sources: ["${m}"]`, master: "https://x.savefiles.com/a/master.m3u8" },
];

describe.each(SITES)("master de $name", ({ embedUrl, page, html, master }) => {
  it("sirve el master de un CDN permitido", async () => {
    routes = { [page]: () => new Response(html(master)), [master]: () => new Response(M3U8) };
    const res = await embed(embedUrl);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain(encodeURIComponent(new URL("v/index.m3u8", master).href));
  });

  it.each([EVIL, "https://interno.example/a.m3u8", master.replace("https:", "http:")])(
    "rechaza %s sin pedirlo",
    async (target) => {
      routes = { [page]: () => new Response(html(target)) };
      expect((await embed(embedUrl)).status).toBe(403);
      expect(requested()).toEqual([page]);
    }
  );

  it("rechaza la redirección del CDN a un host no permitido", async () => {
    routes = { [page]: () => new Response(html(master)), [master]: redirect(EVIL) };
    expect((await embed(embedUrl)).status).toBe(403);
    expect(requested()).toEqual([page, master]);
  });
});

describe("redirecciones", () => {
  it("un dominio streamwish-* registrado por un tercero se rechaza sin red", async () => {
    expect((await embed("https://streamwish-loquesea.com/e/abc123")).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("el embed no puede redirigir fuera de la familia", async () => {
    const page = "https://streamwish.to/e/abc123";
    routes = { [page]: redirect("https://interno.example/") };
    expect((await embed(page)).status).toBe(403);
    expect(requested()).toEqual([page]);
  });

  it("el embed puede redirigir a otro espejo de la familia", async () => {
    const master = "https://x.premilkyway.com/master.m3u8";
    routes = {
      "https://streamwish.to/e/abc123": redirect("https://embedwish.com/e/abc123"),
      "https://embedwish.com/e/abc123": () => new Response(`file:"${master}"`),
      [master]: () => new Response(M3U8),
    };
    expect((await embed("https://streamwish.to/e/abc123")).status).toBe(200);
  });

  it("/hls rechaza la redirección a un host no permitido", async () => {
    const start = "https://x.premilkyway.com/a.m3u8";
    routes = { [start]: redirect(EVIL) };
    expect((await hls(start)).status).toBe(403);
    expect(requested()).toEqual([start]);
  });

  it("/hls resuelve las rutas relativas contra la URL final", async () => {
    const start = "https://x.premilkyway.com/a.m3u8";
    routes = { [start]: redirect("https://y.premilkyway.com/b/c.m3u8"), "https://y.premilkyway.com/b/c.m3u8": () => new Response(M3U8) };
    const res = await hls(start);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain(encodeURIComponent("https://y.premilkyway.com/b/v/index.m3u8"));
  });

  it("corta los bucles de redirección", async () => {
    const start = "https://x.premilkyway.com/a.m3u8";
    routes = { [start]: redirect(start) };
    expect((await hls(start)).status).toBe(502);
    expect(upstream).toHaveBeenCalledTimes(6);
  });
});

describe("VOE", () => {
  const CODE = "abc123def456";
  const start = `https://voe.sx/e/${CODE}`;
  const player = `https://espejo-rotativo.com/e/${CODE}`;
  const master = "https://x.latencywriter-uplink.com/a/master.m3u8";
  const hop = (to: string) => () => new Response(`<script>window.location.href = '${to}';</script>`);
  // Inverso de decodeVoePayload: JSON → b64 → invertir → +3 → b64 → ROT13.
  const page = (source: string) => () => {
    const b64 = btoa(JSON.stringify({ file_code: CODE, source }));
    const shifted = [...b64].reverse().map((c) => String.fromCharCode(c.charCodeAt(0) + 3)).join("");
    const payload = btoa(shifted).replace(/[a-zA-Z]/g, (c) => {
      const base = c <= "Z" ? 65 : 97;
      return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
    });
    return new Response(`<script type="application/json">["${payload}"]</script>`);
  };

  it("sigue el salto a un espejo y sirve el master", async () => {
    routes = { [start]: hop(player), [player]: page(master), [master]: () => new Response(M3U8) };
    const res = await embed(start);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain(encodeURIComponent("https://x.latencywriter-uplink.com/a/v/index.m3u8"));
    expect(text).toContain(encodeURIComponent("https://espejo-rotativo.com/"));
  });

  const BAD_PAGES = [
    `http://espejo.com/e/${CODE}`,
    `https://espejo.com:8443/e/${CODE}`,
    `https://127.0.0.1/e/${CODE}`,
    `https://[::1]/e/${CODE}`,
    `https://localhost/e/${CODE}`,
    `https://metadata.internal/e/${CODE}`,
    "https://espejo.com/privado",
    "https://espejo.com/e/otrocodigo99",
  ];
  it.each(BAD_PAGES)("no salta a %s, ni por JavaScript ni por 302", async (target) => {
    for (const via of [hop(target), redirect(target)]) {
      upstream.mockClear();
      routes = { [start]: via };
      expect((await embed(start)).status).toBe(403);
      expect(requested()).toEqual([start]);
    }
  });

  it("rechaza un master fuera de la allowlist sin pedirlo", async () => {
    routes = { [start]: page("https://interno.example/a.m3u8") };
    expect((await embed(start)).status).toBe(403);
    expect(requested()).toEqual([start]);
  });

  it("rechaza la redirección del CDN a un host no permitido", async () => {
    routes = { [start]: page(master), [master]: redirect(EVIL) };
    expect((await embed(start)).status).toBe(403);
    expect(requested()).toEqual([start, master]);
  });

  it("resuelve las rutas relativas contra la URL final del master", async () => {
    const final = "https://y.latencywriter-uplink.com/b/c.m3u8";
    routes = { [start]: page(master), [master]: redirect(final), [final]: () => new Response(M3U8) };
    expect(await (await embed(start)).text()).toContain(
      encodeURIComponent("https://y.latencywriter-uplink.com/b/v/index.m3u8")
    );
  });

  it("no devuelve un cuerpo que no sea una playlist", async () => {
    routes = { [start]: page(master), [master]: () => new Response("secreto") };
    const res = await embed(start);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("secreto");
  });
});
