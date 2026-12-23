import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ fetchHtml: vi.fn() }));
vi.mock("../../src/lib/fetchHtml", () => ({ fetchHtml: mocks.fetchHtml }));

import { yandiSource } from "../../src/sources/yandispoiler";
import { doramaSubSource } from "../../src/sources/doramasub";

// Regresión: un fallo de red en la búsqueda no puede parecer "sin resultados",
// porque findSeriesId escribiría la caché negativa de 7 días.
describe("búsqueda con fallo de red", () => {
  it("base (yandispoiler) propaga el error en search", async () => {
    mocks.fetchHtml.mockRejectedValueOnce(new Error("network down"));
    await expect(yandiSource.getCatalog({ search: "our sticky love" }, {} as any)).rejects.toThrow();
  });

  it("doramasub propaga el error en search", async () => {
    mocks.fetchHtml.mockRejectedValueOnce(new Error("network down"));
    await expect(doramaSubSource.getCatalog({ search: "our sticky love" }, {} as any)).rejects.toThrow();
  });

  it("doramasub sigue devolviendo lista vacía en catálogo normal si falla la red", async () => {
    mocks.fetchHtml.mockRejectedValueOnce(new Error("network down"));
    const r = await doramaSubSource.getCatalog({}, {} as any);
    expect(r).toEqual({ metas: [] });
  });
});
