import { mediaflowProxyUrl } from "../pure.ts";
// Relay de MP4 con Referer y Range (/mp4).
import { CHROME_UA, cors, jsonError, errText, trunc, ms, log, logErr } from "../common.ts";
import { doodMp4HostAllowed } from "../pure.ts";

// GET /mp4?url=<mp4>&r=<referer> → re-sirve el MP4 con Referer y Range
// passthrough (seeking). Sin señal de timeout: el body se streamea y puede
// durar más que el fetch (cada Range del player es una petición aparte).
export async function handleDoodMp4(
  mp4Url: string,
  refererParam: string,
  req: Request
): Promise<Response> {
  let host = "(inválida)";
  let ok = false;
  try { host = new URL(mp4Url).hostname; ok = doodMp4HostAllowed(host); } catch { /* invalid */ }
  if (!ok) {
    logErr("mp4", `host no permitido / url inválida: ${trunc(mp4Url, 160)}`);
    return jsonError("host not allowed", 403);
  }
  if (!refererParam) refererParam = "https://playmogo.com/";
  const referer = refererParam;
  // Con MEDIAFLOW_URL, el cliente descarga directo de mediaflow (redirect).
  // La contraseña viaja en la URL: decisión explícita (ver CLAUDE.md / sesión).
  // ok.ru no: firma la URL con la IP de Deno y mediaflow sale por otra.
  const mfBase = (Deno.env.get("MEDIAFLOW_URL") || "").trim();
  if (mfBase && !/(^|\.)okcdn\.ru$/i.test(host)) {
    const target = mediaflowProxyUrl(
      mfBase,
      (Deno.env.get("MEDIAFLOW_API_PASSWORD") || "").trim(),
      mp4Url,
      { referer, origin: new URL(referer).origin, "user-agent": CHROME_UA }
    );
    log("mp4", "→ mediaflow " + host);
    return Response.redirect(target, 302);
  }
  const t0 = performance.now();
  try {
    const headers: Record<string, string> = {
      "User-Agent": CHROME_UA,
      "Referer": referer,
      "Origin": new URL(referer).origin,
      "Accept": "*/*",
    };
    const range = req.headers.get("range");
    if (range) headers["Range"] = range;
    const r = await fetch(mp4Url, { headers, redirect: "follow" });
    if (r.status !== 200 && r.status !== 206) {
      logErr("mp4", `upstream ${r.status} ${trunc(mp4Url, 140)} (${ms(t0)})`);
      return jsonError(`upstream ${r.status}`, 502);
    }
    const out = new Headers({
      "Content-Type": r.headers.get("content-type") || "video/mp4",
      "Accept-Ranges": r.headers.get("accept-ranges") || "bytes",
      "Cache-Control": "no-cache",
    });
    const cr = r.headers.get("content-range");
    if (cr) out.set("Content-Range", cr);
    const cl = r.headers.get("content-length");
    if (cl) out.set("Content-Length", cl);
    log("mp4", `${range ? "206" : r.status} ${host} ${ms(t0)} (range=${range !== null})`);
    return cors(r.body, { status: r.status, headers: out });
  } catch (e) {
    logErr("mp4", `THROW → ${errText(e)} (${ms(t0)})`);
    return jsonError(String(e), 502);
  }
}
