import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cacheGet } from "../../src/lib/cache";

const kvWith = (get: () => Promise<string | null>) =>
  ({ get }) as unknown as KVNamespace;

describe("cacheGet: avisos", () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    log = vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("un fallo de KV devuelve null y avisa con la clave", async () => {
    const kv = kvWith(async () => {
      throw new Error("KV caído");
    });
    expect(await cacheGet("meta:v3:x", kv)).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0][0])).toContain("KV read failed for meta:v3:x");
    expect(String(log.mock.calls[0][0])).toContain("KV caído");
  });

  it("un JSON roto devuelve null y avisa sin mostrar el contenido", async () => {
    expect(await cacheGet("meta:v3:x", kvWith(async () => "secreto{"))).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0][0])).toContain("meta:v3:x");
    expect(String(log.mock.calls[0][0])).not.toContain("secreto");
  });

  it("una clave ausente, un valor válido o la falta de KV no avisan", async () => {
    expect(await cacheGet("k", kvWith(async () => null))).toBeNull();
    expect(await cacheGet("k", kvWith(async () => '{"a":1}'))).toEqual({ a: 1 });
    expect(await cacheGet("k", undefined)).toBeNull();
    expect(log).not.toHaveBeenCalled();
  });
});
