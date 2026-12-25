import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../../src/index";
import { makeEnv } from "../helpers/fakeEnv";

// Las rutas /proxy/* eran proxies abiertos: no deben volver a pedir la URL
// que manda el cliente.
describe("rutas /proxy/* eliminadas", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(["m3u8", "seg"])("/proxy/%s devuelve 404 sin salir a la red", async (route) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const target = encodeURIComponent("https://example.com/index.html");
    const r = await worker.fetch(
      new Request(`http://worker/proxy/${route}?url=${target}`),
      makeEnv()
    );
    expect(r.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
