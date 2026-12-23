import { afterEach, describe, expect, it, vi } from "vitest";
import { gqlFetch } from "../../src/lib/gql";

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("gqlFetch — failover de orígenes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("devuelve data del primer origen que responde", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: any, init: any) => {
      calls.push(init.headers.Origin);
      return respond({ data: { ok: 1 } });
    }));
    const data = await gqlFetch("https://api.x/gql", "q", {}, ["https://a.x", "https://b.x"]);
    expect(data).toEqual({ ok: 1 });
    expect(calls).toEqual(["https://a.x"]);
  });

  it("pasa al siguiente origen si el primero da errors[] o HTTP != 2xx", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_u: any, init: any) => {
      if (init.headers.Origin === "https://a.x") return respond({ errors: [{ message: "boom" }] });
      return respond({ data: { from: "b" } });
    }));
    const data = await gqlFetch("https://api.x/gql", "q", {}, ["https://a.x", "https://b.x"]);
    expect(data).toEqual({ from: "b" });
  });

  it("lanza un error que acumula la causa de cada origen si todos fallan", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => respond({}, 503)));
    await expect(
      gqlFetch("https://api.x/gql", "q", {}, ["https://a.x", "https://b.x"])
    ).rejects.toThrow(/https:\/\/a\.x: HTTP 503.*https:\/\/b\.x: HTTP 503/);
  });
});
