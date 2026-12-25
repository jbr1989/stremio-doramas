// Doramas helper service for Deno Deploy — a stable, non-Cloudflare egress.
//
// Rutas (el router está en handler.ts; "/" muestra el uso y el resto da 404):
//
//   GET /fetch?url=https://doramaslat.com/...
//       Relays dorama site HTML when needed. OJO: la allowlist de dominios está
//       comentada en routes/fetch.ts, así que hoy acepta cualquier URL.
//
//   GET /embed?url=<embed>   (VOE, StreamWish, savefiles, mixdrop u ok.ru)
//       Decide el backend con embedRouteFor y sirve el resultado. Los hosts de
//       la familia byse quedaron fuera (ver ERRORES.md).
//
//   GET /hls?u=<abs-url>&r=<referer>
//       Fetches a variant playlist (rewriting it recursively) or a segment
//       (streaming the bytes) with the streamhls referer. Allowlisted to the
//       savefiles/streamhls CDNs.
//
// Deno Deploy runs always-warm isolates, so latency and egress IP stay stable.
// deno.json at the repo root pins the entrypoint to this file. Set the Worker's
// FETCH_PROXY_URL to https://<project>.deno.net/fetch — the Worker derives the
// base of /embed, /hls and /mp4 from it.
//
// Every request is console-logged with a [tag] prefix ([req]/[fetch]/
// [savefiles]/[streamwish]/[hls]) — visible live in the Deno Deploy dashboard.

import { handler } from "./handler.ts";

// RELAY_ENABLED=true activa los relays de media (/embed, /mp4, /hls). Por
// defecto desactivado: con la variable ausente o distinta de "true" esas rutas
// responden 503 sin tocar el proveedor. /fetch (HTML) no es relay de media y
// sigue activo. El Worker lee la misma variable y devuelve externalUrl.
const RELAY_ENABLED = (Deno.env.get("RELAY_ENABLED") || "").trim().toLowerCase() === "true";

Deno.serve(
  { port: Number(Deno.env.get("PORT")) || 8000 },
  (req) => handler(req, { relayEnabled: RELAY_ENABLED })
);
