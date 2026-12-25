import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeKV, makeEnv } from "../helpers/fakeEnv";

const mocks = vi.hoisted(() => ({ resolutions: new Map<string, any>() }));

vi.mock("../../src/registry", () => ({
  SOURCES: [{ prefix: "a" }, { prefix: "b" }],
}));
vi.mock("../../src/lib/identity/seriesIdentity", () => ({
  resolveIdentity: vi.fn(async () => ({ key: "tmdb:7", names: ["Goblin"] })),
}));
vi.mock("../../src/lib/identity/seriesMatch", () => ({
  resolveEpisodeResolutions: vi.fn(async () => mocks.resolutions),
}));

import { computeCoverage, readCoverage } from "../../src/lib/identity/coverage";

const KEY = "tmdb:cover:v1:7";
const OK = { id: "a:goblin-1x1", reason: "ok" };

describe("computeCoverage: duración de la caché", () => {
  beforeEach(() => mocks.resolutions.clear());

  async function run(b?: { id: null; reason: string }) {
    const kv = createFakeKV();
    const env = makeEnv({ STREAM_CACHE: kv as unknown as KVNamespace });
    mocks.resolutions.set("a", OK);
    if (b) mocks.resolutions.set("b", b);
    const cov = await computeCoverage(7, env);
    expect(await readCoverage(7, env)).toEqual(cov);
    return { ttl: kv.ttls.get(KEY), cov: cov! };
  }

  it.each(["no-series", "no-episode"])("%s es respuesta clara: 24 h", async (reason) => {
    expect((await run({ id: null, reason })).ttl).toBe(24 * 3600);
  });

  it.each(["timeout", "error"])("%s no es definitivo: 1 h", async (reason) => {
    const { ttl, cov } = await run({ id: null, reason });
    expect(ttl).toBe(3600);
    expect(cov.found).toBe(1);
  });

  it("una fuente sin resolución (presupuesto agotado) cuenta como timeout: 1 h", async () => {
    const { ttl, cov } = await run();
    expect(ttl).toBe(3600);
    expect(cov.sources.b).toEqual({ reason: "timeout" });
  });
});
