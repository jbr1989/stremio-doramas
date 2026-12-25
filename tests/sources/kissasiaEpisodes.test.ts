import { afterEach, describe, expect, it, vi } from "vitest";
import { kissAsiaSource } from "../../src/sources/kiss/kissasia";
import { makeEnv } from "../helpers/fakeEnv";

const VIDEO = "https://cdn.example/video.mp4";

/** Simula la API; `episodes` es la respuesta de /api/episodes. */
function stubApi(episodes: () => Response) {
  const media: URLSearchParams[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: any) => {
      const url = new URL(String(input?.url ?? input));
      if (url.pathname === "/api/episodes") return episodes();
      if (url.pathname === "/api/get-media") {
        media.push(url.searchParams);
        return new Response(JSON.stringify({ success: true, videoUrl: VIDEO }));
      }
      return new Response("", { status: 404 });
    })
  );
  return media;
}

async function setup() {
  const env = makeEnv();
  await env.STREAM_CACHE!.put("ka:slug:mi-serie", JSON.stringify("42"));
  return env;
}

const json = (data: unknown) => () => new Response(JSON.stringify(data));
const ID = "kissasia:mi-serie-1x1";

describe("KissAsia: 1x1 de serie frente a película", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each<[string, () => Response]>([
    ["error de red", () => { throw new TypeError("network"); }],
    ["404", () => new Response("", { status: 404 })],
    ["JSON inválido", () => new Response("no-json")],
    ["respuesta que no es una lista", json({ error: "x" })],
  ])("%s al listar episodios: no la trata como película ni lo cachea", async (_n, episodes) => {
    const env = await setup();
    const media = stubApi(episodes);
    expect(await kissAsiaSource.getStreams(ID, env)).toEqual([]);
    expect(media).toHaveLength(0);
    expect(await env.STREAM_CACHE!.get("ka:eps:42")).toBeNull();
  });

  it("lista vacía confirmada: película, get-media sin episodeId", async () => {
    const media = stubApi(json([]));
    const streams = await kissAsiaSource.getStreams(ID, await setup());
    expect(streams.map((s) => s.url)).toEqual([VIDEO]);
    expect(media[0].get("contentId")).toBe("42");
    expect(media[0].has("episodeId")).toBe(false);
  });

  it("serie sin 1x1 en la lista: no la trata como película", async () => {
    const media = stubApi(json([{ id: 9, seasonNum: 1, episodeNum: 2 }]));
    expect(await kissAsiaSource.getStreams(ID, await setup())).toEqual([]);
    expect(media).toHaveLength(0);
  });

  it("serie con 1x1: pasa su episodeId", async () => {
    const media = stubApi(json([{ id: 8, seasonNum: 1, episodeNum: 1 }]));
    expect(await kissAsiaSource.getStreams(ID, await setup())).toHaveLength(1);
    expect(media[0].get("episodeId")).toBe("8");
  });
});
