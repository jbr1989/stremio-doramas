import { beforeEach, describe, expect, it, vi } from "vitest";
import { netFetch } from "../../src/lib/http";
import { proxyM3u8 } from "../../src/routes/proxy";

vi.mock("../../src/lib/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/lib/http")>();
  return { ...actual, netFetch: vi.fn() };
});

describe("proxyM3u8", () => {
  beforeEach(() => {
    vi.mocked(netFetch).mockReset();
  });

  it("400 si falta el parámetro url", async () => {
    const u = new URL("http://worker/proxy/m3u8");
    const r = await proxyM3u8(new Request(u.toString()), u);
    expect(r.status).toBe(400);
  });

  it("resuelve rutas relativas contra la URL final tras redirect", async () => {
    const body = "#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:10,\nseg/1.ts\n#EXT-X-ENDLIST\n";
    const upstream = new Response(body, { status: 200 });
    // Response.url es de solo lectura: simulamos el redirect fijándola.
    Object.defineProperty(upstream, "url", { value: "https://cdn.b.com/y/z/master.m3u8" });
    vi.mocked(netFetch).mockResolvedValueOnce(upstream);

    const workerUrl = new URL("http://worker/proxy/m3u8");
    workerUrl.searchParams.set("url", "https://a.com/x/master.m3u8");
    const r = await proxyM3u8(new Request(workerUrl.toString()), workerUrl);
    const text = await r.text();

    expect(r.status).toBe(200);
    expect(text).toContain(encodeURIComponent("https://cdn.b.com/y/z/seg/1.ts"));
    expect(text).not.toContain(encodeURIComponent("https://a.com/x/seg/1.ts"));
    expect(text).not.toContain("https://a.com/x/seg/1.ts");
  });
});
