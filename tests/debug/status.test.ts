import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../../src/index";
import { SOURCES } from "../../src/registry";
import type { Env } from "../../src/lib/types";
import { createFakeKV, makeEnv } from "../helpers/fakeEnv";

const SECRETS = {
  TMDB_KEY: "0123456789abcdef0123456789abcdef",
  FETCH_PROXY_URL: "https://proxy.example/fetch",
  MEDIAFLOW_URL: "http://192.168.1.2:8888",
  MEDIAFLOW_API_PASSWORD: "secreto-mediaflow",
  CF_ACCOUNT_ID: "fedcba9876543210fedcba9876543210",
  CF_API_TOKEN: "secreto-token",
};

async function debug(env: Env, qs = "") {
  const res = await worker.fetch(new Request(`http://worker/debug${qs}`), env);
  const text = await res.text();
  return { text, body: JSON.parse(text) };
}

function stubNet(tmdb: () => Response, deno: () => Response) {
  const mock = vi.fn(async (input: any) =>
    String(input).startsWith("https://api.themoviedb.org/") ? tmdb() : deno()
  );
  vi.stubGlobal("fetch", mock);
  return mock;
}

const tmdbOk = () => new Response("{}");
const relayOn = () => new Response('{"error":"invalid url"}', { status: 400 });
const relayOff = () =>
  new Response('{"error":"relay disabled (RELAY_ENABLED != true)"}', { status: 503 });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("/debug", () => {
  it("con configuración completa no avisa, no usa red y no filtra valores", async () => {
    const net = stubNet(tmdbOk, relayOn);
    const { text, body } = await debug(
      makeEnv({
        ...SECRETS,
        RELAY_ENABLED: "true",
        CF_VERSION_METADATA: { id: "v1", tag: "", timestamp: "2026-12-25T00:00:00Z" },
      })
    );
    expect(net).not.toHaveBeenCalled();
    expect(body).toMatchObject({
      deploy: { id: "v1" },
      tmdbKey: "set",
      kvBinding: "set",
      fetchProxy: "set",
      relay: "enabled",
      mediaflow: { url: "set", password: "set", active: true },
      browserRendering: { accountId: "set", token: "set", active: true },
      sources: { total: SOURCES.length },
      warnings: [],
    });
    expect(body.checks).toBeUndefined();
    for (const v of Object.values(SECRETS)) expect(text).not.toContain(v);
  });

  it("con configuración vacía avisa de lo que falta", async () => {
    const { body } = await debug(
      makeEnv({ TMDB_KEY: "", STREAM_CACHE: undefined as any })
    );
    expect(body.deploy).toBeNull();
    expect(body.warnings).toHaveLength(3);
    expect(body.warnings.join()).toMatch(/TMDB_KEY.*STREAM_CACHE.*FETCH_PROXY_URL/);
  });

  it("detecta configuraciones incoherentes", async () => {
    const { body } = await debug(
      makeEnv({
        FETCH_PROXY_URL: "https://proxy.example",
        MEDIAFLOW_URL: "http://mf",
        CF_API_TOKEN: "t",
      })
    );
    const w = body.warnings.join("\n");
    expect(w).toMatch(/no termina en \/fetch/);
    expect(w).toMatch(/RELAY_ENABLED no es true/);
    expect(w).toMatch(/falta CF_ACCOUNT_ID/);
    expect(body.mediaflow.active).toBe(false);
  });
});

describe("/debug: validación de formatos", () => {
  it.each([
    ["TMDB_KEY", "eyJhbGciOi.token", /TMDB_KEY: parece un token v4/],
    ["TMDB_KEY", "corta", /TMDB_KEY: no parece una clave v3/],
    ["TMDB_KEY", 12345, /TMDB_KEY: debe ser texto/],
    ["FETCH_PROXY_URL", "hola/fetch", /FETCH_PROXY_URL: no es una URL/],
    ["FETCH_PROXY_URL", { a: 1 }, /FETCH_PROXY_URL: debe ser texto/],
    ["MEDIAFLOW_URL", "ftp://mediaflow", /MEDIAFLOW_URL: no es una URL/],
    ["MEDIAFLOW_API_PASSWORD", 98765, /MEDIAFLOW_API_PASSWORD: debe ser texto/],
    ["RELAY_ENABLED", "yes", /RELAY_ENABLED: solo admite/],
    ["RELAY_ENABLED", 1, /RELAY_ENABLED: debe ser texto/],
    ["CF_ACCOUNT_ID", "mi-cuenta", /CF_ACCOUNT_ID: no parece/],
    ["CF_API_TOKEN", 98765, /CF_API_TOKEN: debe ser texto/],
    ["STREAM_CACHE", "texto-kv", /STREAM_CACHE: no es un namespace KV/],
  ])("%s = %j avisa sin mostrar el valor", async (name, value, expected) => {
    const { text, body } = await debug(
      makeEnv({ ...SECRETS, RELAY_ENABLED: "true", [name]: value } as any)
    );
    expect(body.warnings.join("\n")).toMatch(expected);
    if (name !== "RELAY_ENABLED") {
      expect(text).toContain('"invalid"');
      expect(text).not.toContain(typeof value === "object" ? '{"a":1}' : String(value));
    }
  });

  it("acepta RELAY_ENABLED booleano", async () => {
    const on = await debug(makeEnv({ ...SECRETS, RELAY_ENABLED: true } as any));
    expect(on.body).toMatchObject({ relay: "enabled", warnings: [] });
    const off = await debug(
      makeEnv({ ...SECRETS, MEDIAFLOW_URL: "", RELAY_ENABLED: false } as any)
    );
    expect(off.body).toMatchObject({ relay: "disabled", warnings: [] });
  });

  it("?check=1 no se cae con un KV y una clave de tipo erróneo", async () => {
    stubNet(tmdbOk, relayOff);
    const { body } = await debug(
      makeEnv({ ...SECRETS, STREAM_CACHE: "kv", TMDB_KEY: 1 } as any),
      "?check=1"
    );
    expect(body.checks).toMatchObject({
      kv: { ok: false },
      tmdb: { ok: false, error: "not configured" },
      deno: { ok: true },
    });
  });
});

