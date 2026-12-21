import { describe, expect, it } from "vitest";
import {
  buildMovieMeta,
  buildSeriesMeta,
  dooplayEpisodeList,
  dooplayEpThumbs,
  genresFromBadgeBlock,
  genresFromDooPlay,
  genresFromListItems,
  imgFromTag,
  ogMetaFromHtml,
  stripTags,
} from "../../src/sources/dooplay/parser";

describe("dooplay parser", () => {
  it("imgFromTag prefiere data-src y descarta data:", () => {
    expect(
      imgFromTag(
        'src="data:image/svg+xml;base64,AAA" data-src="https://cdn/a.jpg"'
      )
    ).toBe("https://cdn/a.jpg");
    expect(imgFromTag('src="https://cdn/b.jpg"')).toBe("https://cdn/b.jpg");
    expect(imgFromTag('src="data:image/png;base64,AAAA"')).toBe("");
    expect(imgFromTag("")).toBe("");
  });

  it("stripTags quita tags, colapsa espacios y decodifica", () => {
    expect(stripTags("<p>Hola <b>mundo</b></p>")).toBe("Hola mundo");
    expect(stripTags("<span>Caf&eacute; &amp; t&eacute;</span>")).toBe(
      "Café & té"
    );
  });

  it("ogMetaFromHtml usa OpenGraph y cae a fallbacks", () => {
    const html = `
      <meta property="og:title" content="Ver Serie Subtitulado">
      <meta property="og:image" content="https://cdn/poster.jpg">
      <meta property="og:description" content="<p>Sinopsis &amp; más</p>">
    `;
    expect(ogMetaFromHtml(html, "slug")).toEqual({
      name: "Serie",
      poster: "https://cdn/poster.jpg",
      description: "Sinopsis & más",
    });

    const fallback = `<title>Otro Título</title><div class="poster"><img src="https://cdn/p2.jpg"></div>`;
    expect(ogMetaFromHtml(fallback, "slug")).toEqual({
      name: "Otro Título",
      poster: "https://cdn/p2.jpg",
      description: "",
    });
    expect(ogMetaFromHtml("<html></html>", "mi-slug").name).toBe("mi-slug");
  });

  it("dooplayEpisodeList extrae, deduplica y ordena episodios", () => {
    const html = `
      <a href="/episodios/serie-1x2/">Ep 2</a>
      <a href="/episodios/serie-1x1/">Ep 1</a>
      <a href="/episodios/serie-1x1/">dup</a>
      <a href="/episodes/otra-2x1/">otra</a>
    `;
    expect(dooplayEpisodeList(html)).toEqual([
      { slug: "serie-1x1", s: 1, e: 1 },
      { slug: "serie-1x2", s: 1, e: 2 },
    ]);
    expect(dooplayEpisodeList(html, "episodes")).toEqual([
      { slug: "otra-2x1", s: 2, e: 1 },
    ]);
  });

  it("dooplayEpThumbs absolutiza y descarta el placeholder", () => {
    const html = `
      <li><img data-src="https://cdn/t1.jpg"><a href="/episodios/serie-1x1/">1</a></li>
      <li><img src="/img/rel.jpg"><a href="/episodios/serie-1x2/">2</a></li>
      <li><img src="//cdn.proto/t3.jpg"><a href="/episodios/serie-1x3/">3</a></li>
      <li><img src="/wp-content/dooplay/assets/img/no/dt_x.jpg"><a href="/episodios/serie-1x4/">4</a></li>
    `;
    const map = dooplayEpThumbs(html, "https://site.example");
    expect(map.get("serie-1x1")).toBe("https://cdn/t1.jpg");
    expect(map.get("serie-1x2")).toBe("https://site.example/img/rel.jpg");
    expect(map.get("serie-1x3")).toBe("https://cdn.proto/t3.jpg");
    expect(map.has("serie-1x4")).toBe(false);
  });

  it("genresFromDooPlay prioriza sgeneros y cae a rel=tag", () => {
    const withBlock = `
      <div class="sgeneros">
        <a href="/genero/romance/">Romance</a>
        <a href="https://site/genero/comedia">Comedia</a>
        <a href="/genero/romance/">dup</a>
      </div>
      <a rel="tag" href="/genero/drama/">Drama</a>
    `;
    expect(genresFromDooPlay(withBlock, "genero", "test")).toEqual([
      "Romance",
      "Comedia",
    ]);
    const noBlock = `<a rel="tag" href="/genero/drama/">Drama</a>`;
    expect(genresFromDooPlay(noBlock, "genero", "test")).toEqual(["Drama"]);
  });

  it("genresFromListItems y genresFromBadgeBlock", () => {
    expect(
      genresFromListItems(
        `<li><a href="/genres/romance/">Romance</a></li><a href="/genres/otro/">Fuera</a>`,
        "genres",
        "test"
      )
    ).toEqual(["Romance"]);

    expect(
      genresFromBadgeBlock(
        `<div class="lh-lg"><small>Géneros</small><a href="/genero/drama"><span class="badge">Drama</span></a></div>`,
        "genero",
        "test"
      )
    ).toEqual(["Drama"]);
  });

  it("buildSeriesMeta y buildMovieMeta aplican override TMDB", () => {
    const series = buildSeriesMeta({
      id: "dlat:slug",
      name: "Serie",
      poster: "https://site/p.jpg",
      description: "Desc site",
      genres: ["Romance"],
      tmdb: { poster: "https://tmdb/p.jpg", year: "2024" },
      year: "2020",
      videos: [
        { id: "dlat:slug-1x1", season: 1, episode: 1, thumbnail: "t.jpg" },
      ],
    });
    expect(series.meta).toMatchObject({
      id: "dlat:slug",
      type: "series",
      poster: "https://tmdb/p.jpg",
      background: "https://site/p.jpg",
      description: "Desc site",
      releaseInfo: "2024",
      genres: ["Romance"],
    });
    expect(series.meta.videos).toEqual([
      {
        id: "dlat:slug-1x1",
        title: "T1 · Episodio 1",
        season: 1,
        episode: 1,
        thumbnail: "t.jpg",
      },
    ]);

    const movie = buildMovieMeta({
      id: "kplay:movie:x",
      slug: "x",
      name: "Peli",
      poster: "https://site/p.jpg",
      description: "Desc",
      genres: [],
      tmdb: null,
    });
    expect(movie.meta).toMatchObject({
      id: "kplay:movie:x",
      type: "movie",
      poster: "https://site/p.jpg",
      releaseInfo: "",
    });
    expect(movie.meta.videos).toHaveLength(1);
  });
});