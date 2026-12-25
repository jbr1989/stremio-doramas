import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handler } from "../../deno/handler";

const BASE = "https://proxy.test";
const TARGET = "https://doramaslat.com/";
const upstream = vi.fn();

const get = (path: string, relayEnabled = false) =>
  handler(new Request(`${BASE}${path}`), { relayEnabled });

beforeEach(() => {
  upstream.mockReset();
  upstream.mockImplementation(async () => new Response("<html>ok</html>"));
  vi.stubGlobal("fetch", upstream);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("router del servicio Deno", () => {
  it("/fetch?url= relaya el HTML aunque el relay de media esté apagado", async () => {
    const res = await get(`/fetch?url=${encodeURIComponent(TARGET)}`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<html>ok</html>");
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(upstream.mock.calls[0][0]).toBe(TARGET);
  });

  it.each(["/fetch", "/fetch?url=", "/fetch?url=%20"])("%s da 400 sin red", async (path) => {
    expect((await get(path)).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  });

  it.each(["/", `/?url=${TARGET}`])("%s muestra el uso sin red", async (path) => {
    const res = await get(path);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
    expect(upstream).not.toHaveBeenCalled();
  });

  it.each(["/loquesea", "/fetch/", "/fetch/x", "/FETCH", "/streamwish", "/savefiles"])(
    "%s?url= da 404 sin red",
    async (path) => {
      expect((await get(`${path}?url=${TARGET}`, true)).status).toBe(404);
      expect(upstream).not.toHaveBeenCalled();
    }
  );

  it.each(["/embed", "/mp4", "/hls"])("%s da 503 con el relay apagado", async (path) => {
    expect((await get(`${path}?url=${TARGET}&u=${TARGET}`)).status).toBe(503);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("/hls llega a su handler con el relay encendido", async () => {
    expect((await get("/hls?u=https://example.com/a.m3u8", true)).status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("OPTIONS responde 204", async () => {
    const res = await handler(new Request(`${BASE}/fetch`, { method: "OPTIONS" }), { relayEnabled: false });
    expect(res.status).toBe(204);
  });
});
