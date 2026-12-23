import { describe, it, expect } from "vitest";
import { isPandramaAdHls } from "../../src/sources/pandrama";

describe("isPandramaAdHls", () => {
  it("descarta el HLS del servidor Brocoli (anuncios)", () => {
    expect(isPandramaAdHls("https://pandrama.vip/hls/fool-in-love/fbba8412eb0316406d2935f91d3aeb67.m3u8")).toBe(true);
  });
  it("no toca embeds ni otros hosts", () => {
    expect(isPandramaAdHls("https://bysekoze.com/e/c5apy1jydtb1")).toBe(false);
    expect(isPandramaAdHls("https://cdn.example.com/hls/x.m3u8")).toBe(false);
  });
});
