import { describe, expect, it, vi, afterEach } from "vitest";
import { OneTouchSource } from "../../src/sources/onetouchtv";

// Regresión: la búsqueda de onetouch debe llegar a su API (api3.devcorp.me),
// no a una ruta relativa, y un fallo de red debe propagarse.
describe("onetouch búsqueda", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("pide /vod/search contra la API y propaga el fallo", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: any) => {
      urls.push(String(input));
      return new Response("err", { status: 500 });
    }));
    const src = new OneTouchSource();
    await expect(src.getCatalog({ search: "보스의 노골적 취향" }, {} as any)).rejects.toThrow();
    expect(urls.length).toBeGreaterThan(0);
    expect(urls[0].startsWith("https://api3.devcorp.me/vod/search?page=1&keyword=")).toBe(true);
    expect(urls[0]).not.toContain("Invalid");
  });
});
