import { Env } from "./types";
import { relayEnabledFromEnv } from "./hosts";
import { isMixdropHost } from "../../shared/hosts";

/** Config del relay mediaflow-proxy-light (Docker self-hosted). */
export type MediaflowConfig = { base: string; password: string };

/** Config desde env. null si no hay MEDIAFLOW_URL: las ramas que lo usan
 *  caen a denoBase/externalUrl como antes (rollback = quitar la variable). */
export function mediaflowFromEnv(env?: Env): MediaflowConfig | null {
  if (!relayEnabledFromEnv(env)) return null;
  const base = (env?.MEDIAFLOW_URL || "").trim().replace(/\/+$/, "");
  if (!base) return null;
  return {
    base,
    password: (env?.MEDIAFLOW_API_PASSWORD || "").trim(),
  };
}

function apiParam(cfg: MediaflowConfig): string {
  return cfg.password
    ? `&api_password=${encodeURIComponent(cfg.password)}`
    : "";
}

/** URL del extractor de mediaflow con redirect (307) al stream proxeado.
 *  La extensión de la ruta (.m3u8 / .mp4) le dice a ExoPlayer qué pipeline
 *  usar. El password viaja como query porque el cliente Stremio lo ignora. */
export function mediaflowExtractorUrl(
  cfg: MediaflowConfig,
  host: string,
  embed: string,
  ext: "m3u8" | "mp4"
): string {
  return (
    `${cfg.base}/extractor/video.${ext}?host=${encodeURIComponent(host)}` +
    `&d=${encodeURIComponent(embed)}${apiParam(cfg)}&redirect_stream=true`
  );
}

/** /proxy/stream de mediaflow con headers de upstream (h_<name>=<value>).
 *  Soporta Range: sirve MP4 progresivos con seek. */
export function mediaflowStreamUrl(
  cfg: MediaflowConfig,
  url: string,
  headers?: Record<string, string>
): string {
  let out = `${cfg.base}/proxy/stream?d=${encodeURIComponent(url)}${apiParam(cfg)}`;
  if (headers) {
    for (const [k, v] of Object.entries(headers)) {
      out += `&h_${encodeURIComponent(k.toLowerCase())}=${encodeURIComponent(v)}`;
    }
  }
  return out;
}

/** Hosts de embed que resuelve el extractor de mediaflow-proxy-light.
 *  Solo los que se verificaron en vivo contra el relay local (diligenciado);
 *  añadir un host aquí sin probarlo mete filas de stream muertas. */
export function mediaflowHostForEmbed(
  embed: string
): { host: string; ext: "m3u8" | "mp4"; label: string; binge: string } | null {
  let hostname = "";
  try {
    hostname = new URL(embed).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (isMixdropHost(hostname)) {
    return { host: "Mixdrop", ext: "mp4", label: "mixdrop", binge: "mixdrop" };
  }
  return null;
}
