import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/fetchHtml", async (original) => ({
  ...(await original<object>()),
  fetchHtml: vi.fn(),
}));
vi.mock("../../src/lib/http", async (original) => ({
  ...(await original<object>()),
  netFetch: vi.fn(),
}));
vi.mock("../../src/lib/tmdb/legacy", () => ({ fetchTmdb: vi.fn(async () => null) }));

import { fetchHtml } from "../../src/lib/fetchHtml";
import { netFetch } from "../../src/lib/http";
import { resolveSourceEpisode } from "../../src/lib/identity/seriesMatch";
import { doramaYtSource, dytEpisodesFromHtml } from "../../src/sources/doramasyt";
import { createFakeKV, makeEnv } from "../helpers/fakeEnv";

const BASE = "https://www.doramasyt.com";
const SERIES = "acaramelados-latino-sub-espanol";
const ver = (slug: string) => `<a href="${BASE}/ver/${slug}">x</a>`;
const OTHER = ver("otra-serie-episodio-1");

/** `caps`: respuesta del AJAX; null = HTTP 500. */
function stubFicha(
  links: string,
  { cookie = true, caps = null as object[] | null } = {}
) {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.mocked(fetchHtml).mockResolvedValue(`<a href="${BASE}/dorama/${SERIES}">x</a>`);
  vi.mocked(netFetch).mockImplementation(async (tag: string) => {
    if (tag === "dyt-caps")
      return caps
        ? new Response(JSON.stringify({ caps }))
        : new Response("", { status: 500 });
    return new Response(
      `<meta property="og:title" content="Acaramelados">
       <meta name="csrf-token" content="tok">
       <section data-ajax="${BASE}/ajax/ajax_pagination/7"></section>${links}`,
      { headers: cookie ? { "Set-Cookie": "s=1; path=/" } : {} }
    );
  });
}

const getMeta = () => doramaYtSource.getMeta(`dyt:${SERIES}`, "", makeEnv());
const ids = (r: any) => r.meta.videos.map((v: any) => v.id);
const rescue = (ep: number): Promise<string | null> =>
  (doramaYtSource as any).resolveEpisodeSlug(`acaramelados-latino-1x${ep}`, makeEnv());

afterEach(() => {
  vi.mocked(fetchHtml).mockReset();
  vi.mocked(netFetch).mockReset();
  vi.restoreAllMocks();
});

describe("dytEpisodesFromHtml", () => {
  it("solo acepta la base exacta de la serie, sin duplicados y en orden", () => {
    const html =
      OTHER +
      ver("foo-2-episodio-1") +
      ver("foo-episodio-10") +
      ver("foo-episodio-2") +
      ver("foo-episodio-2");
    expect(dytEpisodesFromHtml(html, "foo-sub-espanol")).toEqual([
      { episodio: 2, slug: "foo-episodio-2" },
      { episodio: 10, slug: "foo-episodio-10" },
    ]);
  });

  it("acepta episodios que conservan -sub-espanol", () => {
    expect(
      dytEpisodesFromHtml(ver("foo-sub-espanol-episodio-1"), "foo-sub-espanol")
    ).toEqual([{ episodio: 1, slug: "foo-sub-espanol-episodio-1" }]);
  });
});

describe("DoramasYT: lista de episodios", () => {
  it("con AJAX usa la lista real y no la marca incompleta", async () => {
    stubFicha(OTHER, {
      caps: [{ episodio: 1, url: `${BASE}/ver/acaramelados-latino-episodio-1` }],
    });
    const r = await getMeta();
    expect(ids(r)).toEqual(["dyt:acaramelados-latino-1x1"]);
    expect(r.incomplete).toBeUndefined();
  });

  it.each([
    ["sin cookie", { cookie: false }],
    ["AJAX con error", {}],
    ["AJAX vacío", { caps: [] }],
  ])("%s: usa los enlaces propios e ignora los de otra serie", async (_n, opts) => {
    stubFicha(OTHER + ver("acaramelados-latino-episodio-1"), opts);
    const r = await getMeta();
    expect(ids(r)).toEqual(["dyt:acaramelados-latino-1x1"]);
    expect(r.incomplete).toBe(true);
  });

  it("sin enlaces propios devuelve la ficha sin episodios inventados", async () => {
    stubFicha(OTHER);
    const r = await getMeta();
    expect(r.meta?.name).toBe("Acaramelados");
    expect(ids(r)).toEqual([]);
    expect(r.incomplete).toBe(true);
  });

  it("el rescate no resuelve a otra serie ni a un episodio inventado", async () => {
    stubFicha(OTHER + ver("acaramelados-latino-episodio-1"));
    expect(await rescue(1)).toBe("acaramelados-latino-episodio-1");
    expect(await rescue(5)).toBeNull();
  });
});

describe("resolveSourceEpisode con lista incompleta", () => {
  it("usa el episodio encontrado pero no guarda el mapa 24 h", async () => {
    const kv = createFakeKV();
    const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
    const def = {
      prefix: "dyt",
      getCatalog: async () => ({ metas: [{ id: "dyt:foo", name: "Foo Bar" }] }),
      getMeta: async () => ({
        meta: { videos: [{ id: "dyt:foo-1x1", season: 1, episode: 1 }] },
        incomplete: true,
      }),
    } as any;
    const identity = { key: "n:foo bar", names: ["Foo Bar"] } as any;
    expect(await resolveSourceEpisode(def, identity, { s: 1, e: 1 }, env)).toEqual({
      id: "dyt:foo-1x1",
      reason: "ok",
    });
    expect(await resolveSourceEpisode(def, identity, { s: 1, e: 5 }, env)).toEqual({
      id: null,
      reason: "error",
    });
    expect(kv.store.size).toBe(0);
  });
});
