import { describe, expect, it } from "vitest";
import {
  normTitle,
  scoreTitle,
  scoreTokens,
  searchVariants,
  titleTokens,
} from "../../src/lib/titleMatch";

describe("titleMatch", () => {
  it("normTitle normaliza acentos, & y posesivos", () => {
    expect(normTitle("La Venganza de Yunchu")).toBe("la venganza de yunchu");
    expect(normTitle("Yunchu's Vengeance")).toBe("yunchu vengeance");
    expect(normTitle("Amor & Muerte")).toBe("amor and muerte");
    expect(normTitle("  Séñor—¿Qué?  ")).toBe("senor que");
    expect(normTitle("")).toBe("");
  });

  it("titleTokens quita stopwords de catálogo y artículos", () => {
    expect(titleTokens("Ver El Juego del Calamar Latino")).toEqual([
      "juego",
      "calamar",
    ]);
    expect(titleTokens("The Glory of the Sea")).toEqual(["glory", "sea"]);
    expect(titleTokens("   ")).toEqual([]);
  });

  it("scoreTokens exige dos tokens comunes en títulos multi-palabra", () => {
    expect(scoreTokens(["a", "b"], ["a", "b"])).toBe(1);
    expect(scoreTokens(["goblin"], ["goblin", "dios"])).toBe(1);
    expect(scoreTokens(["amor", "muerte"], ["amor", "vida"])).toBe(0);
    expect(scoreTokens(["amor", "muerte"], ["vida", "mar"])).toBe(0);
    expect(scoreTokens([], ["a"])).toBe(0);
  });

  it("scoreTitle puntúa títulos visibles", () => {
    expect(scoreTitle("Goblin", "Goblin: El Gran Dios")).toBe(1);
    expect(scoreTitle("Amor y Muerte", "Amor y Vida")).toBe(0);
    expect(scoreTitle("Nuestro Amor", "Nuestro Amor")).toBe(1);
  });

  it("searchVariants devuelve la frase y las dos primeras palabras significativas", () => {
    expect(searchVariants("Ver El Juego del Calamar Latino")).toEqual([
      "Ver El Juego del Calamar Latino",
      "Juego Calamar",
    ]);
    expect(searchVariants("Goblin")).toEqual(["Goblin"]);
    expect(searchVariants("   ")).toEqual([]);
    expect(searchVariants("Juego Calamar")).toEqual(["Juego Calamar"]);
  });
});