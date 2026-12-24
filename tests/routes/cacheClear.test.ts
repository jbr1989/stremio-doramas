import { describe, expect, it } from "vitest";
import worker from "../../src/index";
import type { Env } from "../../src/lib/types";
import { makeEnv } from "../helpers/fakeEnv";

// KV fake con list paginado (máx 1000 por página, como KV real) y registro
// de las llamadas a list() para comprobar la reanudación por cursor.
function createPagedKV(keys: string[]) {
  const sorted = [...keys].sort();
  const store = new Set(sorted);
  const listCalls: Array<{ cursor?: string; limit?: number }> = [];
  return {
    store,
    listCalls,
    async list(opts: { cursor?: string; limit?: number } = {}) {
      listCalls.push({ cursor: opts.cursor, limit: opts.limit });
      const start = opts.cursor ? Number(opts.cursor) : 0;
      const size = Math.min(opts.limit ?? 1000, 1000);
      const slice = sorted.slice(start, start + size).filter((k) => store.has(k));
      const end = start + size;
      const done = end >= sorted.length;
      return {
        keys: slice.map((name) => ({ name })),
        list_complete: done,
        cursor: done ? undefined : String(end),
      };
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

function req(qs: string) {
  return new Request(`http://worker/cache-clear${qs}`);
}

function envWith(kv: unknown): Env {
  return { ...makeEnv(), STREAM_CACHE: kv } as unknown as Env;
}

describe("/cache-clear?all=1", () => {
  it("recorre 3 llamadas con cursor hasta borrar todas las claves", async () => {
    const keys = Array.from({ length: 1200 }, (_, i) => `stream:v5:k${String(i).padStart(4, "0")}`);
    const kv = createPagedKV(keys);
    const env = envWith(kv);

    const first = await (await worker.fetch(req("?all=1"), env)).json() as any;
    expect(first).toEqual({ deleted: 500, cursor: "500", done: false });
    expect(kv.store.size).toBe(700);

    const second = await (await worker.fetch(req(`?all=1&cursor=${first.cursor}`), env)).json() as any;
    expect(second).toEqual({ deleted: 500, cursor: "1000", done: false });
    expect(kv.store.size).toBe(200);

    const third = await (await worker.fetch(req(`?all=1&cursor=${second.cursor}`), env)).json() as any;
    expect(third).toEqual({ deleted: 200, done: true });
    expect(kv.store.size).toBe(0);

    // El cursor del cliente llega a list() y el limit nunca supera el presupuesto.
    expect(kv.listCalls.map((c) => c.cursor)).toEqual([undefined, "500", "1000"]);
    expect(kv.listCalls.every((c) => (c.limit ?? 0) <= 500)).toBe(true);
  });

  it("termina con done:true en una sola llamada si caben todas", async () => {
    const kv = createPagedKV(["a", "b", "c"]);
    const body = await (await worker.fetch(req("?all=1"), envWith(kv))).json() as any;
    expect(body).toEqual({ deleted: 3, done: true });
    expect(kv.store.size).toBe(0);
  });
});

describe("/cache-clear?key=", () => {
  it("borra una sola clave con la forma de siempre", async () => {
    const kv = createPagedKV(["stream:v5:x", "stream:v5:y"]);
    const body = await (await worker.fetch(req("?key=stream:v5:x"), envWith(kv))).json();
    expect(body).toEqual({ cleared: "stream:v5:x" });
    expect([...kv.store]).toEqual(["stream:v5:y"]);
    expect(kv.listCalls).toHaveLength(0);
  });
});

describe("/cache-clear sin KV", () => {
  it("devuelve el JSON de error si STREAM_CACHE no está ligado", async () => {
    const env = envWith(undefined);
    for (const qs of ["?all=1", "?key=x", ""]) {
      const body = await (await worker.fetch(req(qs), env)).json() as any;
      expect(body.error).toMatch(/Missing \?key=/);
    }
  });
});
