import { describe, expect, it } from "vitest";
import { isFinalMediaUrl } from "../../src/lib/streamLinks";

const DENO = "https://deno.example.dev";

describe("isFinalMediaUrl", () => {
  it.each([
    ["https://ok.ru/videoembed/123"],
    ["https://dood.wf/e/abc123"],
    ["https://site.example/embed/serie.m3u8/page"],
    ["https://site.example/player/index.html?src=movie.m3u8"],
    ["https://site.example/player/?file=video.mp4"],
  ])("embed (no media): %s", (url) => {
    expect(isFinalMediaUrl(url, DENO)).toBe(false);
  });

  it.each([
    ["https://cdn.example/v/ab.mp4"],
    ["https://cdn.example/live/index.m3u8?token=abc"],
    ["https://site.example/e/video.mp4?autoplay=1"],
    ["https://cdn.example/a/b.mpd#x"],
    ["https://www.pandrama.vip/hls/abc"],
    [`${DENO}/mp4?url=abc`],
  ])("media final: %s", (url) => {
    expect(isFinalMediaUrl(url, DENO)).toBe(true);
  });
});
