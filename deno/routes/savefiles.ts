// Resolución de savefiles/streamhls (/savefiles).
import { MOBILE_UA, STREAMHLS_REFERER, cors, jsonError, errText, trunc, ms, log, logErr } from "../common.ts";
import { isAllowedMaster, rewriteM3u8 } from "../pure.ts";
import { fetchAllowed, HostNotAllowedError } from "../safeFetch.ts";

// Extract the master m3u8 for a file code.
async function resolveSavefiles(code: string): Promise<string | null> {
  const t0 = performance.now();
  try {
    const r = await fetch("https://streamhls.to/dl", {
      method: "POST",
      headers: {
        "User-Agent": MOBILE_UA,
        "Referer": `https://streamhls.to/e/${code}`,
        "Origin": "https://streamhls.to",
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
      },
      body: `op=embed&file_code=${code}&auto=1&referer=https://savefiles.com/${code}`,
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });
    const html = await r.text();
    const src = html.match(/sources:\s*\["([^"]+\.m3u8[^"]*)"\]/);
    if (src) {
      log("savefiles", `resolve ${code}: POST /dl → ${r.status}, match "sources:" → ${trunc(src[1], 150)} (${ms(t0)})`);
      return src[1];
    }
    const any = html.match(/https:\/\/[^"'\s\\]+\.m3u8[^"'\s\\]*/);
    if (any) {
      log("savefiles", `resolve ${code}: POST /dl → ${r.status}, match genérico → ${trunc(any[0], 150)} (${ms(t0)})`);
      return any[0];
    }
    logErr("savefiles", `resolve FAIL ${code}: POST /dl → ${r.status}, html sin m3u8: ${trunc(html, 300)}`);
    return null;
  } catch (e) {
    logErr("savefiles", `resolve THROW ${code}: POST /dl → ${errText(e)} (${ms(t0)})`);
    return null;
  }
}


// GET /savefiles?code=... → resolve + serve the rewritten master playlist.
export async function handleSavefiles(code: string, selfBase: string): Promise<Response> {
  if (!/^[a-z0-9]{6,}$/i.test(code)) {
    logErr("savefiles", `bad code: "${trunc(code, 60)}"`);
    return jsonError("bad code", 400);
  }
  const master = await resolveSavefiles(code);
  if (!master) return jsonError("could not resolve savefiles code", 502);
  const t0 = performance.now();
  try {
    const { res: r, url: masterUrl } = await fetchAllowed(master, {
      headers: { "User-Agent": MOBILE_UA, "Referer": STREAMHLS_REFERER, "Origin": "https://streamhls.to" },
      signal: AbortSignal.timeout(12000),
    }, isAllowedMaster);
    if (!r.ok) {
      logErr("savefiles", `master FAIL ${code}: → ${r.status} (${ms(t0)})`);
      return jsonError(`upstream ${r.status}`, 502);
    }
    const text = await r.text();
    log("savefiles", `master ${code}: → ${r.status}, ${text.length}B reescrito (${ms(t0)})`);
    return cors(rewriteM3u8(text, masterUrl, selfBase, STREAMHLS_REFERER), {
      headers: { "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "no-cache" },
    });
  } catch (e) {
    logErr("savefiles", `master THROW ${code}: → ${errText(e)} (${ms(t0)})`);
    if (e instanceof HostNotAllowedError) return jsonError("host not allowed", 403);
    return jsonError(String(e), 502);
  }
}
