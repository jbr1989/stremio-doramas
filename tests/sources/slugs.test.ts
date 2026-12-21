import { describe, expect, it } from "vitest";
import { canonicalDoramaSubSlug } from "../../src/sources/doramasub";
import { canonicalDytSlug } from "../../src/sources/doramasyt";

describe("slugs canónicos", () => {
  it("canonicalDoramaSubSlug normaliza -capitulo-N y deja pasar -SxE", () => {
    expect(canonicalDoramaSubSlug("serie-1x2")).toBe("serie-1x2");
    expect(canonicalDoramaSubSlug("2026/10/el-escandalo-capitulo-08")).toBe(
      "el-escandalo-1x8"
    );
    expect(canonicalDoramaSubSlug("capitulo-03")).toBe("capitulo-03");
    expect(canonicalDoramaSubSlug("foo-capitulo-abc")).toBe("foo-capitulo-abc");
  });

  it("canonicalDytSlug normaliza -episodio-N y deja pasar -SxE", () => {
    expect(canonicalDytSlug("serie-1x2")).toBe("serie-1x2");
    expect(canonicalDytSlug("show-episodio-05")).toBe("show-1x5");
    expect(canonicalDytSlug("show-EPISODIO-10")).toBe("show-1x10");
    expect(canonicalDytSlug("show-sin-patron")).toBe("show-sin-patron");
  });
});