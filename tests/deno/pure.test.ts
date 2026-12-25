import { describe, expect, it } from "vitest";
import {
  decodeVoePayload,
  embedRouteFor,
  morenciusMasterFrom,
  savefilesCodeFrom,
  okruPickUrl,
  okruVideosFromHtml,
  mediaflowExtractorUrl,
  mediaflowHostFor,
  doodMp4HostAllowed,
  hlsHostAllowed,
  isMixdropHost,
  isStreamwishHost,
  rewriteM3u8,
  unpackPacker,
  voeFileCode,
  voeHopTarget,
  voePayloadFrom,
} from "../../deno/pure";
import { isVoeEmbed } from "../../shared/stream-hosts";

describe("allowlists de dominios exactos", () => {
  const cases: [string, (h: string) => boolean, string[]][] = [
    ["isStreamwishHost", isStreamwishHost, ["streamwish.to", "embedwish.com", "swishsrv.com", "luluvdo.com"]],
    ["isMixdropHost", isMixdropHost, ["mixdrop.top", "mixdrop.co", "m1xdrop.bz"]],
    ["hlsHostAllowed", hlsHostAllowed, ["premilkyway.com", "cdn-tnmr.org", "okcdn.ru", "latencywriter-uplink.com"]],
    ["doodMp4HostAllowed", doodMp4HostAllowed, ["cloudatacdn.com", "okcdn.ru", "zudrama.top", "hlscdn.vip"]],
  ];
  it.each(cases)("%s acepta el dominio y sus subdominios, no los registrables por terceros", (_, allowed, domains) => {
    for (const d of domains) {
      const name = d.split(".")[0];
      for (const ok of [d, "x." + d, d.toUpperCase()]) expect(allowed(ok), ok).toBe(true);
      for (const bad of [name + "-loquesea.com", "loquesea-" + d, "evil" + d, name + ".xyz", d + ".evil.com"])
        expect(allowed(bad), bad).toBe(false);
    }
  });
  it("rechaza los espejos abandonados y los comodines retirados", () => {
    for (const h of ["lulu.st", "streamaly.com", "wishfast.top", "sfastwish.com", "streamwish.top", "flaswish.com"])
      expect(isStreamwishHost(h), h).toBe(false);
    expect(hlsHostAllowed("x.owphbf24.evil.com")).toBe(false);
    for (const h of ["dood.stream", "doodcdn.com", "dscdn.com"]) expect(doodMp4HostAllowed(h), h).toBe(false);
  });
});

