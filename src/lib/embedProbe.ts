// Sonda de backend para /embed de Deno: el Worker solo ofrece el stream directo si Deno
// tiene backend para ese host. No descarga nada (probe=1); el resultado se cachea por host.
import { cacheGet, cacheSet } from "./cache";
import type { Env } from "./types";

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export async function embedProbe(denoBase: string, embed: string, env?: Env): Promise<boolean> {
  const host = hostOf(embed);
  if (!host) return false;
  const key = "embedprobe:v1:" + host;
  const kv = env?.STREAM_CACHE;
  // cacheGet/cacheSet absorben los fallos de KV: no deben descartar el directo.
  const cached = await cacheGet(key, kv);
  if (cached === 1) return true;
  if (cached === 0) return false;
  let ok = false;
  let definitive = true;
  try {
    const r = await fetch(denoBase + "/embed?url=" + encodeURIComponent(embed) + "&probe=1", {
      signal: AbortSignal.timeout(5000),
    });
    ok = r.status === 200;
    definitive = r.status === 200 || r.status === 404 || r.status === 410;
  } catch {
    definitive = false;
  }
  if (definitive) await cacheSet(key, ok ? 1 : 0, ok ? 86400 : 3600, kv);
  return ok;
}
