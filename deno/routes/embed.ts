// GET /embed?url=<embed> → decide el backend (embedRouteFor) y delega en VOE o byse.
// El Worker manda aquí los embeds sin extractor propio; Deno decide si puede resolverlos.
import { handleByse, type ByseHelpers } from "../byse.ts";
import { cors, jsonError, log } from "../common.ts";
import { embedRouteFor, savefilesCodeFrom } from "../pure.ts";
import { handleVoe } from "./voe.ts";
import { handleMixdrop } from "./mixdrop.ts";
import { handleStreamwish } from "./streamwish.ts";
import { handleSavefiles } from "./savefiles.ts";
import { handleOkru } from "./okru.ts";

// ok.ru desactivado: el relay del MP4 consume la cuota de salida de Deno Deploy.
// Reactivar solo si se asume ese coste (ver ERRORES.md).
const OKRU_ENABLED = false;

export async function handleEmbed(embedUrl: string, selfBase: string, H: ByseHelpers, probe = false): Promise<Response> {
  const route = embedRouteFor(embedUrl);
  if (!route) {
    log("embed", "sin backend para " + embedUrl.slice(0, 120));
    return jsonError("unsupported embed", 404);
  }
  if (probe) {
    if (route === "okru" && !OKRU_ENABLED) return jsonError("okru desactivado", 410);
    return cors(JSON.stringify({ backend: route }), { headers: { "Content-Type": "application/json" } });
  }
  log("embed", route + " " + embedUrl.slice(0, 120));
  if (route === "mixdrop") return handleMixdrop(embedUrl);
  if (route === "streamwish") return handleStreamwish(embedUrl, selfBase);
  if (route === "okru") {
    if (!OKRU_ENABLED) return jsonError("okru desactivado (coste de relay en Deno)", 410);
    return handleOkru(embedUrl, selfBase);
  }
  if (route === "savefiles") {
    const code = savefilesCodeFrom(embedUrl);
    if (!code) return jsonError("savefiles: sin código", 400);
    return handleSavefiles(code, selfBase);
  }
  return route === "voe" ? handleVoe(embedUrl, selfBase) : handleByse(embedUrl, selfBase, H);
}
