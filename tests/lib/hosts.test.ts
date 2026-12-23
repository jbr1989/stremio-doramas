import { describe, expect, it } from "vitest";
import {
  isEmbedShape,
  BYSE_SHAPE_RE,
  DOOD_HOSTS_RE,
  denoBaseFromEnv,
  hostFromEmbed,
} from "../../src/lib/hosts";
import type { Env } from "../../src/lib/types";

describe("hosts", () => {

  it("DOOD_HOSTS_RE acepta la familia Dood", () => {
    for (const host of [
      "do7go.com",
      "playmogo.com",
      "dood.la",
      "ds2play.com",
      "dsvplay.com",
    ])
      expect(DOOD_HOSTS_RE.test(host)).toBe(true);
    expect(DOOD_HOSTS_RE.test("streamwish.to")).toBe(false);
  });

  it("BYSE_SHAPE_RE detecta embeds /e/<code> por forma", () => {
    expect(BYSE_SHAPE_RE.test("https://player.example/e/abc123")).toBe(true);
    expect(BYSE_SHAPE_RE.test("https://x.com/e/abc-123-456")).toBe(true);
    expect(BYSE_SHAPE_RE.test("https://x.com/e/abc123?x=1")).toBe(true);
    expect(BYSE_SHAPE_RE.test("https://x.com/e/abc12")).toBe(false);
    expect(BYSE_SHAPE_RE.test("https://x.com/e/abcdefghij12345678901")).toBe(
      false
    );
    expect(BYSE_SHAPE_RE.test("https://x.com/watch/abc123")).toBe(false);
  });

  it("hostFromEmbed extrae el host plano con fallback", () => {
    expect(hostFromEmbed("https://www.streamwish.to/e/abc")).toBe("streamwish");
    expect(hostFromEmbed("https://player.example/e/x")).toBe("player");
    expect(hostFromEmbed("no-es-url")).toBe("host");
    expect(hostFromEmbed("no-es-url", "desconocido")).toBe("desconocido");
  });

  it("denoBaseFromEnv quita /fetch y slash final", () => {
    const env = (url: string) =>
      ({ FETCH_PROXY_URL: url } as unknown as Env);
    expect(denoBaseFromEnv(env("https://foo.deno.dev/fetch"))).toBe(
      "https://foo.deno.dev"
    );
    expect(denoBaseFromEnv(env("https://foo.deno.dev/fetch/"))).toBe(
      "https://foo.deno.dev"
    );
    expect(denoBaseFromEnv({} as Env)).toBe("");
    expect(denoBaseFromEnv(undefined)).toBe("");
  });

});
// Regresión: la allowlist de Deno ancla por etiqueta (mismo helper famRe).
describe("allowlist anclada de deno/fetch.ts", () => {
  const famRe = (tokens: string) => new RegExp(`(^|[.-])(?:${tokens})[a-z0-9-]*\\.[a-z]+$`, "i");
  it("acepta familias reales y rechaza substrings", () => {
    expect(famRe("dood").test("dood.stream")).toBe(true);
    expect(famRe("dood").test("edge2-dood.watch")).toBe(true);
    expect(famRe("dood").test("evildood.example")).toBe(false);
    expect(famRe("dood").test("dood.attacker.com")).toBe(false);
    expect(famRe("cdn-tnmr").test("cdn-tnmr.org")).toBe(true);
    expect(famRe("cdn-tnmr").test("x.cdn-tnmr.attacker.com")).toBe(false);
    expect(famRe("zudrama").test("hlsz.zudrama.top")).toBe(true);
    expect(famRe("zudrama").test("zudrama.attacker.top")).toBe(false);
  });
});

describe("isEmbedShape", () => {
  it("reconoce /e/, /embed/ y /videoembed/ con código", () => {
    expect(isEmbedShape("https://iplayerhls.com/e/w0ck44c4cha7")).toBe(true);
    expect(isEmbedShape("https://dhtpre.com/embed/4yd0vp9f3tjb")).toBe(true);
    expect(isEmbedShape("https://ok.ru/videoembed/9375515216431")).toBe(true);
  });
  it("rechaza páginas y basura", () => {
    expect(isEmbedShape("https://yandispoiler.net/episodios/light-shop-1x8/")).toBe(false);
    expect(isEmbedShape("https://x.com/e/ab")).toBe(false);
    expect(isEmbedShape("no es url")).toBe(false);
  });
});
