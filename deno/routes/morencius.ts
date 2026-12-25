// Resolución y relay de Morencius (familia /embed/<code> de morencius.com).
import { CHROME_UA, cors, jsonError, errText, trunc, ms, log, logErr } from "../common.ts";
import { isAllowedMaster, unpackPacker, rewriteM3u8, morenciusMasterFrom } from "../pure.ts";
import { fetchAllowed, HostNotAllowedError } from "../safeFetch.ts";

// GET /embed?url=https://morencius.com/embed/<code> → desempaqueta el reproductor,
// toma el master de links.hls2/hls3/hls4 y lo sirve reescrito por /hls.
export async function handleMorencius(embedUrl: string, selfBase: string): Promise<Response> {
  const t0 = performance.now();
  const embedOrigin = new URL(embedUrl).origin;
  const referer = embedOrigin + "/";
  let master: string | null = null;
  try {
    const r = await fetch(embedUrl, {
      headers: { "User-Agent": CHROME_UA, "Referer": referer },
      signal: AbortSignal.timeout(11000),
    });
    if (!r.ok) {
      logErr("morencius", `resolve FAIL GET ${embedUrl} → ${r.status} (${ms(t0)})`);
      return jsonError(`upstream ${r.status}`, 502);
    }
    const html = await r.text();
    const js = unpackPacker(html);
    if (!js) {
      logErr("morencius", `sin script empaquetado en el embed (${ms(t0)}) ${trunc(html, 200)}`);
      return jsonError("could not resolve morencius embed", 502);
    }
    master = morenciusMasterFrom(js, embedOrigin);
  } catch (e) {
    logErr("morencius", `resolve THROW GET ${embedUrl} → ${errText(e)} (${ms(t0)})`);
    return jsonError("could not resolve morencius embed", 502);
  }
  if (!master) {
    logErr("morencius", `sin links.hls2/hls3/hls4 en el embed: ${embedUrl}`);
    return jsonError("could not resolve morencius embed", 502);
  }
  try {
    const { res: m, url: masterUrl } = await fetchAllowed(master, {
      headers: { "User-Agent": CHROME_UA, "Referer": referer, "Origin": embedOrigin },
      signal: AbortSignal.timeout(12000),
    }, isAllowedMaster);
    if (!m.ok) {
      logErr("morencius", `master FAIL → ${m.status} (${ms(t0)})`);
      return jsonError(`upstream ${m.status}`, 502);
    }
    const text = await m.text();
    log("morencius", `resolve ${embedUrl} → master ${trunc(master, 120)}, ${text.length}B reescrito (${ms(t0)})`);
    return cors(rewriteM3u8(text, masterUrl, selfBase, referer), {
      headers: { "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "no-cache" },
    });
  } catch (e) {
    logErr("morencius", `master THROW → ${errText(e)} (${ms(t0)})`);
    if (e instanceof HostNotAllowedError) return jsonError("host not allowed", 403);
    return jsonError("could not resolve morencius embed", 502);
  }
}
