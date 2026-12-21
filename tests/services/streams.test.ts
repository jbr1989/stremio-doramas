import { describe, expect, it } from "vitest";
import { sourceRows } from "../../src/services/streams";
import type { SourceStreamStatus } from "../../src/lib/types";

describe("sourceRows", () => {
  const rows = (sources: SourceStreamStatus[]) => sourceRows(sources);

  it("solo emite filas para fuentes con count 0", () => {
    const out = rows([
      { prefix: "a", label: "A", siteUrl: "https://a", count: 2, ok: true },
      { prefix: "b", label: "B", siteUrl: "https://b", count: 0, ok: true },
      { prefix: "c", label: "C", siteUrl: "https://c", count: 0, ok: false },
    ]);
    expect(out).toEqual([
      {
        name: "B",
        title: "❌ No devuelve nada",
        externalUrl: "https://b",
      },
      {
        name: "C",
        title: "⚠️ Error o timeout",
        externalUrl: "https://c",
      },
    ]);
  });

  it("las filas llevan title O externalUrl válidos y nunca description", () => {
    const out = rows([
      { prefix: "x", label: "X", siteUrl: "https://x", count: 0, ok: true },
    ]);
    expect(out).toHaveLength(1);
    const row = out[0] as Record<string, unknown>;
    expect(row.title).toBeTypeOf("string");
    expect(row.description).toBeUndefined();
    expect(row.externalUrl).toBe("https://x");
  });
});