describe("/debug?check=1", () => {
  it("comprueba los servicios y reutiliza el resultado 60 s", async () => {
    const net = stubNet(tmdbOk, relayOn);
    const kv = createFakeKV();
    const env = makeEnv({
      ...SECRETS,
      RELAY_ENABLED: "true",
      STREAM_CACHE: kv as unknown as KVNamespace,
    });
    const first = await debug(env, "?check=1");
    expect(first.body.checks).toMatchObject({
      cached: false,
      kv: { ok: true },
      tmdb: { ok: true },
      deno: { ok: true, relay: "enabled" },
    });
    expect(kv.ttls.get("debug:check:v1")).toBe(60);
    const second = await debug(env, "?check=1");
    expect(second.body.checks.cached).toBe(true);
    expect(net).toHaveBeenCalledTimes(2);
  });

  it("avisa si el relay no coincide entre Worker y Deno", async () => {
    stubNet(tmdbOk, relayOff);
    const { body } = await debug(
      makeEnv({ ...SECRETS, RELAY_ENABLED: "true" }),
      "?check=1"
    );
    expect(body.checks.deno).toMatchObject({ ok: true, relay: "disabled" });
    expect(body.warnings).toEqual([
      "RELAY_ENABLED no coincide: Worker enabled, Deno disabled",
    ]);
  });

  it("distingue clave inválida y un 503 ajeno al relay", async () => {
    stubNet(
      () => new Response("{}", { status: 401 }),
      () => new Response("caído", { status: 503 })
    );
    const { body } = await debug(makeEnv(SECRETS), "?check=1");
    expect(body.checks.tmdb).toMatchObject({ ok: false, error: "invalid key" });
    expect(body.checks.deno).toMatchObject({ ok: false, error: "unexpected HTTP 503" });
  });

  it("no filtra secretos en la respuesta, KV ni logs si la red falla", async () => {
    const logs = [
      vi.spyOn(console, "log").mockImplementation(() => {}),
      vi.spyOn(console, "error").mockImplementation(() => {}),
    ];
    vi.stubGlobal("fetch", async (u: any) => {
      throw new Error(`fallo en ${u}`);
    });
    const kv = createFakeKV();
    const { text, body } = await debug(
      makeEnv({ ...SECRETS, STREAM_CACHE: kv as unknown as KVNamespace }),
      "?check=1"
    );
    expect(body.checks.tmdb).toMatchObject({ ok: false, error: "request failed" });
    const all = text + [...kv.store.values()].join() + JSON.stringify(logs.map((l) => l.mock.calls));
    for (const v of Object.values(SECRETS)) expect(all).not.toContain(v);
  });

  it("sigue comprobando la red si KV falla", async () => {
    stubNet(tmdbOk, relayOff);
    const kv = { get: async () => { throw new Error("kv"); } };
    const { body } = await debug(
      makeEnv({ ...SECRETS, STREAM_CACHE: kv as unknown as KVNamespace }),
      "?check=1"
    );
    expect(body.checks).toMatchObject({ kv: { ok: false }, tmdb: { ok: true }, deno: { ok: true } });
  });

  it("corta a los 5 s un servicio que no responde", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    const pending = debug(makeEnv(SECRETS), "?check=1");
    await vi.advanceTimersByTimeAsync(5000);
    const { body } = await pending;
    expect(body.checks.tmdb).toMatchObject({ ok: false, error: "timeout" });
    expect(body.checks.deno).toMatchObject({ ok: false, error: "timeout" });
  });
});
