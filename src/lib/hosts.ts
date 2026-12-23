import { Env } from "./types";

export const CHALLENGE_HOSTS_RE =
  /(?:^|\.)(?:dsvplay\.com|do7go\.com|playmogo\.com)$/i;


/**.Hosts de la família Dood (do7go/playmogo/dood*): NO son StreamWish — sirven
 * un MP4 progresivo vía pass_md5 y el gate del MP4 es Referer (no IP-bound).
 * Se resuelven con extractDood (src/extractors.ts) y se relayan por /mp4 en el
 * proxy Deno. Mantener sincronizada con la allowlist de /mp4 en deno/fetch.ts. */
export const DOOD_HOSTS_RE = /dood|do7go|playmogo|ds2play|dsvplay/i;

/** Familia "byse": la puerta del player hace challenge/attest (ECDSA P-256) +
 * PoW y devuelve el m3u8 cifrado, que el relay Deno resuelve íntegro (/embed,
 * ver deno/byse.ts) porque el token es ASN-bound.
 *
 * Detección POR FORMA de API (clones y dominios rotando incluidos), no por
 * nombre: embed público https://<host>/e/<code> con código [a-z0-9-]{6,20}.
 * Otras familias usan /e/ también (streamwish, dood, streamtape) — por eso la
 * rama byse se evalúa AL FINAL de addEmbedStreams (extractors.ts), cuando ya
 * ninguna otra familia matcheó, y el relay Deno confirma el host sondeando
 * /api/videos/<code>/embed/details (502 "no compatible" si no es la familia).
 * Mantener sincronizada con la lógica de embedRouteFor en deno/pure.ts. */
/** Embed público de VOE (voe.sx/e/<code>): la fuente sale del payload de la página
 * y la resuelve el relay Deno (/embed). */
export const VOE_EMBED_RE = /^https?:\/\/(?:www\.)?voe\.sx\/e\/[a-z0-9]{6,20}(?:$|[/?#])/i;

export const BYSE_SHAPE_RE =
  /^https?:\/\/[^/"']+\/e\/[a-z0-9-]{6,20}(?:$|\/|\?|#)/i;

/** Hosts de reto anti-bot (ver CHALLENGE_HOSTS_RE en README para la tabla con
 *  evidencia): fetchHtml los salta directos con techo corto, sin proxies. */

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
