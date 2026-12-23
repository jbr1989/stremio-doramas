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
    // CDN de ok.ru (vd400.okcdn.ru): los m3u8 van firmados con la IP de quien los pide.
    famRe("okcdn").test(host) ||
    // CDN owphbf24 (origen de la familia byse; se conserva por si lo usa otra fuente)
    /^[a-z0-9-]*owphbf24\.[a-z0-9-]+\.[a-z]+$/i.test(host) ||
    // CDN de Morencius (acek-cdn.com): master y segmentos con token propio.
    /(^|\.)acek-cdn\.com$/i.test(host) ||
    // sooplive.com sirve los m3u8 de las películas de kisskh.club
    // (verificado in-vivo: no exige Referer, responde 200 sin él).
    /(^|\.)sooplive\.com$/i.test(host) ||
    // CDN de VOE: el master va firmado con la IP de quien lo pide (&i=IP).
    famRe("latencywriter-uplink").test(host);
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
  // CDN de ok.ru: MP4 firmado con la IP de quien lo pide (se relaya desde Deno).
  if (famRe("okcdn").test(host)) return true;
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

// ─── VOE: payload cifrado en la página del embed ─────────────────────────────
// Espejo de decodeVoePayload (palinko91/nuvio-magyar-http, src/utils/crypto_decoders.js):
// ROT13 → quitar símbolos → base64 → restar 3 a cada carácter → invertir → base64 → JSON.
function b64DecodeUtf8(s: string): string {
  const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function decodeVoePayload(encoded: string): any | null {
  try {
    const rot13 = encoded.replace(/[a-zA-Z]/g, (c) => {
      const base = c <= "Z" ? 65 : 97;
      return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
    });
    const cleaned = rot13.replace(/(@\$|\^\^|~@|%\?|\*~|!!|#&)/g, "");
    const step3 = b64DecodeUtf8(cleaned);
    let step4 = "";
    for (let i = 0; i < step3.length; i++) step4 += String.fromCharCode(step3.charCodeAt(i) - 3);
    const reversed = step4.split("").reverse().join("");
    return JSON.parse(b64DecodeUtf8(reversed));
  } catch {
    return null;
  }
}

/** Payload de la página final: <script type="application/json">["…"]</script>. */
export function voePayloadFrom(html: string): string | null {
  const m = html.match(/<script[^>]*type=["']application\/json["'][^>]*>\s*\["([^"]+)"\]\s*<\/script>/i);
  return m ? m[1] : null;
}

/** Salto de redirect por JavaScript (voe.sx → host del reproductor). */
export function voeHopTarget(html: string): string | null {
  const m = html.match(/window\.location\.href\s*=\s*['"]([^'"]+)['"]/);
  return m ? m[1] : null;
}

/** Código del embed: https://voe.sx/e/<code> → <code>. */
export function voeFileCode(embedUrl: string): string | null {
  const m = embedUrl.match(/\/e\/([a-z0-9]{6,20})/i);
  return m ? m[1].toLowerCase() : null;
}

// Decide qué backend resuelve un embed. Los hosts de la familia byse no tienen
// backend (ver ERRORES.md): se devuelve null y /embed responde 404.
export function embedRouteFor(embedUrl: string): "voe" | "mixdrop" | "streamwish" | "savefiles" | "okru" | "morencius" | null {
  let u: URL;
  try {
    u = new URL(embedUrl);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  if (mediaflowHostFor(embedUrl)) return "mixdrop";
  if (famRe("streamwish|embedwish|wishfast|sfastwish|swishsrv|streamaly|streamis|flaswish|lulustream|luluvdo|luluvido").test(u.hostname) || /(^|\.)lulu\.st$/i.test(u.hostname)) return "streamwish";
  if (/(^|\.)(savefiles\.com|streamhls\.to)$/i.test(u.hostname)) return "savefiles";
  if (/(^|\.)ok\.ru$/i.test(u.hostname)) {
    return /^\/videoembed\/\d+\/?$/.test(u.pathname) ? "okru" : null;
  }
  if (/^(www\.)?voe\.sx$/i.test(u.hostname)) {
    return /^\/e\/[a-z0-9]{6,20}\/?$/i.test(u.pathname) ? "voe" : null;
  }
  if (/(^|\.)morencius\.com$/i.test(u.hostname) && /^\/embed\/[a-z0-9]{6,20}\/?$/i.test(u.pathname)) return "morencius";
  return null;
}

/** URL de /proxy/stream de mediaflow con headers de upstream (h_<name>=<value>).
 *  Espejo de mediaflowStreamUrl (src/lib/mediaflow.ts). */
export function mediaflowProxyUrl(
  base: string,
  password: string,
  url: string,
  headers: Record<string, string>
): string {
  let out = base.replace(/\/+$/, "") + "/proxy/stream?d=" + encodeURIComponent(url);
  if (password) out += "&api_password=" + encodeURIComponent(password);
  for (const [k, v] of Object.entries(headers)) {
    out += "&h_" + encodeURIComponent(k.toLowerCase()) + "=" + encodeURIComponent(v);
  }
  return out;
}

/** Host que resuelve el extractor de mediaflow (espejo de mediaflowHostForEmbed). */
export function mediaflowHostFor(embed: string): { host: string; ext: "m3u8" | "mp4" } | null {
  let h = "";
  try {
    h = new URL(embed).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (/(^|\.)mixdrop\./.test(h) || h.includes("m1xdrop")) return { host: "Mixdrop", ext: "mp4" };
  return null;
}

/** URL del extractor de mediaflow con redirect al stream proxeado. */
export function mediaflowExtractorUrl(
  base: string,
  password: string,
  host: string,
  embed: string,
  ext: "m3u8" | "mp4"
): string {
  let out = base.replace(/\/+$/, "") + "/extractor/video." + ext + "?host=" + encodeURIComponent(host) + "&d=" + encodeURIComponent(embed);
  if (password) out += "&api_password=" + encodeURIComponent(password);
  return out + "&redirect_stream=true";
}

/** Código de archivo de savefiles/streamhls (espejo de la extracción del Worker).
 *  Quita el prefijo /e/, "embed-" y ".html" que usan algunas páginas. */
export function savefilesCodeFrom(embedUrl: string): string | null {
  const code = embedUrl
    .split(/savefiles\.com\/|streamhls\.to\//)
    .pop()
    ?.replace(/^e\//, "")
    .replace(/^embed-/, "")
    .replace(/\.html$/, "")
    .split(/[/?]/)[0]
    ?.trim();
  return code && code.length > 3 ? code : null;
}

/** Decodifica el data-options de la página de ok.ru y saca la lista de vídeos
 *  ({ name, url }). Busca la clave "videos" en cualquier nivel del JSON. */
export function okruVideosFromHtml(html: string): { name: string; url: string }[] {
  const m = html.match(/data-options="([^"]+)"/);
  if (!m) return [];
  const decoded = m[1].replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/&#39;/g, "'");
  let data: unknown;
  try {
    data = JSON.parse(decoded);
  } catch {
    return [];
  }
  const found = findOkruVideos(data, 0);
  return found
    .filter((v) => v && typeof v.url === "string")
    .map((v) => ({
      name: String(v.name || ""),
      url: v.url.startsWith("//") ? "https:" + v.url : v.url,
    }));
}

function findOkruVideos(node: any, depth: number): any[] {
  if (depth > 12 || node == null) return [];
  if (typeof node === "string" && (node.startsWith("{") || node.startsWith("["))) {
    try {
      return findOkruVideos(JSON.parse(node), depth + 1);
    } catch {
      return [];
    }
  }
  if (Array.isArray(node)) {
    for (const x of node) {
      const r = findOkruVideos(x, depth + 1);
      if (r.length) return r;
    }
    return [];
  }
  if (typeof node === "object") {
    if (Array.isArray(node.videos)) return node.videos;
    for (const k of Object.keys(node)) {
      const r = findOkruVideos(node[k], depth + 1);
      if (r.length) return r;
    }
  }
  return [];
}

/** Elige la calidad: full > hd > sd > mobile; si no hay ninguna conocida, la primera. */
export function okruPickUrl(videos: { name: string; url: string }[]): string | null {
  if (!videos.length) return null;
  for (const want of ["full", "hd", "sd", "mobile"]) {
    const v = videos.find((x) => x.name === want);
    if (v) return v.url;
  }
  return videos[0].url;
}

// Morencius: el reproductor va en un script empaquetado (Dean Edwards) cuyo
// objeto `links` trae los masters HLS. Se prueban hls2, hls3 y hls4 en ese orden;
// hls4 viene como ruta relativa, así que se resuelve contra el origen del embed.
export function morenciusMasterFrom(js: string, embedOrigin: string): string | null {
  for (const key of ["hls2", "hls3", "hls4"]) {
    const m = js.match(new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`));
    if (!m) continue;
    try { return new URL(m[1], embedOrigin).href; } catch { /* siguiente */ }
  }
  return null;
}
