// Proxy de playlists y segmentos HLS (/hls).
import { STREAMHLS_REFERER, cors, jsonError, errText, trunc, ms, log, logErr } from "../common.ts";
import { browserHeaders, type HeaderProfile } from "../shared/headers.ts";
import { hlsHostAllowed, isPlaylistUrl, isValidHlsPlaylist, rewriteM3u8 } from "../pure.ts";
import { fetchAllowed, HostNotAllowedError } from "../safeFetch.ts";

const UPSTREAM_TIMEOUT_MS = 15_000;

// GET /hls?u=<abs>&r=<referer> → proxy a variant playlist (rewritten) or a segment (streamed).
export async function handleHls(rawUrl: string, referer: string, selfBase: string): Promise<Response> {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    logErr("hls", `url inválida: ${trunc(rawUrl, 120)}`);
    return jsonError("invalid url", 400);
  }
  if (!hlsHostAllowed(u.hostname)) {
    logErr("hls", `host no permitido: ${u.hostname}`);
    return jsonError("host not allowed", 403);
  }
  const t0 = performance.now();
  const allowed = (target: URL) => hlsHostAllowed(target.hostname);
  const tryHeaders = (profile: HeaderProfile): Record<string, string> => {
    const ref = referer || STREAMHLS_REFERER;
    return { ...browserHeaders(profile, ref), "Origin": new URL(ref).origin };
  };
  // El límite cubre las cabeceras y el texto de la playlist, no el body de un
  // segmento: se streamea al ritmo del player y puede tardar más. Por eso no se
  // usa AbortSignal.timeout, que no se puede cancelar.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const request = (profile: HeaderProfile) => {
    clearTimeout(timer);
    const ac = new AbortController();
    timer = setTimeout(() => ac.abort(new DOMException("upstream timeout", "TimeoutError")), UPSTREAM_TIMEOUT_MS);
    return fetchAllowed(rawUrl, { headers: tryHeaders(profile), signal: ac.signal }, allowed);
  };
  try {
    let { res: r, url: finalUrl } = await request("mobile");
    // Reintento con UA Chrome: la CDN de filelions (lulu) rechaza el móvil
    // aunque el Referer sea correcto (verificado; Chrome desktop sí pasa).
    if (!r.ok) {
      logErr("hls", `UA móvil → ${r.status}, reintento con Chrome: ${u.hostname}`);
      await r.body?.cancel();
      ({ res: r, url: finalUrl } = await request("desktop"));
    }
    if (!r.ok) {
      await r.body?.cancel();
      logErr("hls", `FAIL ${u.pathname} → ${r.status} (${ms(t0)})`);
      return new Response(`upstream ${r.status}`, { status: r.status, headers: { "Access-Control-Allow-Origin": "*" } });
    }
    const ct = r.headers.get("Content-Type") || "";
    const isPlaylist = isPlaylistUrl(rawUrl) || ct.includes("mpegurl");
    if (isPlaylist) {
      const text = await r.text();
      if (!isValidHlsPlaylist(text)) {
        logErr("hls", `playlist no válida ${u.pathname} (${ms(t0)}): ${trunc(text.replace(/\s+/g, " "), 120)}`);
        return jsonError("invalid hls playlist", 502);
      }
      log("hls", `playlist ${u.pathname} → ${r.status}, ${text.split("\n").length} líneas (${ms(t0)})`);
      return cors(rewriteM3u8(text, finalUrl, selfBase, referer || STREAMHLS_REFERER), {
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
    if (e instanceof HostNotAllowedError) return jsonError("host not allowed", 403);
    return new Response(String(e), { status: 502, headers: { "Access-Control-Allow-Origin": "*" } });
  } finally {
    clearTimeout(timer);
  }
}
