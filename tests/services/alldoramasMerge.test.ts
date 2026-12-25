import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const mk = (name: string) => ({
    name,
    label: name,
    page: 24,
    source: { getCatalog: vi.fn() },
  });
  return { a: mk("aaa"), b: mk("bbb") };
});

vi.mock("../../src/registry", () => ({
  DIRECTORY_SOURCES: [mocks.a, mocks.b],
}));

import { getAllAlldoramasCatalog } from "../../src/services/alldoramas";

const meta = (id: string, name: string, poster = `https://img.test/${id}.jpg`) => ({
  id,
  type: "series",
  name,
  poster,
  posterShape: "poster",
});

function setCatalogs(a: unknown[], b: unknown[]) {
  mocks.a.source.getCatalog.mockResolvedValue({ metas: a });
  mocks.b.source.getCatalog.mockResolvedValue({ metas: b });
}

describe("fusión del catálogo consolidado", () => {
  beforeEach(() => setCatalogs([], []));

  it.each([
    ["directorio", {}],
    ["búsqueda", { search: "도깨비" }],
  ])("un título sin letras latinas no se descarta (%s)", async (_n, extra) => {
    setCatalogs([meta("aaa:1", "도깨비")], [meta("bbb:1", "도깨비")]);
    const { metas } = await getAllAlldoramasCatalog(extra as Record<string, string>);
    expect(metas.map((m) => m.id)).toEqual(["aaa:1"]);
  });

  it("dos títulos que solo comparten el número son series distintas", async () => {
    setCatalogs([meta("aaa:1", "사랑 2", "")], [meta("bbb:1", "기생충 2")]);
    const { metas } = await getAllAlldoramasCatalog({});
    expect(metas.map((m) => [m.id, m.poster])).toEqual([
      ["aaa:1", ""],
      ["bbb:1", "https://img.test/bbb:1.jpg"],
    ]);
  });

  it("los títulos latinos se siguen uniendo sin acentos ni puntuación", async () => {
    setCatalogs([meta("aaa:1", "Señor Goblin")], [meta("bbb:1", "Ver senor-goblin!")]);
    const { metas } = await getAllAlldoramasCatalog({});
    expect(metas.map((m) => m.id)).toEqual(["aaa:1"]);
  });

  it("completa el póster del ganador sin tocar el objeto de la fuente", async () => {
    const original = meta("aaa:1", "Goblin", "");
    setCatalogs([original], [meta("bbb:1", "Goblin")]);
    const { metas } = await getAllAlldoramasCatalog({});
    expect(metas).toEqual([{ ...original, poster: "https://img.test/bbb:1.jpg" }]);
    expect(original.poster).toBe("");
  });
});