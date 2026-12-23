// ok.ru (videoembed): la página lista los vídeos en data-options. Las URLs van firmadas
// con la IP de quien las pide, así que el MP4 se relaya desde Deno (/mp4, con Range).
import { CHROME_UA, errText, jsonError, log, logErr } from "../common.ts";
import { okruPickUrl, okruVideosFromHtml } from "../pure.ts";

const OKRU_REFERER = "https://ok.ru/";

export async function handleOkru(embedUrl: string, selfBase: string): Promise<Response> {
  let html = "";
  try {
    const r = await fetch(embedUrl, {
      headers: { "User-Agent": CHROME_UA, Referer: OKRU_REFERER },
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) return jsonError("okru HTTP " + r.status, 502);
    html = await r.text();
  } catch (e) {
    logErr("okru", "página " + embedUrl + ": " + errText(e));
    return jsonError("okru fetch failed", 502);
  }
  const pick = okruPickUrl(okruVideosFromHtml(html));
  if (!pick) return jsonError("okru: sin vídeos", 502);
  log("okru", "relay mp4 " + new URL(pick).hostname);
  return Response.redirect(
    selfBase + "/mp4?url=" + encodeURIComponent(pick) + "&r=" + encodeURIComponent(OKRU_REFERER),
    302
  );
}
