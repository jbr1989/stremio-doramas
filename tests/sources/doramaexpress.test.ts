import { describe, it, expect } from "vitest";
import { doramaExpressSource } from "../../src/sources/doramaexpress";

const src = doramaExpressSource as any;

describe("DoramaExpress", () => {
  it("extrae series de /serie/ sin duplicados", () => {
    const html = `
      <a href="https://doramaexpress.com/serie/mi-serie/" title="Mi Serie"><img src="/img/a.jpg"></a>
      <a href="/serie/mi-serie/"><img alt="Mi Serie"></a>
      <a href="/serie/otra-serie/" title="Otra"><img src="//cdn.x/b.jpg"></a>`;
    const cards = src.parseCards(html);
    expect(cards.map((c: any) => c.slug)).toEqual(["mi-serie", "otra-serie"]);
    expect(cards[0].name).toBe("Mi Serie");
    expect(cards[0].poster).toBe("https://doramaexpress.com/img/a.jpg");
    expect(cards[1].poster).toBe("https://cdn.x/b.jpg");
  });

  it("filtra películas de las cartas", () => {
    const cards = [{ slug: "a", name: "A", type: "series" }, { slug: "b", name: "B", type: "movie" }];
    expect(src.filterCards(cards).map((c: any) => c.slug)).toEqual(["a"]);
  });

  it("extrae embeds de familias conocidas y descarta el propio sitio", async () => {
    const html = `
      <iframe src="https://filemoon.sx/e/abc123"></iframe>
      <li data-player="https:\\/\\/mixdrop.co\\/e\\/xyz"></li>
      <script>var u = "https:\\/\\/ok.ru\\/videoembed\\/999";</script>
      <a href="https://doramaexpress.com/serie/x/">serie</a>
      <a href="https://google-analytics.com/collect">analytics</a>
      <img src="https://filemoon.sx/logo.png">`;
    const embeds: string[] = await src.extractEmbeds(html);
    expect(embeds).toContain("https://filemoon.sx/e/abc123");
    expect(embeds).toContain("https://mixdrop.co/e/xyz");
    expect(embeds).toContain("https://ok.ru/videoembed/999");
    expect(embeds.some((u) => u.includes("doramaexpress.com"))).toBe(false);
    expect(embeds.some((u) => u.includes("google-analytics"))).toBe(false);
    expect(embeds.some((u) => u.endsWith(".png"))).toBe(false);
  });

  it("usa el prefijo dexpress: en los ids de serie y episodio", () => {
    expect(doramaExpressSource.buildId("mi-serie-1x2")).toBe("dexpress:mi-serie-1x2");
    expect(doramaExpressSource.isEpisodeId("dexpress:mi-serie-1x2")).toBe(true);
    expect(doramaExpressSource.isEpisodeId("dexpress:mi-serie")).toBe(false);
  });
});
