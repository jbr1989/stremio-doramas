import { describe, expect, it, vi } from "vitest";
import { dlatSource } from "../../src/sources/dooplay/doramas";
import { tudoramaSource } from "../../src/sources/dooplay/tudorama";
import { kisskhSource } from "../../src/sources/kiss/kisskh";
import { kissAsiaSource } from "../../src/sources/kiss/kissasia";

describe("parsers de tarjetas de fuentes", () => {
  it("DooPlay (dlat) parsea tarjetas en ambos órdenes img/href y deduplica", () => {
    const html = `
      <div>
        <img src="https://cdn/1.jpg" alt="Serie Uno Latino">
        <a href="/tvshows/serie-uno/">Serie Uno</a>
      </div>
      <a href="/tvshows/serie-dos/" class="card">
        <img data-src="https://cdn/2.jpg" alt="Ver Serie Dos Subtitulado">
      </a>
      <div>
        <img src="https://cdn/1b.jpg" alt="Serie Uno repetida">
        <a href="/tvshows/serie-uno/">dup</a>
      </div>
    `;
    const cards = (dlatSource as any).parseCards(html);
    expect(cards).toEqual([
      { slug: "serie-uno", name: "Serie Uno", poster: "https://cdn/1.jpg" },
      { slug: "serie-dos", name: "Serie Dos", poster: "https://cdn/2.jpg" },
    ]);
  });

  it("Tudorama parsea por bloque <article> sin desalinear slugs/nombres", () => {
    const html = `
      <article class="ipst">
        <a href="/serie/sacred-jewel/"><img data-src="/wp/p1.jpg" alt="El don"></a>
        <h3><a href="/serie/sacred-jewel/">El don</a></h3>
      </article>
      <article class="ipst">
        <a href="/serie/otra-serie/"><img src="https://cdn/p2.jpg" alt="Otra Serie"></a>
        <h3><a href="/serie/otra-serie/">Otra Serie</a></h3>
      </article>
    `;
    const cards = (tudoramaSource as any).parseCards(html);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({
      slug: "sacred-jewel",
      type: "series",
      name: "El don",
    });
    expect(cards[0].poster).toMatch(/\/wp\/p1\.jpg$/);
    expect(cards[0].poster).toMatch(/^https?:\/\//);
    expect(cards[1]).toMatchObject({
      slug: "otra-serie",
      type: "series",
      name: "Otra Serie",
      poster: "https://cdn/p2.jpg",
    });
  });

  it("KissKH parsea JSON y cae a HTML si no es JSON", () => {
    const json = JSON.stringify({
      data: [
        {
          id: 10,
          title: "Ver Drama Uno Subtitulado",
          thumbnail: "https://cdn/t.jpg",
        },
        { id: "x", title: "" },
      ],
    });
    expect((kisskhSource as any).parseCards(json)).toEqual([
      {
        slug: "10",
        type: "series",
        name: "Drama Uno",
        poster: "https://cdn/t.jpg",
      },
    ]);

    expect(
      (kisskhSource as any).parseCards(`<a href="/Drama/abc">x</a>`)
    ).toEqual([]);
    const html2 = `<a href="/Drama/abc"><img src="https://cdn/h.jpg" alt="Ver Drama HTML Online"></a>`;
    expect((kisskhSource as any).parseCards(html2)).toEqual([
      {
        slug: "abc",
        type: "series",
        name: "Drama HTML",
        poster: "https://cdn/h.jpg",
      },
    ]);
  });

  it("KissAsia parsea JSON, prefija posters relativos y respeta movie", () => {
    const json = JSON.stringify({
      items: [
        {
          slug: "s1",
          title: "Ver Serie Uno Subtitulado",
          posterPath: "/p.jpg",
          type: "series",
        },
        {
          slug: "m1",
          title: "Peli",
          backdropPath: "https://cdn/b.jpg",
          type: "movie",
        },
        { slug: "", title: "sin slug" },
      ],
    });
    const cards = (kissAsiaSource as any).parseCards(json);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({
      slug: "s1",
      name: "Serie Uno",
      type: "series",
    });
    expect(cards[0].poster).toMatch(/^https:\/\/image\.tmdb\.org\/t\/p\/w500\/p\.jpg$/);
    expect(cards[1]).toEqual({
      slug: "m1",
      name: "Peli",
      poster: "https://cdn/b.jpg",
      type: "movie",
    });
  });

  it("KissAsia devuelve [] con JSON inválido", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((kissAsiaSource as any).parseCards("no-json")).toEqual([]);
    vi.restoreAllMocks();
  });
});