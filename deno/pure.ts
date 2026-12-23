// Funciones puras de la allowlist y del reescritor HLS. Sin efectos ni
// APIs de Deno: se separan de fetch.ts para poder testearlas con vitest.

// ─── savefiles / streamhls / streamwish HLS ─────────────────────────────────
// premilkyway.com is StreamWish's HLS CDN. Its playlist/segment tokens
// are IP-bound, so they must be fetched from this same Deno IP that resolved the embed.
// Host de familia: el token debe empezar una etiqueta (tras ".", "-" o al
// inicio) y el host acabar en ".<tld>" sin etiquetas extra. Antes eran
// substrings sin anclar: "evildood.example" o "dood.attacker.com" pasaban.
// Residual conocido: un dominio propio tipo "dood-algo.com" aún casa.
export function famRe(tokens: string): RegExp {
  return new RegExp(`(^|[.-])(?:${tokens})[a-z0-9-]*\\.[a-z]+$`, "i");
}

export function hlsHostAllowed(host: string): boolean {
  return /(^|\.)(savefiles\.com|streamhls\.to|premilkyway\.com|devcorp\.me)$/i.test(host) ||
    // CDN de la familia filelions (lulu): cdn-tnmr.org / .1x / .1y — TLDs raros que rotan.
    famRe("cdn-tnmr").test(host) ||
    // CDN de la familia byse (el edge rota: edge*-sprintcdn.<dominio>.com)
    // (el edge rota con prefijo: edge<N>-sprintcdn.<dominio>.com)
    /^[a-z0-9-]*(?:sprintcdn|owphbf24)\.[a-z0-9-]+\.[a-z]+$/i.test(host) ||
    // sooplive.com sirve los m3u8 de las películas de kisskh.club
    // (verificado in-vivo: no exige Referer, responde 200 sin él).
    /(^|\.)sooplive\.com$/i.test(host);
}

// Dean Edwards p.a.c.k.e.r unpacker
export function unpackPacker(source: string): string | null {
  const m = source.match(/}\s*\(\s*'(.*?)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,'(.*?)'\.split\('\|'\)/s);
  if (!m) return null;
  const base = parseInt(m[2], 10);
  const count = parseInt(m[3], 10);
  const words = m[4].split("|");
  const payload = m[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\");
  const encode = (n: number): string =>
    (n < base ? "" : encode(Math.floor(n / base))) +
    ((n = n % base) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
  const dict: Record<string, string> = {};
  for (let i = count - 1; i >= 0; i--) dict[encode(i)] = words[i] || dict[encode(i)] || encode(i);
  return payload.replace(/\b\w+\b/g, (w) => dict[w] || w);
}

// ─── MP4 relay (Dood + zudrama) ─────────────────────────────────────────────
// Los MP4 progresivos de la familia Dood (do7go/playmogo/dood.*) y de
// zudrama.top (playlist de kisskh.org) están gateados por Referer — NO son
// IP-bound, pero el player de Stremio no envía Referer. Este relay lo añade y
// pasa Range para el seeking (respuesta 206 upstream).
export function doodMp4HostAllowed(host: string): boolean {
  // CDN generoso: los MP4 de Dood viven en cloudatacdn.com y dominios
  // doodcdn/dscdn/dl-*; también acepta CNAMEs con "dood" en el host.
  // zudrama.* sirve los mp4 de kisskh.org (hlsz.zudrama.top) y exige
  // Referer https://kisskh.org/ (verificado: sin él → 403).
  // hlscdn.vip sirve los mp4 de kisskh.club y exige Referer: https://kisskh.club/.
  return famRe("cloudatacdn|doodcdn|dscdn|dood|zudrama|hlscdn").test(host);
}

export function rewriteM3u8(text: string, sourceUrl: string, selfBase: string, referer: string): string {
  const base = sourceUrl.substring(0, sourceUrl.lastIndexOf("/") + 1);
  const proxied = (abs: string) =>
    `${selfBase}/hls?u=${encodeURIComponent(abs)}&r=${encodeURIComponent(referer)}`;
  return text.split("\n").map((line) => {
    const t = line.trim();
    if (t === "") return line;
    if (t.startsWith("#")) {
      const uriM = line.match(/URI="([^"]+)"/);
      if (!uriM) return line;
      const absUri = uriM[1].startsWith("http") ? uriM[1] : base + uriM[1];
      return line.replace(uriM[1], proxied(absUri));
    }
    const abs = t.startsWith("http") ? t : base + t;
    return proxied(abs);
  }).join("\n");
}
