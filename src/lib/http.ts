import { Env } from "./types";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Content-Type": "application/json",
};

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

// decodeURIComponent que no lanza: un `%` suelto / `%2` truncado / `%ZZ`
// inválido provocaba URIError fuera de todo try/catch en index.ts y mataba
// la request entera (1101). Devuelve el texto original → el id no matchea
// ninguna fuente → la ruta responde vacío (fail-soft) en vez de crashear.
export function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

// ─── request logging ────────────────────────────────────────────────────────
// One [net] line per outgoing HTTP request of the addon, visible in the
// wrangler terminal / wrangler tail. `how` marks the route: direct, proxy
// (Deno relay), render (Browser Rendering), tmdb, companion, relay, or the
// fallback public-proxy name (allorigins/codetabs/corsproxy).
const NET_SNIPPET = 160;

export function shortUrl(u: string, max = NET_SNIPPET): string {
  const flat = u.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max)}…`;
}

function errText(e: unknown): string {
  return (e instanceof Error) ? e.message : String(e);
}

export async function netFetch(
  how: string,
  url: string,
  init?: RequestInit
): Promise<Response> {
  const t0 = Date.now();
  const method = (init?.method || (init?.body != null ? "POST" : "GET")).toUpperCase();
  try {
    const r = await fetch(url, init);
    const len = r.headers.get("content-length") || "";
    const flag = r.ok ? "" : "FAIL ";
    console.log(
      `[net] ${flag}${how} ${method} ${shortUrl(url)} → ${r.status}${len ? `, ${len}B` : ""} (${Date.now() - t0}ms)`
    );
    return r;
  } catch (e) {
    console.error(
      `[net] THROW ${how} ${method} ${shortUrl(url)} → ${errText(e)} (${Date.now() - t0}ms)`
    );
    throw e;
  }
}

// Racer fetch compartido: directo + relay vía FETCH_PROXY_URL (si está
// configurado) en paralelo con Promise.any, descartando respuestas cortas.
// Antes copiado inline ×3 (doramas, tudorama, pandrama).
export async function racerFetch(
  url: string,
  env?: Env,
  opts?: {
    minLen?: number; // longitud mínima del cuerpo (default 300)
    directTimeoutMs?: number; // default 8000
    proxyTimeoutMs?: number; // default 12000
    headers?: HeadersInit; // default CHROME_HEADERS
  }
): Promise<string> {
  const proxyBase = env?.FETCH_PROXY_URL?.trim();
  const minLen = opts?.minLen ?? 300;
  const directTimeoutMs = opts?.directTimeoutMs ?? 8000;
  const proxyTimeoutMs = opts?.proxyTimeoutMs ?? 12000;
  const headers = opts?.headers ?? CHROME_HEADERS;

  const pull = async (name: string, r: Promise<Response>) => {
    const res = await r;
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    const txt = await res.text();
    if (txt.length < minLen)
      throw new Error(`${name}: too short (${txt.length}b)`);
    return txt;
  };

  const racers: Promise<string>[] = [
    pull(
      "direct",
      netFetch("direct", url, { headers, signal: AbortSignal.timeout(directTimeoutMs) })
    ),
  ];
  if (proxyBase) {
    racers.push(
      pull(
        "relay",
        netFetch("proxy", `${proxyBase}?url=${encodeURIComponent(url)}`, {
          headers: { "User-Agent": CHROME_UA },
          signal: AbortSignal.timeout(proxyTimeoutMs),
        })
      )
    );
  }
  return Promise.any(racers);
}

export const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// UA de móvil: algunos hosts (hexload, savefiles/streamhls) y el /proxy/m3u8
// exigen UA iPhone para servir el stream. Antes copiado inline ×5 en
// extractors.ts e index.ts (deno/fetch.ts tiene su propia copia: runtime
// aparte que no puede importar de src/).
export const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";

export const CHROME_HEADERS = {
  "User-Agent": CHROME_UA,
  "Accept":
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "es-MX,es;q=0.9,en-US;q=0.8,en;q=0.7",
  "Accept-Encoding": "gzip, deflate, br",
  "Referer": "https://www.google.com/",
  "Sec-CH-UA": '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
  "Sec-CH-UA-Mobile": "?0",
  "Sec-CH-UA-Platform": '"Windows"',
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "cross-site",
  "Cache-Control": "max-age=0",
  "Upgrade-Insecure-Requests": "1",
};

// Combine several abort signals into one: the merged signal aborts as soon as
// any of the inputs aborts (portable AbortSignal.any). Used by fetchHtml to
// attach the global deadline signal to each per-strategy timeout, so the 25s
// global cap cancels in-flight network work instead of only gating new phases.
// Exported: gqlFetch (failover con presupuesto global) usa el mismo patrón.
export function anySignal(...signals: (AbortSignal | undefined | null)[]): AbortSignal {
  const merged = new AbortController();
  for (const s of signals) {
    if (!s) continue;
    if (s.aborted) merged.abort();
    else s.addEventListener("abort", () => merged.abort(), { once: true });
  }
  return merged.signal;
}

