import { describe, expect, it } from "vitest";
import {
  normTitle,
  scoreTitle,
  scoreTokens,
  searchVariants,
  titleKey,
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

  it("titleKey coincide con normTitle en latino y conserva otros alfabetos", () => {
    for (const t of ["Yunchu's Vengeance", "Amor & Muerte", "Séñor—¿Qué?", "!!!", ""]) {
      expect(titleKey(t)).toBe(normTitle(t));
    }
    expect(titleKey("도깨비")).toBe("도깨비");
    expect(titleKey("도깨비".normalize("NFD"))).toBe("도깨비");
    expect(titleKey("사랑 2")).not.toBe(titleKey("琅琊榜 2"));
    expect(titleKey("รัก: ภาค 2")).toBe("รัก ภาค 2");
  });

  it("scoreTitle con otros alfabetos: idéntico sí, un número suelto no", () => {
    expect(scoreTitle("琅琊榜", "琅琊榜")).toBe(1);
    expect(scoreTitle("琅琊榜", "도깨비")).toBe(0);
    expect(scoreTitle("사랑 2", "사랑 2")).toBe(1);
    expect(scoreTitle("사랑 2", "Goblin 2")).toBe(0);
    expect(scoreTitle("Goblin 2", "사랑 2")).toBe(0);
    expect(scoreTitle("사랑 2", "琅琊榜 2")).toBe(0);
    expect(scoreTitle("Goblin 도깨비", "Goblin")).toBe(1);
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