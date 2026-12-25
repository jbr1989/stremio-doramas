import { afterEach, describe, expect, it, vi } from "vitest";
import { embedProbe } from "../../src/lib/embedProbe";

afterEach(() => vi.unstubAllGlobals());

function kv(initial: string | null = null) {
  return { get: vi.fn(async () => initial), put: vi.fn(async () => undefined) };
}

describe("embedProbe", () => {
  it("200 de Deno → true y cachea '1' 24 h", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    const store = kv();
    expect(await embedProbe("https://d.example", "https://dhtpre.com/embed/abc123", { STREAM_CACHE: store } as any)).toBe(true);
    expect(store.put).toHaveBeenCalledWith("embedprobe:v1:dhtpre.com", "1", { expirationTtl: 86400 });
  });
  it("410 de Deno → false y cachea '0' 1 h", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 410 })));
    const store = kv();
    expect(await embedProbe("https://d.example", "https://dhtpre.com/embed/abc123", { STREAM_CACHE: store } as any)).toBe(false);
    expect(store.put).toHaveBeenCalledWith("embedprobe:v1:dhtpre.com", "0", { expirationTtl: 3600 });
  });
  it("usa la caché sin llamar a Deno", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", f);
    expect(await embedProbe("https://d.example", "https://dhtpre.com/embed/abc123", { STREAM_CACHE: kv("1") } as any)).toBe(true);
    expect(f).not.toHaveBeenCalled();
  });
  it("error de red → false y no cachea", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    const store = kv();
    expect(await embedProbe("https://d.example", "https://dhtpre.com/embed/abc123", { STREAM_CACHE: store } as any)).toBe(false);
    expect(store.put).not.toHaveBeenCalled();
  });

  it("si falla la lectura de KV, pregunta a Deno", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const store = {
      get: vi.fn(async () => {
        throw new Error("KV get");
      }),
      put: vi.fn(async () => {}),
    };
    expect(await embedProbe("https://d.example", "https://dhtpre.com/embed/abc123", { STREAM_CACHE: store } as any)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("si falla la escritura en KV, conserva la respuesta de Deno", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 200 })));
    const store = {
      get: vi.fn(async () => null),
      put: vi.fn(async () => {
        throw new Error("KV put");
      }),
    };
    expect(await embedProbe("https://d.example", "https://dhtpre.com/embed/abc123", { STREAM_CACHE: store } as any)).toBe(true);
    expect(store.put).toHaveBeenCalledTimes(1);
  });
});
