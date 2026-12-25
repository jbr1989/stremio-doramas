import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveEmbed } from "../../src/lib/extractors";

// La URL del CDN de Streamtape solo sirve en la red que la pidió: el Worker no
// debe resolverla ni sondearla en Deno (DECISIONES.md).
describe("Streamtape", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(["", "https://deno.example"])(
    "solo da externalUrl y no toca la red (denoBase: '%s')",
    async (denoBase) => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      for (const embed of [
        "https://streamtape.com/e/abc123",
        "https://www.streamtape.com/e/abc123/01-Serie.mp4",
      ]) {
        expect(await resolveEmbed({ embed, denoBase })).toEqual([{ kind: "external" }]);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );
});
