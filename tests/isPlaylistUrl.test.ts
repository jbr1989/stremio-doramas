import { describe, expect, it } from "vitest";
import { isPlaylistUrl } from "../deno/pure";

describe("isPlaylistUrl", () => {
  it("detecta playlist por la ruta, con o sin query", () => {
    expect(isPlaylistUrl("https://cdn.x/lista.m3u8")).toBe(true);
    expect(isPlaylistUrl("https://cdn.x/lista.m3u8?token=abc")).toBe(true);
  });
  it("no toma un segmento por playlist si .m3u8 aparece en la query", () => {
    expect(isPlaylistUrl("https://cdn.x/seg.ts?src=/lista.m3u8")).toBe(false);
    expect(isPlaylistUrl("https://cdn.x/get?file=capitulo.m3u8&token=abc")).toBe(false);
  });
  it("usa la regex de respaldo cuando la URL no parsea", () => {
    expect(isPlaylistUrl("lista.m3u8#x")).toBe(true);
    expect(isPlaylistUrl("seg.ts?x=lista.m3u8")).toBe(false);
  });
});
