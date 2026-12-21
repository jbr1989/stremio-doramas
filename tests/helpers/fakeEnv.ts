import type { Env } from "../../src/lib/types";

export type FakeKV = {
  store: Map<string, string>;
  ttls: Map<string, number>;
  get: (key: string) => Promise<string | null>;
  put: (key: string, value: string, opts?: { expirationTtl?: number }) => Promise<void>;
  delete: (key: string) => Promise<void>;
};

export function createFakeKV(): FakeKV {
  const store = new Map<string, string>();
  const ttls = new Map<string, number>();
  return {
    store,
    ttls,
    async get(key) {
      return store.has(key) ? store.get(key)! : null;
    },
    async put(key, value, opts) {
      store.set(key, value);
      if (opts?.expirationTtl != null) ttls.set(key, opts.expirationTtl);
    },
    async delete(key) {
      store.delete(key);
      ttls.delete(key);
    },
  };
}

export function makeEnv(overrides: Partial<Env> = {}): Env {
  const kv = createFakeKV();
  return {
    STREAM_CACHE: kv as unknown as KVNamespace,
    TMDB_KEY: "test-key",
    FETCH_PROXY_URL: "",
    CF_ACCOUNT_ID: "",
    CF_API_TOKEN: "",
    ...overrides,
  };
}

export function fakeJsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}