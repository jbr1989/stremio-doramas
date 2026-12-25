import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/fetchHtml", async (original) => ({
  ...(await original<object>()),
  fetchHtml: vi.fn(),
}));

import { fetchHtml } from "../../src/lib/fetchHtml";
import { yandiSource } from "../../src/sources/yandispoiler";
import { makeEnv } from "../helpers/fakeEnv";

const BASE = "https://yandispoiler.net";
const link = (slug: string) => `<a href="${BASE}/series/${slug}/">x</a>`;

/** `searches`: HTML por frase buscada; un Error simula el fallo de red. */
function stubSite(searches: Record<string, string | Error>) {
  const queries: string[] = [];
  vi.mocked(fetchHtml).mockImplementation(async (raw: string) => {
    const url = new URL(raw);
    const q = url.searchParams.get("s");
    if (q === null) {
      const slug = url.pathname.split("/")[2];
      return `<a href="${BASE}/episodios/${slug}-1x3/">3</a>`;
    }
    queries.push(q);
    const body = searches[q] ?? "";
    if (body instanceof Error) throw body;
    return body;
  });
  return queries;
}

const resolve = (): Promise<string | null> =>
  (yandiSource as any).resolveEpisodeSlug("our-sticky-love-latino-1x3", makeEnv());

afterEach(() => {
  vi.mocked(fetchHtml).mockReset();
  vi.restoreAllMocks();
});

describe("Yandispoiler: el rescate usa todas las variantes de búsqueda", () => {
  it("encuentra la serie con la variante corta", async () => {
    const queries = stubSite({ "our sticky": link("our-sticky-love") });
    expect(await resolve()).toBe("our-sticky-love-1x3");
    expect(queries).toEqual(["our sticky love latino", "our sticky"]);
  });

  it("tolera que falle una de las dos búsquedas", async () => {
    stubSite({
      "our sticky love latino": new Error("timeout"),
      "our sticky": link("our-sticky-love"),
    });
    expect(await resolve()).toBe("our-sticky-love-1x3");
  });

  it("en empate gana el resultado del título completo", async () => {
    stubSite({
      "our sticky love latino": link("our-sticky-love"),
      "our sticky": link("our-sticky") + link("our-sticky-love"),
    });
    expect(await resolve()).toBe("our-sticky-love-1x3");
  });

  it("una búsqueda colgada no bloquea a la otra", async () => {
    vi.useFakeTimers();
    try {
      stubSite({ "our sticky love latino": link("our-sticky-love") });
      const site = vi.mocked(fetchHtml).getMockImplementation()!;
      vi.mocked(fetchHtml).mockImplementation((url, env) =>
        url.endsWith("?s=our%20sticky") ? new Promise<string>(() => {}) : site(url, env)
      );
      const pending = resolve();
      await vi.advanceTimersByTimeAsync(7000);
      expect(await pending).toBe("our-sticky-love-1x3");
    } finally {
      vi.useRealTimers();
    }
  });

  it("si fallan las dos, se trata como error y no como serie ausente", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    stubSite({
      "our sticky love latino": new Error("timeout"),
      "our sticky": new Error("timeout"),
    });
    expect(await resolve()).toBeNull();
    const lines = log.mock.calls.flat().join("\n");
    expect(lines).toContain("resolve falló");
    expect(lines).not.toContain("sin candidato");
  });
});