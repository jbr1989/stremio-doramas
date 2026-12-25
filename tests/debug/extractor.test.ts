import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/extractors", () => ({
  extractSavefiles: vi.fn(async () => "https://cdn.test/savefiles.m3u8"),
  extractStreamwish: vi.fn(async () => "https://cdn.test/streamwish.m3u8"),
  extractMixdrop: vi.fn(async () => "https://cdn.test/mixdrop.mp4"),
  extractDood: vi.fn(async () => "https://cdn.test/dood.mp4"),
}));
vi.mock("../../src/lib/drive", () => ({
  extractDriveStream: vi.fn(async () => "https://cdn.test/drive.mp4"),
}));

import { debugExtractor } from "../../src/debug/extractor";

const base = { FETCH_PROXY_URL: "https://relay.test/fetch" };
const run = async (embed: string, env: Record<string, unknown> = base) => {
  const url = new URL("https://worker.test/debug-extractor");
  url.searchParams.set("url", embed);
  return (await debugExtractor(url, env as any)).json() as Promise<any>;
};

describe("/debug-extractor", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["savefiles", "https://savefiles.com/e/abc123"],
    ["savefiles", "https://streamhls.to/e/abc123"],
    ["streamwish", "https://streamwish.to/e/abc123"],
    ["drive", "https://drive.google.com/file/d/abcdefghij1/preview"],
    ["mixdrop", "https://mixdrop.top/e/abc123"],
    ["dood", "https://playmogo.com/e/abc123"],
  ])("detecta %s en %s", async (name, embed) => {
    const r = await run(embed);
    expect(r.error).toBeUndefined();
    expect(r.extractor).toBe(name);
    expect(r.streamUrl).toContain(`https://cdn.test/${name}`);
  });

  it.each([
    "https://otro.test/e/abc?u=https://savefiles.com/abc",
    "https://savefiles.com.otro.test/e/abc",
    "no-es-una-url",
  ])("no asigna familia a %s", async (embed) => {
    expect((await run(embed)).error).toMatch(/^No extractor matches/);
  });

  it("sin RELAY_ENABLED no ofrece URLs del relay", async () => {
    expect((await run("https://streamwish.to/e/abc123")).denoUrl).toBeNull();
    expect((await run("https://playmogo.com/e/abc123")).proxyUrl).toBeNull();
  });

  it("con RELAY_ENABLED ofrece /embed y /mp4", async () => {
    const env = { ...base, RELAY_ENABLED: "true" };
    expect((await run("https://streamwish.to/e/abc123", env)).denoUrl).toBe(
      "https://relay.test/embed?url=" + encodeURIComponent("https://streamwish.to/e/abc123")
    );
    expect((await run("https://playmogo.com/e/abc123", env)).proxyUrl).toMatch(
      /^https:\/\/relay\.test\/mp4\?url=/
    );
  });
});
