import { describe, expect, it } from "vitest";
import { cleanTitle, decodeEntities, toMetaPreview } from "../../src/lib/html";

describe("html helpers", () => {
  it("decodeEntities decodifica entidades con nombre, numéricas y deja las desconocidas", () => {
    expect(decodeEntities("Caf&eacute; &amp; T&eacute;")).toBe("Café & Té");
    expect(decodeEntities("A&nbsp;B")).toBe("A B");
    expect(decodeEntities("Espera&hellip;")).toBe("Espera…");
    expect(decodeEntities("&#39;hola&#39;")).toBe("'hola'");
    expect(decodeEntities("&foo;")).toBe("&foo;");
  });

  it("cleanTitle limpia títulos de catálogo", () => {
    expect(cleanTitle("Ver Goblin: El Gran Dios Subtitulado")).toBe(
      "Goblin: El Gran Dios"
    );
    expect(cleanTitle("Serie – Latino")).toBe("Serie");
    expect(cleanTitle("Serie — Otra cosa")).toBe("Serie");
    expect(cleanTitle("Serie | Otra cosa")).toBe("Serie");
    expect(cleanTitle("Serie (en emisión)")).toBe("Serie");
    expect(cleanTitle("Serie (finalizado)")).toBe("Serie");
    expect(cleanTitle("Drama&nbsp;&nbsp;Latino")).toBe("Drama");
    expect(cleanTitle("Ver  Hola   Mundo Online")).toBe("Hola Mundo");
  });

  it("toMetaPreview rellena el shape de Stremio", () => {
    expect(
      toMetaPreview({ id: "dlat:x", name: "X", poster: "https://img/x.jpg" })
    ).toEqual({
      id: "dlat:x",
      type: "series",
      name: "X",
      poster: "https://img/x.jpg",
      posterShape: "poster",
    });
    expect(toMetaPreview({ id: "a", name: "A", poster: "" }).poster).toBe("");
  });
});