describe("hlsHostAllowed", () => {
  it("acepta los CDN conocidos", () => {
    expect(hlsHostAllowed("cdn.savefiles.com")).toBe(true);
    expect(hlsHostAllowed("premilkyway.com")).toBe(true);
    expect(hlsHostAllowed("cdn-tnmr.org")).toBe(true);
    expect(hlsHostAllowed("edge3-sprintcdn.example.com")).toBe(false); // familia byse eliminada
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
  it("admite espacios antes del diccionario y deja el código si la palabra está vacía", () => {
    expect(unpackPacker("}('0 1', 10, 2, 'hello|'.split('|')")).toBe("hello 1");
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

// ─── VOE ─────────────────────────────────────────────────────────────────────
// Encoder inverso de decodeVoePayload: JSON → b64 → invertir → +3 → b64 → ROT13.
function b64EncUtf8(s: string): string {
  let bin = "";
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
  return btoa(bin);
}
function voeEncode(obj: unknown): string {
  const x1 = b64EncUtf8(JSON.stringify(obj));
  const x2 = x1.split("").reverse().join("");
  const x3 = x2.split("").map((c) => String.fromCharCode(c.charCodeAt(0) + 3)).join("");
  const x4 = b64EncUtf8(x3);
  return x4.replace(/[a-zA-Z]/g, (c) => {
    const base = c <= "Z" ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
}

describe("VOE", () => {
  const obj = { file_code: "sbkdfn6ud5b3", source: "https://cdn.example/master.m3u8?x=1", title: "Episodio ñ" };

  it("decodeVoePayload invierte el encoder (roundtrip, UTF-8 incluido)", () => {
    expect(decodeVoePayload(voeEncode(obj))).toEqual(obj);
  });
  it("decodeVoePayload devuelve null con basura", () => {
    expect(decodeVoePayload("!!!no-es-payload!!!")).toBeNull();
    expect(decodeVoePayload("")).toBeNull();
  });
  it("voePayloadFrom saca el payload del <script type=application/json>", () => {
    const html = '<html><script type="application/json">["ABC123"]</script></html>';
    expect(voePayloadFrom(html)).toBe("ABC123");
    expect(voePayloadFrom("<html>sin payload</html>")).toBeNull();
  });
  it("voeHopTarget saca el destino del redirect por JavaScript", () => {
    const html = "<script>window.location.href = 'https://brittanytotalunder.com/e/sbkdfn6ud5b3';</script>";
    expect(voeHopTarget(html)).toBe("https://brittanytotalunder.com/e/sbkdfn6ud5b3");
    expect(voeHopTarget("<html></html>")).toBeNull();
  });
  it("voeFileCode normaliza el código del embed", () => {
    expect(voeFileCode("https://voe.sx/e/SBKDFN6UD5B3")).toBe("sbkdfn6ud5b3");
    expect(voeFileCode("https://voe.sx/inicio")).toBeNull();
  });
  it("isVoeEmbed reconoce voe.sx/e/<code> y no byse", () => {
    expect(isVoeEmbed("https://voe.sx/e/sbkdfn6ud5b3")).toBe(true);
    expect(isVoeEmbed("https://bysevepoin.com/e/sbkdfn6ud5b3")).toBe(false);
  });
  it("el CDN de VOE está en la allowlist de /hls y rechaza suplantaciones", () => {
    expect(hlsHostAllowed("usercontent-media-cdn-abc.latencywriter-uplink.com")).toBe(true);
    expect(hlsHostAllowed("latencywriter-uplink.evil.com")).toBe(false);
  });
});

describe("embedRouteFor", () => {
  it("voe.sx/e/<code> va a voe (también con www)", () => {
    expect(embedRouteFor("https://voe.sx/e/sbkdfn6ud5b3")).toBe("voe");
    expect(embedRouteFor("https://www.voe.sx/e/sbkdfn6ud5b3")).toBe("voe");
  });
  it("voe.sx con forma no válida no cae en byse", () => {
    expect(embedRouteFor("https://voe.sx/e/bad-dash")).toBeNull();
  });
  it("otro host /e/<code> no tiene backend", () => {
    expect(embedRouteFor("https://bysevepoin.com/e/sbkdfn6ud5b3")).toBeNull();
    expect(embedRouteFor("https://bysefujedu.com/e/lwbbrcs4ojbj")).toBeNull();
  });
  it("rechaza http, rutas sin /e/ y basura", () => {
    expect(embedRouteFor("http://bysevepoin.com/e/sbkdfn6ud5b3")).toBeNull();
    expect(embedRouteFor("https://example.com/inicio")).toBeNull();
    expect(embedRouteFor("no es url")).toBeNull();
  });
});

describe("mixdrop vía mediaflow", () => {
  it("embedRouteFor manda mixdrop a mixdrop", () => {
    expect(embedRouteFor("https://mixdrop.top/e/abc123")).toBe("mixdrop");
    expect(embedRouteFor("https://m1xdrop.bz/e/abc123")).toBe("mixdrop");
  });
  it("no manda a mediaflow dominios registrables por terceros", () => {
    for (const h of ["mixdrop.evil.com", "mixdrop.xyz", "evil-m1xdrop.com", "m1xdrop.evil.com"]) {
      expect(mediaflowHostFor(`https://${h}/e/abc123`), h).toBeNull();
      expect(embedRouteFor(`https://${h}/e/abc123`), h).toBeNull();
    }
  });
  it("mediaflowExtractorUrl construye el extractor con contraseña y redirect", () => {
    const u = mediaflowExtractorUrl("https://mf.example/", "p w", "Mixdrop", "https://mixdrop.top/e/abc123", "mp4");
    expect(u).toBe("https://mf.example/extractor/video.mp4?host=Mixdrop&d=https%3A%2F%2Fmixdrop.top%2Fe%2Fabc123&api_password=p%20w&redirect_stream=true");
    expect(mediaflowHostFor("https://example.com/e/abc")).toBeNull();
  });
});

describe("streamwish vía embedRouteFor", () => {
  it("familia StreamWish y luluvdo van a streamwish", () => {
    expect(embedRouteFor("https://streamwish.to/e/abc123")).toBe("streamwish");
    expect(embedRouteFor("https://luluvdo.com/e/abc123")).toBe("streamwish");
  });
  it("no confunde substrings", () => {
    expect(embedRouteFor("https://evilstreamwish.example/e/abc123")).toBeNull();
    expect(embedRouteFor("https://streamwish-loquesea.com/e/abc123")).toBeNull();
    expect(embedRouteFor("https://do7go.com/e/abc123")).toBeNull();
  });
});

describe("savefiles vía embedRouteFor", () => {
  it("savefiles y streamhls van a savefiles", () => {
    expect(embedRouteFor("https://savefiles.com/e/abc123xyz")).toBe("savefiles");
    expect(embedRouteFor("https://streamhls.to/e/abc123xyz")).toBe("savefiles");
  });
  it("extrae el código con los prefijos conocidos", () => {
    expect(savefilesCodeFrom("https://streamhls.to/e/abc123xyz")).toBe("abc123xyz");
    expect(savefilesCodeFrom("https://savefiles.com/embed-abc123xyz.html")).toBe("abc123xyz");
    expect(savefilesCodeFrom("https://savefiles.com/abc123?x=1")).toBe("abc123");
    expect(savefilesCodeFrom("https://savefiles.com/ab")).toBeNull();
  });
});

describe("formas de embed en embedRouteFor", () => {
  it("acepta /embed/ y /videoembed/ con código", () => {
    expect(embedRouteFor("https://dhtpre.com/embed/4yd0vp9f3tjb")).toBeNull();
    expect(embedRouteFor("https://ok.ru/videoembed/9375515216431")).toBe("okru");
  });
  it("rechaza páginas de episodio", () => {
    expect(embedRouteFor("https://yandispoiler.net/episodios/light-shop-1x8/")).toBeNull();
  });
});

describe("ok.ru", () => {
  it("embedRouteFor: /videoembed/<id> de ok.ru va a okru; otras rutas de ok.ru no", () => {
    expect(embedRouteFor("https://ok.ru/videoembed/9375514888751")).toBe("okru");
    expect(embedRouteFor("https://ok.ru/video/9375514888751")).toBeNull();
  });
  it("saca los vídeos del data-options (JSON con entidades HTML)", () => {
    const opts = '{&quot;flashvars&quot;:{&quot;metadata&quot;:{&quot;videos&quot;:[{&quot;name&quot;:&quot;sd&quot;,&quot;url&quot;:&quot;//vd1.okcdn.ru/?a=1&quot;},{&quot;name&quot;:&quot;full&quot;,&quot;url&quot;:&quot;//vd2.okcdn.ru/?b=2&amp;c=3&quot;}]}}}';
    const html = '<div data-options="' + opts + '"></div>';
    const videos = okruVideosFromHtml(html);
    expect(videos).toEqual([
      { name: "sd", url: "https://vd1.okcdn.ru/?a=1" },
      { name: "full", url: "https://vd2.okcdn.ru/?b=2&c=3" },
    ]);
    expect(okruPickUrl(videos)).toBe("https://vd2.okcdn.ru/?b=2&c=3");
  });
  it("sin data-options no hay vídeos", () => {
    expect(okruVideosFromHtml("<html></html>")).toEqual([]);
    expect(okruPickUrl([])).toBeNull();
  });
  it("hlsHostAllowed acepta el CDN de ok.ru y rechaza suplantaciones", () => {
    expect(hlsHostAllowed("vd400.okcdn.ru")).toBe(true);
    expect(hlsHostAllowed("okcdn.ru.evil.com")).toBe(false);
  });
});

describe("ok.ru MP4", () => {
  it("doodMp4HostAllowed acepta el CDN de ok.ru", () => {
    expect(doodMp4HostAllowed("vd400.okcdn.ru")).toBe(true);
    expect(doodMp4HostAllowed("okcdn.ru.evil.com")).toBe(false);
  });
});

describe("morencius", () => {
  it("embedRouteFor manda /embed/<code> de morencius.com a morencius", () => {
    expect(embedRouteFor("https://morencius.com/embed/c0f8aipxst1m")).toBe("morencius");
    expect(embedRouteFor("https://morencius.com/e/c0f8aipxst1m")).toBeNull();
    expect(embedRouteFor("https://evilmorencius.com/embed/c0f8aipxst1m")).toBeNull();
  });
  it("morenciusMasterFrom prefiere hls2 y resuelve hls4 relativa", () => {
    const js = 'var links={"hls3":"https://h3.example/master.txt","hls2":"https://cdn.acek-cdn.com/hls2/x/master.m3u8?t=1"};';
    expect(morenciusMasterFrom(js, "https://morencius.com")).toBe("https://cdn.acek-cdn.com/hls2/x/master.m3u8?t=1");
    expect(morenciusMasterFrom('var links={"hls4":"/stream/ABC"};', "https://morencius.com")).toBe("https://morencius.com/stream/ABC");
    expect(morenciusMasterFrom("var x=1;", "https://morencius.com")).toBeNull();
  });
  it("hlsHostAllowed acepta el CDN de morencius", () => {
    expect(hlsHostAllowed("1hyahuwewhyvwmq.acek-cdn.com")).toBe(true);
    expect(hlsHostAllowed("acek-cdn.com.evil.net")).toBe(false);
  });
});
