// Resolución de VOE: payload de la página y master HLS (/voe).
import { CHROME_UA, cors, jsonError, errText, logErr } from "../common.ts";
import { hlsHostAllowed, rewriteM3u8, decodeVoePayload, voePayloadFrom, voeHopTarget, voeFileCode } from "../pure.ts";

// GET /voe?url=<embed voe.sx/e/<code>> → sigue el redirect, decodifica el payload
// de la página y sirve el master HLS reescrito por /hls. La URL del CDN va firmada
// con la IP de quien la pide, así que se resuelve aquí (no en el Worker).
export async function handleVoe(embedUrl: string, selfBase: string): Promise<Response> {
  const code = voeFileCode(embedUrl);
  if (!code) return jsonError("not a voe embed", 400);
  let pageUrl = embedUrl;
  let payload: string | null = null;
  let html = "";
  try {
    for (let hop = 0; hop < 3 && !payload; hop++) {
      const r = await fetch(pageUrl, {
        headers: { "User-Agent": CHROME_UA, Referer: "https://voe.sx/" },
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) return jsonError(`voe HTTP ${r.status}`, 502);
      html = await r.text();
      payload = voePayloadFrom(html);
      if (payload) break;
      const next = voeHopTarget(html);
      if (!next) break;
      pageUrl = new URL(next, pageUrl).href;
      if (!pageUrl.startsWith("https://")) return jsonError("voe: hop no https", 502);
    }
  } catch (e) {
    logErr("voe", `embed ${code}: ${errText(e)}`);
    return jsonError("voe fetch failed", 502);
  }
  if (!payload) return jsonError("voe: sin payload", 502);
  const dec = decodeVoePayload(payload);
  if (!dec || dec.file_code !== code || typeof dec.source !== "string")
    return jsonError("voe: payload no coincide", 502);
  let src: URL;
  try {
    src = new URL(dec.source);
  } catch {
    return jsonError("voe: source inválida", 502);
  }
  if (src.protocol !== "https:" || !hlsHostAllowed(src.hostname)) {
    logErr("voe", `host no permitido: ${src.hostname}`);
    return jsonError("host not allowed", 403);
  }
  const referer = new URL(pageUrl).origin + "/";
  const master = await fetch(dec.source, {
    headers: { "User-Agent": CHROME_UA, Referer: referer },
    signal: AbortSignal.timeout(12000),
  });
  if (!master.ok) return jsonError(`voe master HTTP ${master.status}`, 502);
  const text = await master.text();
  return cors(rewriteM3u8(text, dec.source, selfBase, referer), {
    headers: { "Content-Type": "application/vnd.apple.mpegurl" },
  });
}
