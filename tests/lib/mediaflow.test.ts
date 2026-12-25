import { describe, expect, it } from "vitest";
import {
  mediaflowExtractorUrl,
  mediaflowFromEnv,
  mediaflowHostForEmbed,
  mediaflowStreamUrl,
} from "../../src/lib/mediaflow";

describe("mediaflowFromEnv", () => {
  it("null sin MEDIAFLOW_URL (rollback = quitar la variable)", () => {
    expect(mediaflowFromEnv({ RELAY_ENABLED: "true" } as any)).toBeNull();
    expect(mediaflowFromEnv(undefined)).toBeNull();
  });
  it("null con relay desactivado aunque haya MEDIAFLOW_URL", () => {
    expect(mediaflowFromEnv({ MEDIAFLOW_URL: "http://mf" } as any)).toBeNull();
    expect(mediaflowFromEnv({ RELAY_ENABLED: "false", MEDIAFLOW_URL: "http://mf" } as any)).toBeNull();
  });
  it("quita barras finales y recorta la contraseña", () => {
    const cfg = mediaflowFromEnv({
      RELAY_ENABLED: "true",
      MEDIAFLOW_URL: "http://192.168.6.6:8888///",
      MEDIAFLOW_API_PASSWORD: "  secreto  ",
    } as any);
    expect(cfg).toEqual({ base: "http://192.168.6.6:8888", password: "secreto" });
  });
});

describe("mediaflowExtractorUrl", () => {
  const cfg = { base: "http://mf", password: "p w" };
  it("codifica host y embed, añade api_password y redirect_stream", () => {
    const u = mediaflowExtractorUrl(cfg, "Mixdrop", "https://mixdrop.top/e/abc?x=1", "mp4");
    expect(u.startsWith("http://mf/extractor/video.mp4?host=Mixdrop&d=")).toBe(true);
    expect(u).toContain(encodeURIComponent("https://mixdrop.top/e/abc?x=1"));
    expect(u).toContain("&api_password=p%20w");
    expect(u.endsWith("&redirect_stream=true")).toBe(true);
  });
  it("sin contraseña no añade api_password", () => {
    const u = mediaflowExtractorUrl({ base: "http://mf", password: "" }, "Mixdrop", "https://m/e/x", "m3u8");
    expect(u).not.toContain("api_password");
    expect(u).toContain("/extractor/video.m3u8?");
  });
});

describe("mediaflowStreamUrl", () => {
  it("pasa headers como h_<nombre en minúsculas>", () => {
    const u = mediaflowStreamUrl(
      { base: "http://mf", password: "" },
      "https://cdn.x/v.mp4",
      { Referer: "https://dood.x/", "User-Agent": "UA" }
    );
    expect(u.startsWith("http://mf/proxy/stream?d=")).toBe(true);
    expect(u).toContain("&h_referer=" + encodeURIComponent("https://dood.x/"));
    expect(u).toContain("&h_user-agent=UA");
  });
});

describe("mediaflowHostForEmbed", () => {
  it("reconoce mixdrop y m1xdrop", () => {
    expect(mediaflowHostForEmbed("https://mixdrop.top/e/abc")).toEqual({
      host: "Mixdrop", ext: "mp4", label: "mixdrop", binge: "mixdrop",
    });
    expect(mediaflowHostForEmbed("https://m1xdrop.bz/e/abc")?.host).toBe("Mixdrop");
  });
  it("null para hosts no verificados y URLs inválidas", () => {
    expect(mediaflowHostForEmbed("https://voe.sx/e/abc")).toBeNull();
    expect(mediaflowHostForEmbed("no-es-url")).toBeNull();
    expect(mediaflowHostForEmbed("https://mixdrop.evil.com/e/abc")).toBeNull();
    expect(mediaflowHostForEmbed("https://evil-m1xdrop.com/e/abc")).toBeNull();
  });
});
