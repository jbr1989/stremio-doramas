import { describe, it, expect } from "vitest";
import { isPandramaDeadHls } from "../../src/sources/pandrama";

describe("isPandramaDeadHls", () => {
  it("descarta el HLS del servidor Brocoli (no reproducible)", () => {
    expect(isPandramaDeadHls("https://pandrama.vip/hls/fool-in-love/fbba8412eb0316406d2935f91d3aeb67.m3u8")).toBe(true);
  });
  it("no toca embeds ni otros hosts", () => {
    expect(isPandramaDeadHls("https://bysekoze.com/e/c5apy1jydtb1")).toBe(false);
    expect(isPandramaDeadHls("https://cdn.example.com/hls/x.m3u8")).toBe(false);
  });
});
