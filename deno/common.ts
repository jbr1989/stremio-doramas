// Helpers compartidos del servicio Deno: cabeceras, respuestas JSON y logging.

// UA y cabeceras de navegador viven en shared/headers.ts (fuente única).
export { CHROME_UA, MOBILE_UA } from "./shared/headers.ts";

export const STREAMHLS_REFERER = "https://streamhls.to/";


export function cors(body: BodyInit | null, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  return new Response(body, { ...init, headers });
}

export function jsonError(msg: string, status: number): Response {
  return cors(JSON.stringify({ error: msg }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// ─── logging helpers ────────────────────────────────────────────────────────
// Deno Deploy trims log messages at 2KB and keeps ~1000 entries/s per deploy,
// so every logged url/snippet is truncated and each request emits 1–3 lines.
export const LOG_SNIPPET = 200;

export function errText(e: unknown): string {
  return (e instanceof Error) ? e.message : String(e);
}

export function trunc(s: string, max = LOG_SNIPPET): string {
  // collapse newlines/whitespace so snippets always stay single-line
  const flat = s.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max)}…(+${flat.length - max})`;
}

export function ms(t0: number): string {
  return `${Math.round(performance.now() - t0)}ms`;
}

export function log(tag: string, msg: string): void {
  console.log(`[${tag}] ${msg}`);
}

export function logErr(tag: string, msg: string): void {
  console.error(`[${tag}] ${msg}`);
}
