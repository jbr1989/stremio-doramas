import { Env } from "./types";




/** Host plano de un embed para el título del stream:
 * "streamwish" ← https://streamwish.to/e/abc. */
export function hostFromEmbed(embed: string, fallback = "host"): string {
  return embed.match(/https?:\/\/(?:www\.)?([a-z0-9-]+)\./i)?.[1] || fallback;
}

/** Base del relay Deno derivada de FETCH_PROXY_URL:
 * https://<algo>.deno.dev/fetch → https://<algo>.deno.dev. Antes copiado ×7. */
export function denoBaseFromEnv(env?: Env): string {
  return (env?.FETCH_PROXY_URL || "")
    .trim()
    .replace(/\/fetch\/?$/, "")
    .replace(/\/$/, "");
}

/** Interruptor RELAY_ENABLED: solo "true" (sin distinguir mayúsculas) lo activa.
 *  También vale el booleano: wrangler.toml lo pasa así si se escribe sin comillas. */
export function relayEnabledFromEnv(env?: Env): boolean {
  return String(env?.RELAY_ENABLED ?? "").trim().toLowerCase() === "true";
}

/** Base del relay de media: vacía si el relay está desactivado. Las ramas que
 *  construyen /embed, /mp4 o /hls la usan; con \"\" caen a externalUrl.
 *  denoBaseFromEnv sigue sirviendo para /fetch (HTML), que no es relay. */
export function relayBaseFromEnv(env?: Env): string {
  return relayEnabledFromEnv(env) ? denoBaseFromEnv(env) : "";
}

/** Fábrica del deduper de streams compartido: ignora las repeticiones por
 * url/externalUrl. Uso: `const { add, streams } = makeStreamDeduper();`.
 * Antes copiado ×6 como `const add = (s: any) => …` (pandrama lo usaba vía
 * `seen`) + el filtrado final de getStreams en index.ts. */

/** Forma de un embed reproducible: /e/<código>, /embed/<código> o /videoembed/<código>.
 *  Solo mira el path (sin listas de hosts): decidir si el host se resuelve es de Deno. */
export function isEmbedShape(url: string): boolean {
  try {
    return /^\/(?:e|embed|videoembed)\/[A-Za-z0-9_-]{4,}\/?$/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
}
