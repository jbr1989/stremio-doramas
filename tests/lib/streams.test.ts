import { describe, expect, it } from "vitest";
import { makeStreamDeduper, mapLimit } from "../../src/lib/streams";

describe("streams helpers", () => {
  it("makeStreamDeduper deduplica por url/externalUrl y conserva el orden", () => {
    const { add, streams } = makeStreamDeduper();
    add({ url: "https://a/1.m3u8", name: "A" });
    add({ url: "https://a/1.m3u8", name: "A dup" });
    add({ externalUrl: "https://b/watch", name: "B" });
    add({ externalUrl: "https://b/watch", name: "B dup" });
    add({ url: "https://c/2.mp4", name: "C" });
    add({ name: "sin url" });
    expect(streams.map((s) => s.name)).toEqual(["A", "B", "C"]);
  });

  it("mapLimit respeta la concurrencia máxima y preserva el orden", async () => {
    let active = 0;
    let maxActive = 0;
    const items = [1, 2, 3, 4, 5, 6];
    const out = await mapLimit(items, 2, async (n) => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return n * 10;
    });
    expect(out).toEqual([10, 20, 30, 40, 50, 60]);
    expect(maxActive).toBeLessThanOrEqual(2);
    expect(maxActive).toBe(2);
  });

  it("mapLimit con lista vacía devuelve lista vacía", async () => {
    expect(await mapLimit([], 3, async (x) => x)).toEqual([]);
  });
});