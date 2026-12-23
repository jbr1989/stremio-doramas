// Relay HTML de fuentes de doramas (/fetch).
import { CHROME_UA, cors, jsonError, errText, trunc, ms, log, logErr } from "../common.ts";

// ─── /fetch — dorama HTML relay ───────────────────────────────────────────
export async function handleFetch(target: string): Promise<Response> {
  let u: URL;
  try {
    u = new URL(target);
  } catch {
    logErr("fetch", `url inválida: ${trunc(target, 120)}`);
    return jsonError("invalid url", 400);
  }
  // Allowlist: doramaslat.com, doramedplay.net, kdramasplay.com, doramasflix.in, doramasyt.com, tudorama.com, pandrama.vip, pandrama.tv, doramasub.com, yandispoiler.net, kisskh.co, onetouchtv.xyz, devcorp.me, kissasia.cam, kisskh.org, kisskh.club.
  // if (u.protocol !== "https:" || !/(^|\.)(doramaslat\.com|doramedplay\.net|kdramasplay\.com|doramasflix\.in|doramasyt\.com|tudorama\.com|pandrama\.vip|pandrama\.tv|doramasub\.com|yandispoiler\.net|kisskh\.co|onetouchtv\.xyz|devcorp\.me|kissasia\.cam|kisskh\.org|kisskh\.club)$/i.test(u.hostname)) {
  //   logErr("fetch", `host no permitido: ${u.protocol}//${u.hostname}`);
  //   return jsonError("host not allowed", 403);
  // }
  const t0 = performance.now();
  try {
    let upstream = await fetch(target, {
      headers: {
        "User-Agent": CHROME_UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "es-MX,es;q=0.9,en-US;q=0.8,en;q=0.7",
        "Referer": "https://www.google.com/",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(11000),
    });
    let body = await upstream.text();
    const mChal = body.match(/document\.cookie=['"](ypg_chal=[^;]+);/);
    if (mChal || upstream.status === 503) {
      const cookie = mChal ? mChal[1] : null;
      if (cookie) {
        log("fetch", `solving ypg_chal for ${u.hostname}`);
        const r2 = await fetch(target, {
          headers: {
            "User-Agent": CHROME_UA,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "es-MX,es;q=0.9,en-US;q=0.8,en;q=0.7",
            "Referer": "https://www.google.com/",
            "Cookie": cookie,
          },
          redirect: "follow",
          signal: AbortSignal.timeout(11000),
        });
        if (r2.ok) {
          upstream = r2;
          body = await r2.text();
        }
      }
    }
    if (upstream.ok) {
      log("fetch", `GET ${u.pathname + u.search} → ${upstream.status}, ${body.length}B (${ms(t0)})`);
    } else {
      logErr("fetch", `FAIL GET ${u.pathname + u.search} → ${upstream.status} (${ms(t0)}) html: ${trunc(body, 300)}`);
    }
    return cors(body, {
      status: upstream.status,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" },
    });
  } catch (e) {
    logErr("fetch", `THROW GET ${u.pathname + u.search} → ${errText(e)} (${ms(t0)})`);
    return jsonError(String(e), 502);
  }
}
