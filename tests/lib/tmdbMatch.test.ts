import { describe, expect, it } from "vitest";
import {
  tmdbBaseTitle,
  tmdbMatchAccepted,
  tmdbMetaTitle,
  tmdbScoreHint,
  tmdbScoreNames,
  tmdbSlugHint,
} from "../../src/lib/tmdb/match";

describe("tmdb matching puro", () => {
  it("tmdbBaseTitle quita año, subtítulo y temporada", () => {
    expect(tmdbBaseTitle("Our Sticky Love (2024)")).toBe("Our Sticky Love");
    expect(tmdbBaseTitle("X: Subtítulo")).toBe("X");
    expect(tmdbBaseTitle("X — Subtítulo")).toBe("X");
    expect(tmdbBaseTitle("Shadow Detective Season 2")).toBe(
      "Shadow Detective"
    );
    expect(tmdbBaseTitle("Serie Temporada 3: algo")).toBe("Serie");
    expect(tmdbBaseTitle("Simple")).toBe("Simple");
  });

  it("tmdbMetaTitle extrae título limpio y año", () => {
    expect(tmdbMetaTitle({ name: "Goblin (2016)" })).toEqual({
      title: "Goblin",
      year: "2016",
    });
    expect(
      tmdbMetaTitle({ name: "Ver Serie Subtitulado", releaseInfo: "2020–" })
    ).toEqual({ title: "Serie", year: "2020" });
    expect(tmdbMetaTitle({ name: "Serie (2022)", releaseInfo: "2019-05" })).toEqual({
      title: "Serie",
      year: "2019",
    });
  });

  it("tmdbScoreNames puntúa contra todos los nombres", () => {
    expect(
      tmdbScoreNames(["Acaramelados", "Our Sticky Love"], "Our Sticky Love")
    ).toBe(1);
    expect(tmdbScoreNames(["Otra Cosa", ""], "Our Sticky Love")).toBe(0);
    expect(tmdbScoreNames([], "X")).toBe(0);
  });

  it("tmdbSlugHint limpia sufijos y devuelve palabras", () => {
    expect(tmdbSlugHint("dflix:yunchus-vengeance")).toBe("yunchus vengeance");
    expect(tmdbSlugHint("dyt:la-venganza-latino-sub-espanol")).toBe(
      "la venganza"
    );
    expect(tmdbSlugHint("yandi:foo-2024")).toBe("foo");
    expect(tmdbSlugHint("x:ab")).toBe("");
  });

  it("tmdbScoreHint tolera el posesivo del slug", () => {
    expect(tmdbScoreHint(["Yunchu's Vengeance"], "yunchus vengeance")).toBe(1);
    expect(tmdbScoreHint(["Otra Serie"], "yunchus vengeance")).toBe(0);
  });

  it("tmdbMatchAccepted aplica score mínimo o via explícita", () => {
    const base = { tmdbId: 1 } as any;
    expect(tmdbMatchAccepted(base, 0.5)).toBe(true);
    expect(tmdbMatchAccepted(base, 0.49)).toBe(false);
    expect(tmdbMatchAccepted({ ...base, matchVia: "slug" }, 0)).toBe(true);
    expect(tmdbMatchAccepted({ ...base, matchVia: "single" }, 0)).toBe(true);
    expect(tmdbMatchAccepted({ tmdbId: 0 } as any, 1)).toBe(false);
  });
});