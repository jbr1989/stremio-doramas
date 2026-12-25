import { afterEach, describe, expect, it, vi } from "vitest";
import { tudoramaSource } from "../../src/sources/dooplay/tudorama";

const EMBED = "https://voe.sx/e/abc";

/** El AJAX devuelve `serverUrl`; cualquier otra petición, una página con iframe. */
function stubSite(serverUrl: string) {
  const visited: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith("/admin-ajax.php")) {
        return new Response(JSON.stringify([{ url: serverUrl, name: "S" }]));
      }
      visited.push(url);
      return new Response(`<iframe src="${EMBED}"></iframe>`);
    })
  );
  return visited;
}

const extract = () =>
  (tudoramaSource as any).extractEmbeds(
    `<div data-id="1" data-nonce="abc123"></div>`,
    "serie-1x1"
  );

afterEach(() => vi.unstubAllGlobals());

describe("Tudorama: wrappers de cdn.tudorama.com", () => {
  it.each([
    "https://cdn.tudorama.com/stream/abc",
    "http://cdn.tudorama.com/stream/abc",
  ])("resuelve el iframe de %s", async (url) => {
    const visited = stubSite(url);
    expect(await extract()).toEqual([{ url: EMBED, server: "S" }]);
    expect(visited).toEqual([url]);
  });

  it.each([
    "https://malo.test/?x=cdn.tudorama.com/stream/abc",
    "https://malo.test/cdn.tudorama.com/stream/abc",
    "https://cdn.tudorama.com.malo.test/stream/abc",
    "https://cdn.tudorama.com@malo.test/stream/abc",
    "https://malo.test/#cdn.tudorama.com/stream/abc",
  ])("no pide %s", async (url) => {
    const visited = stubSite(url);
    expect(await extract()).toEqual([{ url, server: "S" }]);
    expect(visited).toEqual([]);
  });
});
