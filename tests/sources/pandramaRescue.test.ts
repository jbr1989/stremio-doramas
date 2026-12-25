import { afterEach, describe, expect, it, vi } from "vitest";
import { pandramaSource, pickPandramaResult } from "../../src/sources/pandrama";
import { makeEnv } from "../helpers/fakeEnv";

const item = (id: number, name: string, extra = {}) => ({ id, name, ...extra });
const pick = (title: string, ...results: any[]) =>
  pickPandramaResult(title, results)?.id ?? null;

describe("pickPandramaResult", () => {
  it("rechaza otra serie que comparte la mitad o dos tercios de las palabras", () => {
    expect(pick("secreto amor eterno perdido", item(1, "Secreto amor jefe millonario"))).toBeNull();
    expect(pick("mi jefe secreto", item(1, "Mi vecino secreto"))).toBeNull();
  });

  it("acepta 3 palabras de 4", () => {
    expect(pick("secreto amor eterno perdido", item(1, "Secreto amor eterno oculto"))).toBe(1);
  });

  it("elige la serie correcta aunque no sea la primera", () => {
    expect(
      pick("study group", item(1, "Study Group Reunion"), item(2, "Study Group"))
    ).toBe(2);
  });

  it("con una sola palabra exige el título idéntico (el año no cuenta)", () => {
    expect(pick("signal", item(1, "Signal Part Two"))).toBeNull();
    expect(pick("signal", item(1, "Signal Part Two"), item(2, "Signal (2016)"))).toBe(2);
  });

  it("casa por slug si el nombre está en otro idioma, e ignora los shorts", () => {
    expect(pick("our sticky love", item(1, "Acaramelados", { slug: "our-sticky-love" }))).toBe(1);
    expect(pick("study group", item(1, "Study Group", { main_type: "shorts" }))).toBeNull();
    expect(pick("study group")).toBeNull();
  });
});

describe("Pandrama: rescate por slug", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubSite(name: string) {
    const visited: string[] = [];
    const page = (loaders: unknown) =>
      new Response(
        `<script>window.bootstrapData = ${JSON.stringify({ loaders })};</script>${" ".repeat(400)}`
      );
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: any) => {
        const path = new URL(String(input?.url ?? input)).pathname;
        visited.push(path);
        if (path.startsWith("/search/"))
          return page({ searchPage: { results: [{ id: 5, name, slug: "x" }] } });
        if (path.startsWith("/titulo/"))
          return page({
            titlePage: {
              episodes: { data: [{ season_number: 1, episode_number: 3, primary_video: { id: 77 } }] },
            },
          });
        return page({
          episodePage: { alternative_videos: [{ src: "https://host.example/e/abc" }] },
        });
      })
    );
    return visited;
  }

  it("no devuelve el episodio de otra serie", async () => {
    const visited = stubSite("Mi vecino secreto");
    expect(await pandramaSource.getStreams("mi-jefe-secreto-1x3", makeEnv())).toEqual([]);
    expect(visited).toHaveLength(1); // solo la búsqueda
  });

  it("sigue devolviendo la serie correcta", async () => {
    stubSite("Mi jefe secreto");
    const links = await pandramaSource.getStreams("mi-jefe-secreto-1x3", makeEnv());
    expect(links.map((l) => l.url)).toEqual(["https://host.example/e/abc"]);
  });
});