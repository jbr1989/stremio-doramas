import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/fetchHtml", async (original) => ({
  ...(await original<object>()),
  fetchHtml: vi.fn(),
}));
vi.mock("../../src/lib/http", async (original) => ({
  ...(await original<object>()),
  netFetch: vi.fn(),
  racerFetch: vi.fn(),
}));

import { fetchHtml } from "../../src/lib/fetchHtml";
import { netFetch, racerFetch } from "../../src/lib/http";
import { resolveEpisodeSlug } from "../../src/lib/slugmap";
import { dlatSource } from "../../src/sources/dooplay/doramas";
import { doramaSubSource } from "../../src/sources/doramasub";
import { doramaYtSource } from "../../src/sources/doramasyt";
import { kplaySource } from "../../src/sources/kdramasplay";
import { createFakeKV, makeEnv } from "../helpers/fakeEnv";

const SERIES_NEG = "epmap:v1nx:test:mi jefe secreto";
const EP9_NEG = `${SERIES_NEG}:1x9`;

type Adapter = Parameters<typeof resolveEpisodeSlug>[0];

function setup(over: Partial<Adapter> = {}) {
  const kv = createFakeKV();
  const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
  const adapter = {
    site: "test",
    searchSeries: vi.fn<Adapter["searchSeries"]>(async () => ["mi-jefe-secreto"]),
    fetchEpisodes: vi.fn<Adapter["fetchEpisodes"]>(async () => [
      { s: 1, e: 1, epSlug: "propio-1x1" },
    ]),
    ...over,
  };
  const ask = (ep: number) =>
    resolveEpisodeSlug(adapter, `mi-jefe-secreto-1x${ep}`, env);
  return { kv, adapter, ask };
}

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.mocked(fetchHtml).mockReset();
  vi.mocked(netFetch).mockReset();
  vi.mocked(racerFetch).mockReset();
  vi.restoreAllMocks();
});

describe("slugmap: caché negativa epmap:v1nx", () => {
  it("serie ausente: se guarda 1 h y no se vuelve a buscar", async () => {
    const searchSeries = vi.fn(async () => [] as string[]);
    const { kv, ask } = setup({ searchSeries });
    expect(await ask(1)).toBeNull();
    expect(kv.ttls.get(SERIES_NEG)).toBe(3600);
    expect(await ask(2)).toBeNull();
    expect(searchSeries).toHaveBeenCalledTimes(1);
  });

  it("episodio ausente: solo bloquea ese episodio", async () => {
    const { kv, adapter, ask } = setup();
    expect(await ask(9)).toBeNull();
    expect(kv.ttls.get(EP9_NEG)).toBe(3600);
    expect(kv.store.has(SERIES_NEG)).toBe(false);
    expect(await ask(9)).toBeNull();
    expect(adapter.searchSeries).toHaveBeenCalledTimes(1);
    expect(await ask(1)).toBe("propio-1x1");
  });

  it.each<[string, Partial<Adapter>]>([
    ["la búsqueda lanza", { searchSeries: async () => { throw new Error("red"); } }],
    ["falla una de las búsquedas", { searchSeries: async (_t, onFail) => { onFail(new Error("red")); return []; } }],
    ["la lista de episodios lanza", { fetchEpisodes: async () => { throw new Error("red"); } }],
    ["la lista de episodios viene vacía", { fetchEpisodes: async () => [] }],
    ["la lista está incompleta", { fetchEpisodes: async (_s, onFail) => { onFail("cortada"); return [{ s: 1, e: 1, epSlug: "x" }]; } }],
  ])("no guarda nada si %s", async (_n, over) => {
    const { kv, ask } = setup(over);
    expect(await ask(9)).toBeNull();
    expect(kv.store.size).toBe(0);
  });

  it("una búsqueda fallida no impide usar el candidato de otra", async () => {
    const { ask } = setup({
      searchSeries: async (_t, onFail) => {
        onFail(new Error("red"));
        return ["mi-jefe-secreto"];
      },
    });
    expect(await ask(1)).toBe("propio-1x1");
  });

  it("no guarda nada si se agota el presupuesto", async () => {
    vi.useFakeTimers();
    const { kv, ask } = setup({ searchSeries: () => new Promise(() => {}) });
    const pending = ask(1);
    await vi.advanceTimersByTimeAsync(12000);
    expect(await pending).toBeNull();
    expect(kv.store.size).toBe(0);
  });
});

describe("las fuentes distinguen fallo de red de serie ausente", () => {
  const NONCE = `<script>{"nonce":"abcdef0123"}</script>`;
  const run = async (source: unknown) => {
    const kv = createFakeKV();
    const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
    expect(
      await (source as any).resolveEpisodeSlug("mi-jefe-secreto-1x1", env)
    ).toBeNull();
    return [...kv.store.keys()];
  };

  it.each([
    ["dlat", dlatSource, "<html></html>"],
    ["dsub", doramaSubSource, `{"feed":{}}`],
    ["dyt", doramaYtSource, "<html></html>"],
  ])("%s", async (prefix, source, empty) => {
    vi.mocked(fetchHtml).mockRejectedValue(new Error("red"));
    vi.mocked(racerFetch).mockRejectedValue(new Error("red"));
    expect(await run(source)).toEqual([]);

    vi.mocked(fetchHtml).mockResolvedValue(empty);
    vi.mocked(racerFetch).mockResolvedValue(empty);
    expect(await run(source)).toEqual([`epmap:v1nx:${prefix}:mi jefe secreto`]);
  });

  it.each([
    ["HTTP 500", NONCE, () => new Response("", { status: 500 }), false],
    ["nonce rechazado", NONCE, () => new Response(`{"error":"no_verify_nonce"}`), false],
    ["sin nonce", "<html></html>", () => new Response("{}"), false],
    ["sin resultados", NONCE, () => new Response(`{"error":"no_posts"}`), true],
  ])("kplay: %s", async (_n, html, rest, cached) => {
    vi.mocked(fetchHtml).mockResolvedValue(html);
    vi.mocked(netFetch).mockImplementation(async () => rest());
    expect(await run(kplaySource)).toEqual(
      cached ? ["epmap:v1nx:kplay:mi jefe secreto"] : []
    );
  });
});