// GET /embed?url=<embed> → decide el backend (embedRouteFor) y delega en él.
// El Worker manda aquí los embeds sin extractor propio; Deno decide si puede resolverlos.
import { cors, jsonError, log } from "../common.ts";
import { embedRouteFor, savefilesCodeFrom } from "../pure.ts";
import { handleVoe } from "./voe.ts";
import { handleMixdrop } from "./mixdrop.ts";
import { handleStreamwish } from "./streamwish.ts";
import { handleSavefiles } from "./savefiles.ts";
import { handleOkru } from "./okru.ts";
import { handleMorencius } from "./morencius.ts";

export async function handleEmbed(embedUrl: string, selfBase: string, probe = false): Promise<Response> {
  const route = embedRouteFor(embedUrl);
  if (!route) {
    log("embed", "sin backend para " + embedUrl.slice(0, 120));
    return jsonError("unsupported embed", 404);
  }
  if (probe) {
    return cors(JSON.stringify({ backend: route }), { headers: { "Content-Type": "application/json" } });
  }
  log("embed", route + " " + embedUrl.slice(0, 120));
  if (route === "mixdrop") return handleMixdrop(embedUrl);
  if (route === "streamwish") return handleStreamwish(embedUrl, selfBase);
  if (route === "okru") return handleOkru(embedUrl, selfBase);
  if (route === "morencius") return handleMorencius(embedUrl, selfBase);
  if (route === "savefiles") {
    const code = savefilesCodeFrom(embedUrl);
    if (!code) return jsonError("savefiles: sin código", 400);
    return handleSavefiles(code, selfBase);
  }
  return handleVoe(embedUrl, selfBase);
}
