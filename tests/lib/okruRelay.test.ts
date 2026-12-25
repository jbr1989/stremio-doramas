import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveEmbed } from "../../src/lib/extractors";
import { relayBaseFromEnv } from "../../src/lib/hosts";
import { handler } from "../../deno/handler";

const DENO = "https://proxy.test";
const EMBED = "https://ok.ru/videoembed/9375515216431";
const VIDEO = "https://vd400.okcdn.ru/?sig=abc&id=1";
const upstream = vi.fn();

beforeEach(() => {
  upstream.mockReset();
  vi.stubGlobal("fetch", upstream);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const env = (relay: string) => ({ FETCH_PROXY_URL: `${DENO}/fetch`, RELAY_ENABLED: relay }) as any;
const resolve = (embed: string, relay: string) =>
  resolveEmbed({ embed, denoBase: relayBaseFromEnv(env(relay)), env: env(relay) });
const deno = (path: string, relayEnabled: boolean) => handler(new Request(DENO + path), { relayEnabled });
const embedPath = `/embed?url=${encodeURIComponent(EMBED)}`;

describe("ok.ru depende solo de RELAY_ENABLED", () => {
  it("Worker, relay apagado: solo enlace externo y sin red", async () => {
    expect(await resolve(EMBED, "false")).toEqual([{ kind: "external" }]);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("Worker, relay encendido: MP4 por Deno y enlace externo", async () => {
    // La sonda del Worker la responde el router real de Deno.
    upstream.mockImplementation((url: string) => handler(new Request(url), { relayEnabled: true }));
    expect(await resolve(EMBED, "true")).toEqual([
      { kind: "direct", url: DENO + embedPath, family: "okru", ext: "mp4" },
      { kind: "external" },
    ]);
  });

  it("Worker: /video/<id> sigue siendo externo con el relay encendido", async () => {
    expect(await resolve("https://ok.ru/video/16888194206433", "true")).toEqual([{ kind: "external" }]);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("Deno, relay apagado: 503 sin red", async () => {
    expect((await deno(embedPath, false)).status).toBe(503);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("Deno, relay encendido: redirige al relay de MP4", async () => {
    const opts = JSON.stringify({ videos: [{ name: "full", url: VIDEO }] }).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    upstream.mockResolvedValue(new Response(`<div data-options="${opts}"></div>`));
    const res = await deno(embedPath, true);
    expect(res.status).toBe(302);
    const target = new URL(res.headers.get("location")!);
    expect(target.origin + target.pathname).toBe(`${DENO}/mp4`);
    expect(target.searchParams.get("url")).toBe(VIDEO);
  });

  it("Deno: el MP4 no se desvía a mediaflow, que sale por otra IP", async () => {
    vi.stubGlobal("Deno", { env: { get: (k: string) => (k === "MEDIAFLOW_URL" ? "https://mf.test" : undefined) } });
    upstream.mockResolvedValue(new Response("video", { status: 206 }));
    const res = await deno(`/mp4?url=${encodeURIComponent(VIDEO)}&r=${encodeURIComponent("https://ok.ru/")}`, true);
    expect(res.status).toBe(206);
    expect(upstream.mock.calls[0][0]).toBe(VIDEO);

    const dood = await deno(`/mp4?url=${encodeURIComponent("https://x.cloudatacdn.com/v")}`, true);
    expect(dood.headers.get("location")).toContain("https://mf.test/proxy/stream");
  });
});