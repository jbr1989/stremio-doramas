import { describe, expect, it } from "vitest";
import {
  doodMp4HostAllowed,
  famRe,
  hlsHostAllowed,
  rewriteM3u8,
  unpackPacker,
} from "../../deno/pure";

describe("famRe — ancla por etiqueta", () => {
  it("acepta la familia y rechaza substrings", () => {
    expect(famRe("dood").test("dood.stream")).toBe(true);
    expect(famRe("dood").test("edge2-dood.watch")).toBe(true);
    expect(famRe("dood").test("evildood.example")).toBe(false);
    expect(famRe("dood").test("dood.attacker.com")).toBe(false);
    expect(famRe("zudrama").test("hlsz.zudrama.top")).toBe(true);
    expect(famRe("zudrama").test("zudrama.attacker.top")).toBe(false);
  });
});

describe("hlsHostAllowed", () => {
  it("acepta los CDN conocidos", () => {
    expect(hlsHostAllowed("cdn.savefiles.com")).toBe(true);
    expect(hlsHostAllowed("premilkyway.com")).toBe(true);
    expect(hlsHostAllowed("cdn-tnmr.org")).toBe(true);
    expect(hlsHostAllowed("edge3-sprintcdn.example.com")).toBe(true);
    expect(hlsHostAllowed("www.sooplive.com")).toBe(true);
  });
  it("rechaza hosts ajenos y substrings", () => {
    expect(hlsHostAllowed("evil.com")).toBe(false);
    expect(hlsHostAllowed("x.cdn-tnmr.attacker.com")).toBe(false);
    expect(hlsHostAllowed("notsavefiles.com")).toBe(false);
  });
});

describe("doodMp4HostAllowed", () => {
  it("acepta Dood, zudrama y hlscdn; rechaza el resto", () => {
    expect(doodMp4HostAllowed("cloudatacdn.com")).toBe(true);
    expect(doodMp4HostAllowed("hlsz.zudrama.top")).toBe(true);
    expect(doodMp4HostAllowed("hlscdn.vip")).toBe(true);
    expect(doodMp4HostAllowed("zudrama.attacker.top")).toBe(false);
    expect(doodMp4HostAllowed("evildood.example")).toBe(false);
  });
});

describe("unpackPacker (p.a.c.k.e.r)", () => {
  it("desempaqueta un bloque mínimo", () => {
    expect(unpackPacker("}('0 1',10,2,'hello|world'.split('|')")).toBe("hello world");
  });
  it("null si no hay bloque packer", () => {
    expect(unpackPacker("var x = 1;")).toBeNull();
  });
});

describe("rewriteM3u8", () => {
  it("reescribe variantes relativas a /hls del proxy con el referer", () => {
    const out = rewriteM3u8(
      "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nv1.m3u8\n",
      "https://cdn.x/a/master.m3u8",
      "https://deno.example",
      "https://ref.example/"
    );
    expect(out).toContain(
      "https://deno.example/hls?u=" +
        encodeURIComponent("https://cdn.x/a/v1.m3u8") +
        "&r=" +
        encodeURIComponent("https://ref.example/")
    );
  });
});
