// Doramas helper service for Deno Deploy — a stable, non-Cloudflare egress.
//
// Two jobs:
//
//   GET /fetch?url=https://doramaslat.com/...
//       Relays dorama site HTML when needed. Allowlisted to dorama source domains.
//
//   GET /savefiles?code=<file_code>
//       Resolves a savefiles/streamhls episode to an HLS master playlist and
//       serves it rewritten so every variant/segment is re-fetched through
//       /hls below. savefiles mints signed URLs LOCKED to the IP that did the
//       extraction, so doing the extraction AND all playback fetches here — on
//       Deno's single stable IP — keeps the token valid.
//
//   GET /embed?url=https://<host>/e/<code>   (VOE o byse, decide embedRouteFor)
//       Resuelve la cadena anti-bot de la familia byse (attest ECDSA P-256 +
//       PoW hash propio + payload AES-256-GCM) y sirve el master reescrito por
//       /hls. Detección POR FORMA de API (cualquier host público con /e/<code>,
//       sondeo embed/details incluido — 502 si el host no es compatible), NO
//       por nombre: los dominios/clones rotan libremente. El token del CDN es
//       ASN-bound y expira a 3 h: resolver Y servir en el mismo egress.
//
//   GET /hls?u=<abs-url>&r=<referer>
//       Fetches a variant playlist (rewriting it recursively) or a segment
//       (streaming the bytes) with the streamhls referer. Allowlisted to the
//       savefiles/streamhls CDNs.
//
// Deno Deploy runs always-warm isolates, so latency and egress IP stay stable.
// deno.json at the repo root pins the entrypoint to this file. Set the Worker's
// FETCH_PROXY_URL to https://<project>.deno.net/fetch — the Worker derives the
// /savefiles base from it.
//
// Every request is console-logged with a [tag] prefix ([req]/[fetch]/
// [savefiles]/[streamwish]/[hls]) — visible live in the Deno Deploy dashboard.

// byse.ts recibe los helpers comunes por inyección (ByseHelpers).
import type { ByseHelpers } from "./byse.ts";
import { cors, jsonError, errText, trunc, ms, log, logErr } from "./common.ts";
import { rewriteM3u8 } from "./pure.ts";
import { handleFetch } from "./routes/fetch.ts";
import { handleDoodMp4 } from "./routes/mp4.ts";
import { handleHls } from "./routes/hls.ts";
import { handleEmbed } from "./routes/embed.ts";

async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const selfBase = url.origin;

  const key = url.searchParams.get("u")
    || url.searchParams.get("code")
    || url.searchParams.get("url");

  log( "req", `${req.method} ${url.pathname}${key ? ` ${trunc(key, 140)}` : ""}` );

  if (req.method === "OPTIONS") return cors(null, { status: 204 });

  if (url.pathname === "/embed") {
    const H: ByseHelpers = { cors, jsonError, rewriteM3u8, log, logErr, ms, errText, trunc };
    return handleEmbed((url.searchParams.get("url") || "").trim(), selfBase, H, url.searchParams.get("probe") === "1");
  }

  if (url.pathname === "/mp4") {
    return handleDoodMp4(
      (url.searchParams.get("url") || "").trim(),
      (url.searchParams.get("r") || "").trim(),
      req
    );
  }

  if (url.pathname === "/hls") {
    return handleHls(url.searchParams.get("u") || "", url.searchParams.get("r") || "", selfBase, url.searchParams.get("gp") === "1");
  }

  const target = url.searchParams.get("url");
  if (!target) {
    return cors(JSON.stringify({ ok: true, usage: "/fetch?url=… | /hls?u=…&r=… | /mp4?url=…" }), {
      headers: { "Content-Type": "application/json" },
    });
  }
  
  return handleFetch(target);
}

Deno.serve(
  { port: Number(Deno.env.get("PORT")) || 8000 },
  handler
);
