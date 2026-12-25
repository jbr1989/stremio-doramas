import { isMixdropHost, isStreamwishHost, hlsHostAllowed, doodMp4HostAllowed } from "../shared/hosts.ts";
export { isMixdropHost, isStreamwishHost, hlsHostAllowed, doodMp4HostAllowed };
// Funciones puras de la allowlist y del reescritor HLS. Sin efectos ni
// APIs de Deno: se separan de fetch.ts para poder testearlas con vitest.

/** Master HLS que declara la página de un embed: solo https y CDN permitido. */
export function isAllowedMaster(u: URL): boolean {
  return u.protocol === "https:" && hlsHostAllowed(u.hostname);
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


export function rewriteM3u8(text: string, sourceUrl: string, selfBase: string, referer: string): string {
  const proxied = (abs: string) =>
    `${selfBase}/hls?u=${encodeURIComponent(abs)}&r=${encodeURIComponent(referer)}`;
  // \r\n → \n antes de partir, para que no quede \r al final de los tags.
  return text.replace(/\r\n/g, "\n").split("\n").map((line) => {
    const t = line.trim();
    if (t === "") return line;
    if (t.startsWith("#")) {
      // Todas las URI="..." de la línea (no solo la primera), ancladas al
      // inicio de atributo para no tocar X-ASSET-URI u otros nombres.
      return line.replace(/(^|[,:])URI="([^"]+)"/g, (_, sep, raw) =>
        `${sep}URI="${proxied(new URL(raw, sourceUrl).toString())}"`);
    }
    return proxied(new URL(t, sourceUrl).toString());
  }).join("\n");
}

export function isPlaylistUrl(value: string): boolean {
  try {
    return /\.m3u8$/i.test(new URL(value).pathname);
  } catch {
    return /\.m3u8$/i.test(value.split(/[?#]/)[0]);
  }
}

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|bmp|gif)(\?|#|$)/i;

/** Comprueba que el cuerpo sea una playlist HLS reproducible: empieza por
 *  #EXTM3U y es un master (tiene variantes) o un media con al menos un
 *  segmento de vídeo. Rechaza HTML de error, playlists solo de imágenes
 *  (#EXT-X-IMAGE o segmentos .jpg/.png…) y cuerpos vacíos. */
export function isValidHlsPlaylist(text: string): boolean {
  const body = text.replace(/^\uFEFF/, "").trimStart();
  if (!body.startsWith("#EXTM3U")) return false;
  const lines = body.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "");
  const uris = lines.filter((l) => !l.startsWith("#"));
  if (uris.length === 0) return false;
  if (lines.some((l) => l.startsWith("#EXT-X-STREAM-INF"))) return true;
  if (lines.some((l) => l.startsWith("#EXT-X-IMAGE"))) return false;
  return uris.some((u) => !IMAGE_EXT_RE.test(u));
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

/** Página de VOE que el relay puede pedir. Los hosts de los saltos rotan, así que
 *  no hay allowlist: https, puerto estándar, dominio público (ni IP ni nombre
 *  interno) y la misma ruta /e/<code> del embed pedido. */
export function isAllowedVoePage(u: URL, code: string): boolean {
  return (
    u.protocol === "https:" &&
    u.port === "" &&
    /\.[a-z][a-z0-9-]*$/i.test(u.hostname) &&
    !/\.(localhost|local|internal|lan|home|arpa)$/i.test(u.hostname) &&
    u.pathname.replace(/\/$/, "").toLowerCase() === `/e/${code}`
  );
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
  if (isStreamwishHost(u.hostname)) return "streamwish";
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
  if (isMixdropHost(h)) return { host: "Mixdrop", ext: "mp4" };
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
