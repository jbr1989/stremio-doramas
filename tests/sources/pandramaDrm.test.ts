import { afterEach, describe, expect, it, vi } from "vitest";
import { pandramaSource } from "../../src/sources/pandrama";
import { resolveEmbed } from "../../src/lib/extractors";
import { resolveStreamLinks } from "../../src/services/streams";
import { makeEnv } from "../helpers/fakeEnv";

const VIKI = "https://vikidash.akamaized.net/1v/dash/x.mpd";
const PAGE = "https://pandrama.vip/ver/900";

/** Stub del sitio: /ver/ con los servers dados y sealed_src con `sealed`. */
function stubSite(servers: unknown[], sealed: unknown = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: any) => {
      const path = new URL(String(input?.url ?? input)).pathname;
      if (path.startsWith("/api/")) return new Response(JSON.stringify(sealed));
      const data = { loaders: { episodePage: { alternative_videos: servers } } };
      return new Response(
        `<script>window.bootstrapData = ${JSON.stringify(data)};</script>${" ".repeat(400)}`
      );
    })
  );
}

const server = (extra = {}) => ({
  id: 900,
  src: "",
  sealed_src: "/api/v1/videos/900/source?signature=x",
  server_info: { display_name: "Chita" },
  ...extra,
});
const getLinks = () => pandramaSource.getStreams("pandrama:1:ep:77", makeEnv());

describe("Pandrama: servidores con DRM", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("con clearkey da la página del servidor, sin el .mpd ni la clave", async () => {
    stubSite([server()], {
      id: 900,
      src: "https://cdn.example/x.mpd",
      type: "shaka",
      clearkey: "CLAVE-DE-PRUEBA",
    });
    const links = await getLinks();
    expect(links).toEqual([{ source: "pandrama", url: PAGE, server: "Chita" }]);
  });

  it("sin clearkey reconoce el DASH de Viki por el host", async () => {
    stubSite([server({ src: VIKI })]);
    expect((await getLinks()).map((l) => l.url)).toEqual([PAGE]);
  });

  it("se ofrece siempre, también junto a otros servidores", async () => {
    stubSite([server({ src: VIKI }), { id: 901, src: "https://host.example/e/abc" }]);
    expect((await getLinks()).map((l) => l.url)).toEqual([PAGE, "https://host.example/e/abc"]);
  });

  it("un .mpd sin DRM sigue siendo un stream directo", async () => {
    stubSite([server()], { id: 900, src: "https://cdn.example/x.mpd", type: "shaka" });
    expect((await getLinks()).map((l) => l.url)).toEqual(["https://cdn.example/x.mpd"]);
  });

  it.each(["", "https://deno.example"])(
    "la página no se extrae ni pasa por el relay (denoBase: '%s')",
    async (denoBase) => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      expect(await resolveEmbed({ embed: PAGE, denoBase })).toEqual([{ kind: "external" }]);
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  it("llega a Stremio como externalUrl con el nombre del servidor", async () => {
    const streams = await resolveStreamLinks(
      [{ links: [{ source: "pandrama", url: PAGE, server: "Chita" }] }],
      { env: makeEnv(), epSlug: "serie-1x1", budgetMs: 2000 }
    );
    expect(streams).toEqual([
      { externalUrl: PAGE, name: "Pandrama 🌐", title: "🌐 Chita — Pandrama" },
    ]);
  });
});
