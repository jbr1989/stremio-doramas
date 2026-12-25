import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resolveIdentity,
  writeSeriesInfo,
} from "../../src/lib/identity/seriesIdentity";
import { resolveSourceEpisode } from "../../src/lib/identity/seriesMatch";
import type { SourceDef } from "../../src/sources/types";
import { createFakeKV, makeEnv } from "../helpers/fakeEnv";

const SXE = { s: 1, e: 1 };

/** Fuente cuyo buscador devuelve siempre los mismos títulos. */
function fakeSource(names: string[]) {
  const getCatalog = vi.fn(async () => ({
    metas: names.map((name, i) => ({ id: `fake:${i}`, name })),
  }));
  const getMeta = vi.fn(async (id: string) => ({
    meta: { videos: [{ id: `${id}-1x1`, season: 1, episode: 1 }] },
  }));
  return {
    def: { prefix: "fake", getCatalog, getMeta } as unknown as SourceDef,
    getCatalog,
  };
}

describe("identidad de series sin letras latinas y sin ids", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setup() {
    const kv = createFakeKV();
    const env = makeEnv({
      TMDB_KEY: "",
      STREAM_CACHE: kv as unknown as KVNamespace,
    });
    const identity = async (slug: string, name: string) => {
      await writeSeriesInfo(`src:${slug}`, { seriesId: `src:${slug}`, name }, env);
      return (await resolveIdentity(`src:${slug}-1x1`, env))!;
    };
    return { kv, env, identity };
  }

  it("cada título tiene su clave y la latina no cambia", async () => {
    const { identity } = setup();
    expect((await identity("a", "도깨비")).key).toBe("n:도깨비");
    expect((await identity("b", "琅琊榜")).key).toBe("n:琅琊榜");
    expect((await identity("c", "Séñor Goblin")).key).toBe("n:senor goblin");
    expect((await identity("d", "!!!")).key).toBe("n:!!!");
  });

  it("la negativa de una serie no bloquea a otra, que casa por título idéntico", async () => {
    const { kv, env, identity } = setup();
    const { def, getCatalog } = fakeSource(["Otra Serie", "琅琊榜"]);

    const goblin = await identity("a", "도깨비");
    expect(await resolveSourceEpisode(def, goblin, SXE, env)).toEqual({
      id: null,
      reason: "no-series",
    });
    expect(kv.store.has("seriesmap:v2nx:fake:n:도깨비")).toBe(true);

    const nirvana = await identity("b", "琅琊榜");
    expect(await resolveSourceEpisode(def, nirvana, SXE, env)).toEqual({
      id: "fake:1-1x1",
      reason: "ok",
    });

    const before = getCatalog.mock.calls.length;
    await resolveSourceEpisode(def, goblin, SXE, env);
    expect(getCatalog.mock.calls.length).toBe(before);
  });

  it("un número en común no basta para dar por buena otra serie", async () => {
    const { env, identity } = setup();
    const { def } = fakeSource(["Goblin 2"]);
    expect(
      await resolveSourceEpisode(def, await identity("a", "사랑 2"), SXE, env)
    ).toEqual({ id: null, reason: "no-series" });
  });
});
