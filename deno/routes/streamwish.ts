// Resolución y relay de StreamWish (/streamwish).
import { cors, jsonError, errText, trunc, ms, log, logErr } from "../common.ts";
import { browserHeaders } from "../shared/headers.ts";
import { famRe, unpackPacker, rewriteM3u8 } from "../pure.ts";

const STREAMWISH_REFERER = "https://streamwish.top/";


// Resolve a StreamWish /e/ embed to its HLS master (token bound to this Deno IP).
async function resolveStreamwish(embedUrl: string): Promise<string | null> {
  const embed = embedUrl.replace(/\/(?:f|d|v)\/([a-z0-9-]+)/i, "/e/$1");
  const origin = (() => { try { return new URL(embed).origin; } catch { return "https://streamwish.top"; } })();
  const t0 = performance.now();
  try {
    const r = await fetch(embed, {
      headers: browserHeaders("desktop", `${origin}/`),
      redirect: "follow",
      signal: AbortSignal.timeout(11000),
    });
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
    logErr("streamwish", `resolve THROW GET ${embed} → ${errText(e)} (${ms(t0)})`);
    return null;
  }
}

// GET /streamwish?url=<embed> → resolve + serve the rewritten master playlist,
// every variant/segment re-fetched through /hls on this same Deno IP.
export async function handleStreamwish(embedUrl: string, selfBase: string): Promise<Response> {
  let ok = false;
  let host = "(inválida)";
  // Espejos de StreamWish admitidos. Mantén sincronizado con las regex de
  // src/sources/{doramas,kdramasplay,doramasflix}.ts — un host que el Worker
  // enruta aquí y no esté en esta allowlist muere con 403 silencioso.
  try { host = new URL(embedUrl).hostname; ok = famRe("streamwish|embedwish|wishfast|sfastwish|swishsrv|streamaly|streamis|flaswish|luluvdo|luluvido").test(host) || /(^|\.)lulu\.st$/i.test(host); } catch { /* invalid */ }
  if (!ok) {
    logErr("streamwish", `host no permitted / url inválida: ${trunc(embedUrl, 160)}`);
    return jsonError("host not allowed", 403);
  }
  const master = await resolveStreamwish(embedUrl);
  if (!master) return jsonError("could not resolve streamwish embed", 502);
  // Referer Ha de pasar a los /hls descendentes. La familia filelions (lulu)
  // exige Referer = la propia URL del embed (https://luluvdo.com/e/<code>)
  // con UA Chrome para sus variantes/segmentos (verificado: origin/ o
  // streamwish.top → 403); los espejos de StreamWish siguen con streamwish.top.
  const isLulu = /luluvdo|lulu\.st/i.test(embedUrl);
  const hlsReferer = isLulu ? embedUrl : STREAMWISH_REFERER;
  const t0 = performance.now();
  try {
    let masterRes = await fetch(master, {
      headers: { ...browserHeaders("desktop", hlsReferer), "Origin": new URL(hlsReferer).origin },
      signal: AbortSignal.timeout(12000),
    });
    // Fallback sin Referer: el CDN de filelions (lulu/família) sirve el master
    // sin referer (verificado) — no morir por cabeceras de una familia ajena.
    if (!masterRes.ok) {
      logErr("streamwish", `master con referer → ${masterRes.status}; reintento sin referer`);
      masterRes = await fetch(master, {
        headers: browserHeaders("desktop"),
        signal: AbortSignal.timeout(12000),
      });
    }
    if (!masterRes.ok) {
      logErr("streamwish", `master FAIL → ${masterRes.status} (${ms(t0)})`);
      return jsonError(`upstream ${masterRes.status}`, 502);
    }
    const text = await masterRes.text();
    log("streamwish", `master → ${masterRes.status}, ${text.length}B reescrito (${ms(t0)})`);
    return cors(rewriteM3u8(text, master, selfBase, hlsReferer), {
      headers: { "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "no-cache" },
    });
  } catch (e) {
    logErr("streamwish", `master THROW → ${errText(e)} (${ms(t0)})`);
    return jsonError(String(e), 502);
  }
}
