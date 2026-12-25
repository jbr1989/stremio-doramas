import { Env } from "./types";
import { anySignal, netFetch } from "./http";

export function browserRenderingReady(env: Env): boolean {
  return (
    !!(env.CF_ACCOUNT_ID || "").trim() && !!(env.CF_API_TOKEN || "").trim()
  );
}

export async function renderPage(
  url: string,
  env: Env,
  opts: {
    referer?: string;
    wait?: "load" | "domcontentloaded" | "networkidle0" | "networkidle2";
    timeoutMs?: number;
    waitForSelector?: string;
    /** Señal externa (p.ej. el techo global de fetchHtml): cancela el POST
     *  de render en vuelo, además del timeout interno. */
    signal?: AbortSignal;
  } = {}
): Promise<string | null> {
  const acct = (env.CF_ACCOUNT_ID || "").trim();
  const token = (env.CF_API_TOKEN || "").trim();
  if (!acct || !token) return null;
  const timeoutMs = opts.timeoutMs ?? 20000;
  try {
    const body: Record<string, unknown> = {
      url,
      setExtraHTTPHeaders: {
        Referer: opts.referer ?? "https://latanime.org/",
      },
      gotoOptions: {
        waitUntil: opts.wait ?? "networkidle0",
        timeout: Math.max(6000, timeoutMs - 3000),
      },
    };
    if (opts.waitForSelector) {
      body.waitForSelector = {
        selector: opts.waitForSelector,
        timeout: Math.min(16000, Math.max(4000, timeoutMs - 4000)),
      };
    }
    const r = await netFetch(
      "render",
      `https://api.cloudflare.com/client/v4/accounts/${acct}/browser-rendering/content`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
        signal: anySignal(AbortSignal.timeout(timeoutMs), opts.signal),
      }
    );
    if (!r.ok) return null;
    const data: any = await r.json();
    const html =
      typeof data?.result === "string"
        ? data.result
        : data?.result?.html || "";
    return html && html.length > 200 ? html : null;
  } catch {
    return null;
  }
}

/** Página de reto de Cloudflare. `challenge-platform` a secas no basta: las
 *  páginas normales cargan de ahí el script JSD (`/scripts/jsd/main.js`). */
export function isCfChallenge(body: string): boolean {
  return /<title>Just a moment|_cf_chl_opt|challenge-platform\/[^"'\s]*orchestrate|cf-browser-verification/i.test(
    body
  );
}

