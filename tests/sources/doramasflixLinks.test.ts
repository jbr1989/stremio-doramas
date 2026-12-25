import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { doramasflixSource } from "../../src/sources/doramasflix";
import { makeEnv } from "../helpers/fakeEnv";

/** GraphQL de doramasflix: el episodio existe y devuelve `linksOnline`. */
function stubApi(linksOnline: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const isLinks = String(init?.body).includes("getEpisodeLinks");
      const data = isLinks
        ? { getEpisodeLinks: { links_online: linksOnline } }
        : { detailEpisode: { _id: "ep1", slug: "serie-1x1" } };
      return new Response(JSON.stringify({ data }));
    })
  );
}

const getStreams = () =>
  doramasflixSource.getStreams("dflix:serie-1x1", makeEnv({ FETCH_PROXY_URL: "" }));

describe("doramasflix: enlaces mal formados", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("un elemento inválido no descarta los demás", async () => {
    stubApi([
      { link: "https://voe.sx/e/1", server: "Voe" },
      null,
      { link: 123 },
      { link: "" },
      { link: "https://voe.sx/e/2" },
    ]);
    expect(await getStreams()).toEqual([
      { source: "dflix", url: "https://voe.sx/e/1", server: "Voe" },
      { source: "dflix", url: "https://voe.sx/e/2", server: undefined },
    ]);
  });

  it.each([[{ link: "https://voe.sx/e/1" }], ["texto"], [null]])(
    "links_online que no es lista (%j) da 0 enlaces",
    async (value) => {
      stubApi(value);
      expect(await getStreams()).toEqual([]);
    }
  );
});
