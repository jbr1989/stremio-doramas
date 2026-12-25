import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleHls } from "../../deno/routes/hls";

const CDN = "https://cdn-tnmr.org/hls";
const REFERER = "https://luluvdo.com/e/abc";
const upstream = vi.fn();
const hls = (file: string) => handleHls(`${CDN}/${file}`, REFERER, "https://proxy.test");

/** Body que entrega `text` a los `delayMs` y que, como el fetch real, falla si
 *  la señal se aborta antes. */
function slowBody(text: string, delayMs: number, signal: AbortSignal): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(c) {
      const t = setTimeout(() => {
        c.enqueue(new TextEncoder().encode(text));
        c.close();
      }, delayMs);
      signal.addEventListener("abort", () => {
        clearTimeout(t);
        c.error(signal.reason);
      });
    },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  // AbortSignal.timeout usa un reloj nativo que los fake timers no controlan.
  vi.spyOn(AbortSignal, "timeout").mockImplementation((delay) => {
    const ac = new AbortController();
    setTimeout(() => ac.abort(new DOMException("timeout", "TimeoutError")), delay);
    return ac.signal;
  });
  upstream.mockReset();
  vi.stubGlobal("fetch", upstream);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("timeout de /hls", () => {
  it("no corta un segmento cuyo body tarda más de 15 s", async () => {
    upstream.mockImplementation(async (_u: string, init: RequestInit) =>
      new Response(slowBody("segmento", 60_000, init.signal!), { headers: { "Content-Type": "video/MP2T" } }));
    const res = await hls("seg1.ts");
    const body = res.text().catch((e) => `cortado: ${e}`);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await body).toBe("segmento");
  });

  it("tampoco lo corta si llega en el reintento con Chrome", async () => {
    upstream.mockImplementationOnce(async () => new Response("no", { status: 403 }));
    upstream.mockImplementationOnce(async (_u: string, init: RequestInit) =>
      new Response(slowBody("segmento", 60_000, init.signal!)));
    const res = await hls("seg1.ts");
    const body = res.text().catch((e) => `cortado: ${e}`);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await body).toBe("segmento");
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it("da 502 si las cabeceras no llegan en 15 s", async () => {
    upstream.mockImplementation((_u: string, init: RequestInit) =>
      new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))));
    const res = hls("seg1.ts");
    await vi.advanceTimersByTimeAsync(15_000);
    expect((await res).status).toBe(502);
  });

  it("da 502 si el body de una playlist no llega en 15 s", async () => {
    upstream.mockImplementation(async (_u: string, init: RequestInit) =>
      new Response(slowBody("#EXTM3U\n#EXTINF:6,\nseg1.ts\n", 60_000, init.signal!)));
    const res = hls("index.m3u8");
    await vi.advanceTimersByTimeAsync(15_000);
    expect((await res).status).toBe(502);
  });
});