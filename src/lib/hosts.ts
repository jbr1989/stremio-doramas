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
