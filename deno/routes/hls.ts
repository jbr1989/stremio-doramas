// Proxy de playlists y segmentos HLS (/hls).
import { CHROME_UA, MOBILE_UA, STREAMHLS_REFERER, cors, jsonError, errText, trunc, ms, log, logErr } from "../common.ts";
import { hlsHostAllowed, rewriteM3u8 } from "../pure.ts";

// GET /hls?u=<abs>&r=<referer> → proxy a variant playlist (rewritten) or a segment (streamed).
export async function handleHls(rawUrl: string, referer: string, selfBase: string, gpFlag = false): Promise<Response> {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    logErr("hls", `url inválida: ${trunc(rawUrl, 120)}`);
    return jsonError("invalid url", 400);
  }
  // GoPlay (fuentes gplay): sus CDNs rotan y no están en la allowlist; el
  // Worker pasa ?gp=1 junto con un Referer de goplay.su (condición doble:
  // el flag abierto solo sería un proxy público para cualquiera).
  const gpAllowed = gpFlag && /(^|\.)goplay\.su/i.test(referer || "");
  if (!hlsHostAllowed(u.hostname) && !gpAllowed) {
    logErr("hls", `host no permitido: ${u.hostname}`);
    return jsonError("host not allowed", 403);
  }
  const t0 = performance.now();
  const tryHeaders = (ua: string): Record<string, string> => ({
    "User-Agent": ua,
    "Referer": referer || STREAMHLS_REFERER,
    "Origin": new URL(referer || STREAMHLS_REFERER).origin,
  });
  try {
    let r = await fetch(rawUrl, { headers: tryHeaders(MOBILE_UA), signal: AbortSignal.timeout(15000) });
    // Reintento con UA Chrome: la CDN de filelions (lulu) rechaza el móvil
    // aunque el Referer sea correcto (verificado; Chrome desktop sí pasa).
    if (!r.ok) {
      logErr("hls", `UA móvil → ${r.status}, reintento con Chrome: ${u.hostname}`);
      r = await fetch(rawUrl, { headers: tryHeaders(CHROME_UA), signal: AbortSignal.timeout(15000) });
    }
    if (!r.ok) {
      logErr("hls", `FAIL ${u.pathname} → ${r.status} (${ms(t0)})`);
      return new Response(`upstream ${r.status}`, { status: r.status, headers: { "Access-Control-Allow-Origin": "*" } });
    }
    const ct = r.headers.get("Content-Type") || "";
    const isPlaylist = rawUrl.includes(".m3u8") || ct.includes("mpegurl");
    if (isPlaylist) {
      const text = await r.text();
      log("hls", `playlist ${u.pathname} → ${r.status}, ${text.split("\n").length} líneas (${ms(t0)})`);
      return cors(rewriteM3u8(text, rawUrl, selfBase, referer || STREAMHLS_REFERER), {
        headers: { "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "no-cache" },
      });
    }
    log("hls", `segment ${u.pathname} → ${r.status} ${ct || "video/MP2T"} (${ms(t0)})`);
    return new Response(r.body, {
      headers: {
        "Content-Type": ct || "video/MP2T",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (e) {
    logErr("hls", `THROW ${u.pathname} → ${errText(e)} (${ms(t0)})`);
    return new Response(String(e), { status: 502, headers: { "Access-Control-Allow-Origin": "*" } });
  }
}
