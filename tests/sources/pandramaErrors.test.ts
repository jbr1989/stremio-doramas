import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSourceEpisode } from "../../src/lib/identity/seriesMatch";
import { pandramaSource } from "../../src/sources/pandrama";
import type { SourceDef } from "../../src/sources/types";
import { createFakeKV, makeEnv } from "../helpers/fakeEnv";

const SXE = { s: 1, e: 1 };
const NEG = "seriesmap:v3nx:pandrama:tt:tt1";
const identity = (...names: string[]) => ({ key: "tt:tt1", names });

const page = (loaders: unknown) =>
  new Response(
    `<html>${" ".repeat(400)}<script>window.bootstrapData = ${JSON.stringify({ loaders })};</script></html>`
  );
const results = (...items: { id: number; name: string; slug: string }[]) =>
  page({ searchPage: { results: items } });
const GOBLIN = { id: 1, name: "Goblin", slug: "goblin" };

function setup(handler: (path: string) => Response) {
  const kv = createFakeKV();
  const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace, TMDB_KEY: "" });
  const paths: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input)).pathname;
      paths.push(path);
      return handler(path);
    })
  );
  return { kv, env, paths };
}

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Pandrama: un fallo no es 'la serie no existe'", () => {
  it.each([
    ["429", () => new Response("Too Many Requests", { status: 429 })],
    ["timeout", () => { throw new Error("timeout"); }],
    ["página sin datos", () => new Response("<html>" + " ".repeat(400))],
    ["datos sin la lista results", () => page({ searchPage: {} })],
  ])("búsqueda con %s: error y sin negativa", async (_, respond) => {
    const { kv, env } = setup(respond as () => Response);
    expect(
      await resolveSourceEpisode(pandramaSource, identity("Goblin"), SXE, env)
    ).toEqual({ id: null, reason: "error" });
    expect(kv.store.size).toBe(0);
  });

  it("una búsqueda con 0 resultados sí escribe la negativa de 7 días", async () => {
    const { kv, env } = setup(() => results());
    expect(
      await resolveSourceEpisode(pandramaSource, identity("Goblin"), SXE, env)
    ).toEqual({ id: null, reason: "no-series" });
    expect(kv.ttls.get(NEG)).toBe(7 * 24 * 3600);
  });

  it("la ficha que no carga da error, no no-episode", async () => {
    const { kv, env } = setup((path) =>
      path.startsWith("/search/") ? results(GOBLIN) : new Response("", { status: 429 })
    );
    expect(
      await resolveSourceEpisode(pandramaSource, identity("Goblin"), SXE, env)
    ).toEqual({ id: null, reason: "error" });
    expect(kv.store.size).toBe(0);
  });

  it("cambia la '/' del título por un espacio (con ella el sitio da 404)", async () => {
    const { env, paths } = setup(() => results());
    await pandramaSource.getCatalog({ search: "AC/DC" }, env);
    await pandramaSource.getCatalog({ search: "/" }, env);
    expect(new Set(paths)).toEqual(new Set(["/search/AC%20DC"]));
  });

  it("el directorio sigue devolviendo lista vacía si falla la red", async () => {
    const { env } = setup(() => new Response("", { status: 429 }));
    expect(await pandramaSource.getCatalog({}, env)).toEqual({ metas: [] });
  });
});

describe("findSeriesId con fallos parciales (cualquier fuente)", () => {
  const source = (search: (q: string) => { id: string; name: string }[]) =>
    ({
      prefix: "pandrama",
      getCatalog: async ({ search: q }: { search: string }) => ({ metas: search(q) }),
      getMeta: async () => ({
        meta: { videos: [{ id: "x-1x1", season: 1, episode: 1 }] },
      }),
    }) as unknown as SourceDef;

  it("un nombre sin resultados y otro que falla no escriben la negativa", async () => {
    const { kv, env } = setup(() => results());
    const def = source((q) => {
      if (q === "Goblin") throw new Error("429");
      return [];
    });
    expect(
      await resolveSourceEpisode(def, identity("Duende", "Goblin"), SXE, env)
    ).toEqual({ id: null, reason: "error" });
    expect(kv.store.size).toBe(0);
  });

  it("si otra búsqueda encuentra la serie, el fallo no importa", async () => {
    const { env } = setup(() => results());
    const def = source((q) => {
      if (q === "Duende") throw new Error("429");
      return [{ id: "x", name: "Goblin" }];
    });
    expect(
      await resolveSourceEpisode(def, identity("Duende", "Goblin"), SXE, env)
    ).toEqual({ id: "x-1x1", reason: "ok" });
  });
});
