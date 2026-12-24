import { describe, it, expect } from "vitest";
// @ts-ignore -- node types no están en tsconfig; el test solo lee texto fuente
import { readFileSync } from "node:fs";
import { bingeGroupOf } from "../src/lib/streams";

describe("bingeGroupOf", () => {
  it("devuelve prefijo-familia", () => {
    expect(bingeGroupOf("kissasia", "hls")).toBe("kissasia-hls");
    expect(bingeGroupOf("kplay", "dood")).toBe("kplay-dood");
  });
});

describe("bingeGroup sin datos de episodio", () => {
  const files = [
    "src/lib/extractors.ts",
    "src/sources/onetouchtv.ts",
    "src/sources/pandrama.ts",
    "src/sources/kiss/kissasia.ts",
    "src/sources/kiss/kisskh.ts",
    "src/sources/kiss/kisskhclub.ts",
    "src/sources/kiss/kisskhorg.ts",
  ];
  for (const f of files) {
    it(f + " no usa contentId/serverName/epSlug en bingeGroup", () => {
      const src = readFileSync(new URL("../" + f, import.meta.url), "utf8");
      const bad = src
        .split(/\r?\n/)
        .filter((l: string) => /bingeGroup/.test(l) && !/bingeGroupOf\(/.test(l) && !/^\s*(\/\/|\*|\/\*\*)/.test(l) && !/^import /.test(l));
      expect(bad).toEqual([]);
      const dataInBinge = src
        .split(/\r?\n/)
        .filter((l: string) => /bingeGroupOf\([^)]*(contentId|serverName|epSlug)/.test(l));
      expect(dataInBinge).toEqual([]);
    });
  }
});
