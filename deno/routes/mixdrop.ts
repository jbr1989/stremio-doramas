// Mixdrop: el extractor de mediaflow resuelve el embed; Deno solo redirige.
import { jsonError, log } from "../common.ts";
import { mediaflowExtractorUrl, mediaflowHostFor } from "../pure.ts";

export function handleMixdrop(embedUrl: string): Response {
  const target = mediaflowHostFor(embedUrl);
  const mfBase = (Deno.env.get("MEDIAFLOW_URL") || "").trim();
  if (!target || !mfBase) return jsonError("mixdrop: mediaflow no configurado", 502);
  log("mixdrop", "→ mediaflow " + target.ext);
  const password = (Deno.env.get("MEDIAFLOW_API_PASSWORD") || "").trim();
  return Response.redirect(mediaflowExtractorUrl(mfBase, password, target.host, embedUrl, target.ext), 302);
}
