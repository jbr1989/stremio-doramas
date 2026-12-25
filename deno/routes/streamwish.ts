// Resolución y relay de StreamWish (/streamwish).
import { cors, jsonError, errText, trunc, ms, log, logErr } from "../common.ts";
import { browserHeaders } from "../shared/headers.ts";
import { isAllowedMaster, isStreamwishHost, unpackPacker, rewriteM3u8 } from "../pure.ts";
import { fetchAllowed, HostNotAllowedError } from "../safeFetch.ts";

const STREAMWISH_REFERER = "https://streamwish.top/";


// Resolve a StreamWish /e/ embed to its HLS master (token bound to this Deno IP).
async function resolveStreamwish(embedUrl: string): Promise<string | null> {
  const embed = embedUrl.replace(/\/(?:f|d|v)\/([a-z0-9-]+)/i, "/e/$1");
  const origin = (() => { try { return new URL(embed).origin; } catch { return "https://streamwish.top"; } })();
  const t0 = performance.now();
  try {
    const { res: r } = await fetchAllowed(embed, {
      headers: browserHeaders("desktop", `${origin}/`),
      signal: AbortSignal.timeout(11000),
    }, (u) => u.protocol === "https:" && isStreamwishHost(u.hostname));
    if (!r.ok) {
      logErr("streamwish", `resolve FAIL GET ${embed} → ${r.status} (${ms(t0)})`);
      return null;
    }
    const html = await r.text();
    const unpacked = unpackPacker(html) || html;
    const packed = unpacked !== html;
    const mHls = unpacked.match(/"hls\d*"\s*:\s*"(https?:\/\/[^"]+\.m3u8[^"]*)"/);
    const mFile = mHls ? null : unpacked.match(/file\s*:\s*"(https?:\/\/[^"]+\.m3u8[^"]*)"/);
    const mAny = (mHls || mFile) ? null : unpacked.match(/https?:\/\/[^"'\\ ]+\.m3u8[^"'\\ ]*/);
    const m = mHls || mFile || mAny;
    if (!m) {
      logErr("streamwish", `resolve FAIL: sin m3u8 en el html (packed=${packed}) ${trunc(html, 300)}`);
      return null;
    }
    const master = m[1] || m[0];
    const which = mHls ? '"hls2"' : mFile ? "file:" : "genérico";
    log("streamwish", `resolve ${embed} → master ${trunc(master, 150)} (match ${which}, packed=${packed}, ${ms(t0)})`);
    return master;
  } catch (e) {
    if (e instanceof HostNotAllowedError) throw e;
    logErr("streamwish", `resolve THROW GET ${embed} → ${errText(e)} (${ms(t0)})`);
    return null;
  }
}

// GET /streamwish?url=<embed> → resolve + serve the rewritten master playlist,
// every variant/segment re-fetched through /hls on this same Deno IP.
export async function handleStreamwish(embedUrl: string, selfBase: string): Promise<Response> {
  let ok = false;
  let host = "(inválida)";
  // Espejos admitidos: STREAMWISH_DOMAINS en shared/hosts.ts.
  try { host = new URL(embedUrl).hostname; ok = isStreamwishHost(host); } catch { /* invalid */ }
  if (!ok) {
    logErr("streamwish", `host no permitted / url inválida: ${trunc(embedUrl, 160)}`);
    return jsonError("host not allowed", 403);
  }
  // Referer Ha de pasar a los /hls descendentes. La familia filelions (lulu)
  // exige Referer = la propia URL del embed (https://luluvdo.com/e/<code>)
  // con UA Chrome para sus variantes/segmentos (verificado: origin/ o
  // streamwish.top → 403); los espejos de StreamWish siguen con streamwish.top.
  const isLulu = /(^|\.)luluvdo\.com$/i.test(host);
  const hlsReferer = isLulu ? embedUrl : STREAMWISH_REFERER;
  const t0 = performance.now();
  try {
    const master = await resolveStreamwish(embedUrl);
    if (!master) return jsonError("could not resolve streamwish embed", 502);
    let { res: masterRes, url: masterUrl } = await fetchAllowed(master, {
      headers: { ...browserHeaders("desktop", hlsReferer), "Origin": new URL(hlsReferer).origin },
      signal: AbortSignal.timeout(12000),
    }, isAllowedMaster);
    // Fallback sin Referer: el CDN de filelions (lulu/família) sirve el master
    // sin referer (verificado) — no morir por cabeceras de una familia ajena.
    if (!masterRes.ok) {
      logErr("streamwish", `master con referer → ${masterRes.status}; reintento sin referer`);
      ({ res: masterRes, url: masterUrl } = await fetchAllowed(master, {
        headers: browserHeaders("desktop"),
        signal: AbortSignal.timeout(12000),
      }, isAllowedMaster));
    }
    if (!masterRes.ok) {
      logErr("streamwish", `master FAIL → ${masterRes.status} (${ms(t0)})`);
      return jsonError(`upstream ${masterRes.status}`, 502);
    }
    const text = await masterRes.text();
    log("streamwish", `master → ${masterRes.status}, ${text.length}B reescrito (${ms(t0)})`);
    return cors(rewriteM3u8(text, masterUrl, selfBase, hlsReferer), {
      headers: { "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "no-cache" },
    });
  } catch (e) {
    logErr("streamwish", `master THROW → ${errText(e)} (${ms(t0)})`);
    if (e instanceof HostNotAllowedError) return jsonError("host not allowed", 403);
    return jsonError(String(e), 502);
  }
}
