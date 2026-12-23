import { afterEach, describe, expect, it, vi } from "vitest";
import { SOURCES } from "../../src/registry";

const kisskh = SOURCES.find((s) => s.prefix === "kisskh")!;

describe("kisskh: ids de episodio", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("buildId de un slug no produce id (el fan-out se salta la fuente)", () => {
    expect(kisskh.buildId("boss-1x4")).toBe("");
  });

  it("getStreams con un slug no hace ninguna petición", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await kisskh.getStreams("kisskh:boss-1x4", {} as any);
    expect(r.streams).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
