import { describe, expect, it } from "vitest";
import {
  parseGoplayCards,
  parseGoplayEps,
  parseGoplayTitleTag,
} from "../../src/sources/goplay";

describe("goplay parsers", () => {
  it("parseGoplayCards extrae tarjetas, limpia título y deduplica", () => {
    const html = `
      <a href=/a1b2c3/My-Show/>
        <img class='browse_entry_image' src=https://d1nhzfp3c867fh.cloudfront.net/c/p1.jpg>
        <div class='browse_entry_title'>Ver My Show Subtitulado</div>
      </a>
      <a href=/a1b2c3/My-Show/>duplicado</a>
      <a href=/d4e5f6/Other-Series/>
        <img src='https://d1nhzfp3c867fh.cloudfront.net/c/p2.jpg'>
        <div class="browse_entry_title">Other Series</div>
      </a>
      <a href=/f7f8f9/Sin-Titulo/>
        <img src='https://d1nhzfp3c867fh.cloudfront.net/c/p3.jpg'>
      </a>
    `;
    expect(parseGoplayCards(html)).toEqual([
      {
        slug: "a1b2c3:My-Show",
        name: "My Show",
        poster: "https://d1nhzfp3c867fh.cloudfront.net/c/p1.jpg",
        type: "series",
      },
      {
        slug: "d4e5f6:Other-Series",
        name: "Other Series",
        poster: "https://d1nhzfp3c867fh.cloudfront.net/c/p2.jpg",
        type: "series",
      },
      {
        slug: "f7f8f9:Sin-Titulo",
        name: "Sin Titulo",
        poster: "https://d1nhzfp3c867fh.cloudfront.net/c/p3.jpg",
        type: "series",
      },
    ]);
  });

  it("parseGoplayTitleTag extrae nombre, original y episodio", () => {
    expect(
      parseGoplayTitleTag(
        "<title>The Painted Soul (도화) (Episodio 1) - GoPlay</title>"
      )
    ).toEqual({ name: "The Painted Soul", original: "도화", episode: 1 });

    expect(
      parseGoplayTitleTag(
        "<title>Another Show (Episodio 12) - GoPlay</title>"
      )
    ).toEqual({ name: "Another Show", original: "", episode: 12 });

    expect(
      parseGoplayTitleTag("<title>Serie (2020) - GoPlay</title>")
    ).toEqual({ name: "Serie (2020)", original: "", episode: undefined });

    expect(parseGoplayTitleTag("<title>Simple Show - GoPlay</title>")).toEqual({
      name: "Simple Show",
      original: "",
      episode: undefined,
    });
  });

  it("parseGoplayEps lee la zona id=episodes, deduplica y tolera ausencia", () => {
    const html = `
      <a href=/fff999/Fuera/Episode-9/>antes de la zona</a>
      <div id=episodes>
        <a href=/abc123/Show/Episode-2/>2</a>
        <a href=/def456/Show/Episode-1/>1</a>
        <a href=/abc123/Show/Episode-2/>dup</a>
      </div>
    `;
    expect(parseGoplayEps(html)).toEqual([
      { hex: "abc123", n: 2 },
      { hex: "def456", n: 1 },
    ]);

    const noZone = `<a href=/abc123/Show/Episode-1/>1</a>`;
    expect(parseGoplayEps(noZone)).toEqual([{ hex: "abc123", n: 1 }]);
    expect(parseGoplayEps("<html></html>")).toEqual([]);
  });
});