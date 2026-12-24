import { describe, expect, it } from "vitest";
import { isValidHlsPlaylist } from "../../deno/pure";

describe("isValidHlsPlaylist", () => {
  it("acepta un media playlist con segmentos de vídeo", () => {
    const m3u8 = "#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:6.0,\nseg0.ts\n#EXTINF:6.0,\nseg1.ts\n#EXT-X-ENDLIST\n";
    expect(isValidHlsPlaylist(m3u8)).toBe(true);
  });
  it("acepta un master con variantes", () => {
    const m3u8 = "#EXTM3U\r\n#EXT-X-STREAM-INF:BANDWIDTH=1000\r\nhigh/index.m3u8\r\n";
    expect(isValidHlsPlaylist(m3u8)).toBe(true);
  });
  it("rechaza HTML o cuerpo sin cabecera #EXTM3U", () => {
    expect(isValidHlsPlaylist("<html><body>Access denied</body></html>")).toBe(false);
    expect(isValidHlsPlaylist("")).toBe(false);
  });
  it("rechaza playlists solo de imágenes", () => {
    const img = "#EXTM3U\n#EXT-X-IMAGE-STREAM-INF:BANDWIDTH=1\nthumb/0.jpg\n";
    expect(isValidHlsPlaylist(img)).toBe(false);
    const jpgs = "#EXTM3U\n#EXTINF:1,\na.jpg\n#EXTINF:1,\nb.png\n";
    expect(isValidHlsPlaylist(jpgs)).toBe(false);
  });
  it("rechaza una playlist sin segmentos", () => {
    expect(isValidHlsPlaylist("#EXTM3U\n#EXT-X-VERSION:3\n")).toBe(false);
  });
});
