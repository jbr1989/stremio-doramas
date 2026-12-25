import { describe, it, expect, vi } from "vitest";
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

  const boton = (url: string, name = "", extra = "") =>
    `<button type="button" class="ypp-card" data-yan-act="pick-src" data-type="iframe" data-url="${url}" data-name="${name}"${extra}>`;

  it("lee los servidores de los botones, con su nombre y sin filtrar por host", async () => {
    const html =
      boton("https://voe.sx/e/abc123", "VOE") +
      boton("https://short.icu/xyz", "Abyss") +
      boton("//vkvideo.ru/video_ext.php?oid=1&amp;id=2", "Vk") +
      boton("https://ok.ru/videoembed/999");
    expect(await src.extractEmbeds(html, "x-1x1")).toEqual([
      { url: "https://voe.sx/e/abc123", server: "VOE" },
      { url: "https://short.icu/xyz", server: "Abyss" },
      { url: "https://vkvideo.ru/video_ext.php?oid=1&id=2", server: "Vk" },
      { url: "https://ok.ru/videoembed/999", server: undefined },
    ]);
  });

  it("ignora los enlaces de fuera de los botones, los repetidos y los no válidos", async () => {
    const html = `
      <a href="https://dood.otro.test/video.mp4">comentario</a>
      <iframe src="https://lululemon.com/"></iframe>
      <script>var ad = "https:\\/\\/mixdrop.otro.test\\/e\\/abc";</script>
      <button data-yan-act="otra-cosa" data-url="https://voe.sx/e/no"></button>
      ${boton("https://voe.sx/e/abc123", "VOE")}${boton("https://voe.sx/e/abc123", "VOE 2")}
      ${boton("javascript:alert(1)")}${boton("")}`;
    expect(await src.extractEmbeds(html, "x-1x1")).toEqual([
      { url: "https://voe.sx/e/abc123", server: "VOE" },
    ]);
  });

  it("avisa en el log si no hay botones", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      expect(await src.extractEmbeds("<html></html>", "mi-serie-1x2")).toEqual([]);
      expect(log).toHaveBeenCalledWith(expect.stringContaining("mi-serie-1x2"));
    } finally {
      log.mockRestore();
    }
  });

  it("usa el prefijo dexpress: en los ids de serie y episodio", () => {
    expect(doramaExpressSource.buildId("mi-serie-1x2")).toBe("dexpress:mi-serie-1x2");
    expect(doramaExpressSource.isEpisodeId("dexpress:mi-serie-1x2")).toBe(true);
    expect(doramaExpressSource.isEpisodeId("dexpress:mi-serie")).toBe(false);
  });
});
