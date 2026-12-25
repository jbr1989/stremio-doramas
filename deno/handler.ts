// Router del servicio Deno. Separado de fetch.ts (que arranca Deno.serve al
// importarse) para poder testearlo con vitest.
import { cors, jsonError, trunc, log } from "./common.ts";
import { handleFetch } from "./routes/fetch.ts";
import { handleDoodMp4 } from "./routes/mp4.ts";
import { handleHls } from "./routes/hls.ts";
import { handleEmbed } from "./routes/embed.ts";

const RELAY_PATHS = new Set(["/embed", "/mp4", "/hls"]);

export async function handler(req: Request, opts: { relayEnabled: boolean }): Promise<Response> {
  const url = new URL(req.url);
  const selfBase = url.origin;

  const key = url.searchParams.get("u") || url.searchParams.get("url");

  log("req", `${req.method} ${url.pathname}${key ? ` ${trunc(key, 140)}` : ""}`);

  if (req.method === "OPTIONS") return cors(null, { status: 204 });

  if (RELAY_PATHS.has(url.pathname) && !opts.relayEnabled) {
    return jsonError("relay disabled (RELAY_ENABLED != true)", 503);
  }

  if (url.pathname === "/embed") {
    return handleEmbed((url.searchParams.get("url") || "").trim(), selfBase, url.searchParams.get("probe") === "1");
  }

  if (url.pathname === "/mp4") {
    return handleDoodMp4(
      (url.searchParams.get("url") || "").trim(),
      (url.searchParams.get("r") || "").trim(),
      req
    );
  }

  if (url.pathname === "/hls") {
    return handleHls(url.searchParams.get("u") || "", url.searchParams.get("r") || "", selfBase);
  }

  if (url.pathname === "/fetch") {
    const target = (url.searchParams.get("url") || "").trim();
    if (!target) return jsonError("missing url", 400);
    return handleFetch(target);
  }

  if (url.pathname === "/") {
    return cors(JSON.stringify({ ok: true, usage: "/fetch?url=… | /embed?url=… | /hls?u=…&r=… | /mp4?url=…&r=…" }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  return jsonError("not found", 404);
}
