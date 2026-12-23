import { describe, expect, it } from "vitest";
import { parseCookieSpec } from "../../src/sources/goplay/client";

describe("parseCookieSpec", () => {
  it("vacío → cadena vacía", () => {
    expect(parseCookieSpec("")).toBe("");
    expect(parseCookieSpec("   ")).toBe("");
  });
  it("header crudo pasa tal cual (recortado)", () => {
    expect(parseCookieSpec("  d=abc; locl=es  ")).toBe("d=abc; locl=es");
  });
  it("JSON → header, ignorando valores vacíos o no string", () => {
    expect(parseCookieSpec('{"d":"abc","locl":"es","x":"","n":1}')).toBe("d=abc; locl=es");
  });
  it("JSON mal formado cae al texto crudo", () => {
    expect(parseCookieSpec("{no-json")).toBe("{no-json");
  });
});
