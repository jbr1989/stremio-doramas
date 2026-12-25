import { describe, expect, it } from "vitest";
import {
  isEmbedShape,
  denoBaseFromEnv,
  hostFromEmbed,
} from "../../src/lib/hosts";
import type { Env } from "../../src/lib/types";

describe("hosts", () => {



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
