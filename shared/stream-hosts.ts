// CAPA 2 — Política del Worker: qué se resuelve, qué se muestra como enlace
// externo y qué se descarta. NO implica capacidad del relay Deno: un host
// "validado" aquí debe estar también en la allowlist de shared/hosts.ts si
// se relaya (lo comprueba tests/lib/relayInvariant.test.ts).
//
// Estados (de docs/SERVIDORES.md, a 24/12/2026):
//   validado    → probado en vivo.
//   parcial     → aparece en la muestra, falta confirmar en producción.
//   pendiente   → implementado, sin validar en producción.
//   desactivado → implementado pero apagado (p. ej. ok.ru → 410).
//   descartado  → rechazado por decisión; se lista para que el filtro lo
//                 deje fuera explícitamente (ver docs/DECISIONES.md).
//
// Coincidencia: "domains" es dominio exacto o subdominio ("x.dood.wf" acepta
// "dood.wf"). "patterns" solo para CDN que rotan nombres; siempre anclados.
// Las entradas marcadas "familia-sin-dominios" son la regex de la familia en
// el código, sin TLD confirmado: NO pasan la validación hasta que el inventario
// de logs fije los dominios reales.

export type HostStatus = "validado" | "parcial" | "pendiente" | "desactivado" | "descartado";
export type HostUse = "embed" | "hls" | "mp4" | "cdn" | "drive";

export interface StreamHostEntry {
  family: string;
  status: HostStatus;
  uses: HostUse[];
  domains: string[];
  patterns?: RegExp[];
  /** Solo por documentación: de dónde sale la entrada. */
  source: string;
}

export const STREAM_HOSTS: StreamHostEntry[] = [
  // --- VOE ---
  { family: "voe", status: "validado", uses: ["embed", "hls"], domains: ["voe.sx"], source: "SERVIDORES.md" },
  { family: "voe-cdn", status: "validado", uses: ["cdn", "hls"], domains: ["latencywriter-uplink.com"], source: "pure.ts famRe latencywriter-uplink" },

  // --- StreamWish y familia ---
  { family: "streamwish", status: "validado", uses: ["embed", "hls"], domains: ["streamwish.to", "streamwish.top"], source: "SERVIDORES.md / hosts.ts" },
  { family: "streamwish-familia", status: "validado", uses: ["embed", "hls"], domains: [], patterns: [/^(?:embedwish|wishfast|sfastwish|swishsrv|streamaly|streamis|flaswish)\.[a-z]{2,}$/i], source: "familia sin dominios confirmados (SERVIDORES.md)" },
  { family: "streamwish-hls-cdn", status: "validado", uses: ["cdn", "hls"], domains: ["premilkyway.com"], source: "pure.ts hlsHostAllowed" },
  { family: "lulu", status: "validado", uses: ["embed", "hls"], domains: ["luluvdo.com", "lulu.st"], source: "SERVIDORES.md" },
  { family: "filelions-cdn", status: "validado", uses: ["cdn", "hls"], domains: ["cdn-tnmr.org"], source: "pure.ts famRe cdn-tnmr" },

  // --- Mixdrop ---
  { family: "mixdrop", status: "validado", uses: ["embed", "hls"], domains: ["mixdrop.top", "mixdrop.co"], source: "SERVIDORES.md / extractors.ts" },
  { family: "m1xdrop", status: "validado", uses: ["embed", "hls"], domains: ["m1xdrop.bz"], source: "SERVIDORES.md" },

  // --- Dood (MP4 progresivo) ---
  { family: "dood", status: "validado", uses: ["embed", "mp4"], domains: [], patterns: [/^dood(?:stream)?\.[a-z]{2,}$/i], source: "familia sin dominios confirmados; el patrón deja pasar dood-*.tld (residual conocido)" },
  { family: "ds2play", status: "validado", uses: ["embed", "mp4"], domains: ["ds2play.com"], source: "SERVIDORES.md" },
  { family: "dsvplay", status: "parcial", uses: ["embed", "mp4"], domains: ["dsvplay.com"], source: "SERVIDORES.md" },
  { family: "do7go", status: "pendiente", uses: ["embed", "mp4"], domains: ["do7go.com"], source: "SERVIDORES.md (challenge CF)" },
  { family: "playmogo", status: "pendiente", uses: ["embed", "mp4"], domains: ["playmogo.com"], source: "SERVIDORES.md (challenge CF)" },
  { family: "dood-cdn", status: "validado", uses: ["cdn", "mp4"], domains: ["cloudatacdn.com"], source: "CLAUDE.md familia Dood" },

  // --- Savefiles / streamhls ---
  { family: "savefiles", status: "parcial", uses: ["embed", "hls"], domains: ["savefiles.com"], source: "SERVIDORES.md" },
  { family: "streamhls", status: "parcial", uses: ["hls"], domains: ["streamhls.to"], source: "SERVIDORES.md" },

  // --- Otros embeds ---
  { family: "mp4upload", status: "parcial", uses: ["embed", "mp4"], domains: ["mp4upload.com"], source: "SERVIDORES.md" },
  { family: "hexload", status: "pendiente", uses: ["embed", "mp4"], domains: ["hexload.com"], source: "SERVIDORES.md" },
  { family: "filemoon", status: "pendiente", uses: ["embed", "hls"], domains: ["filemoon.sx"], source: "extractors / tests" },
  { family: "morencius", status: "parcial", uses: ["embed", "hls"], domains: ["morencius.com", "acek-cdn.com"], source: "SERVIDORES.md / deno/routes/morencius.ts" },
  { family: "pixeldrain", status: "pendiente", uses: ["embed", "mp4"], domains: ["pixeldrain.com"], source: "src/lib/extractors.ts (sin fila en SERVIDORES.md)" },
  { family: "drive", status: "validado", uses: ["drive"], domains: ["drive.google.com"], source: "SERVIDORES.md (src/lib/drive.ts)" },

  // --- CDN de fuentes de doramas (kisskh) ---
  { family: "kisskh-club-cdn", status: "validado", uses: ["cdn", "hls"], domains: ["sooplive.com"], source: "pure.ts hlsHostAllowed" },
  { family: "kisskh-club-mp4", status: "validado", uses: ["cdn", "mp4"], domains: ["hlscdn.vip"], source: "pure.ts doodMp4HostAllowed" },
  { family: "kisskh-org-mp4", status: "validado", uses: ["cdn", "mp4"], domains: ["zudrama.top"], source: "pure.ts doodMp4HostAllowed" },

  // --- ok.ru: apagado (410) ---
  { family: "okru", status: "desactivado", uses: ["embed", "hls"], domains: ["ok.ru"], source: "SERVIDORES.md (DECISIONES okru)" },
  { family: "okru-cdn", status: "desactivado", uses: ["cdn", "hls", "mp4"], domains: ["okcdn.ru"], patterns: [], source: "pure.ts famRe okcdn" },

  // --- Descartados por decisión (se listan para rechazarlos explícitamente) ---
  { family: "byse", status: "descartado", uses: ["embed"], domains: ["bysekoze.com", "bysesukior.com", "bysevepoin.com", "bysefujedu.com"], source: "SERVIDORES.md (DECISIONES byse)" },
  { family: "lulustream", status: "descartado", uses: ["embed"], domains: ["lulustream.com"], source: "SERVIDORES.md" },
  { family: "primeload", status: "descartado", uses: ["embed"], domains: ["primeload.co"], source: "SERVIDORES.md" },
  { family: "streamtape", status: "descartado", uses: ["embed"], domains: ["streamtape.com", "tapecontent.net"], source: "SERVIDORES.md (DECISIONES streamtape)" },
  { family: "vk", status: "descartado", uses: ["embed"], domains: ["vk.com"], source: "SERVIDORES.md" },
];

export type HostVerdict = "resolve" | "external" | "unknown";

function entryForHost(hostname: string): StreamHostEntry | null {
  const h = hostname.toLowerCase();
  for (const e of STREAM_HOSTS) {
    if (e.domains.some((d) => h === d || h.endsWith("." + d))) return e;
    if (e.patterns?.some((p) => p.test(h))) return e;
  }
  return null;
}

/** Decide qué hacer con una URL de embed:
 *  - "resolve":  host validado/parcial/pendiente → extractor o relay.
 *  - "external": host descartado/desactivado → externalUrl (sin resolver).
 *  - "unknown":  no está en la lista → comportamiento del llamador. */
export function classifyEmbedHost(url: string): { verdict: HostVerdict; entry: StreamHostEntry | null } {
  let hostname: string;
  try {
    hostname = new URL(url).hostname;
  } catch {
    return { verdict: "unknown", entry: null };
  }
  const entry = entryForHost(hostname);
  if (!entry) return { verdict: "unknown", entry: null };
  const verdict: HostVerdict = entry.status === "descartado" || entry.status === "desactivado" ? "external" : "resolve";
  return { verdict, entry };
}

/** Familias Dood (MP4 progresivo vía pass_md5, gate por Referer). Sustituye a DOOD_HOSTS_RE. */
const DOOD_FAMILIES = new Set(["dood", "do7go", "playmogo", "ds2play", "dsvplay"]);

/** true si la URL (o host suelto) es un embed resoluble de la familia Dood. */
export function isDoodHost(urlOrHost: string): boolean {
  let hostname: string;
  try {
    hostname = new URL(urlOrHost).hostname;
  } catch {
    try {
      hostname = new URL("https://" + urlOrHost).hostname;
    } catch {
      return false;
    }
  }
  const entry = entryForHost(hostname);
  return !!entry && DOOD_FAMILIES.has(entry.family) && classifyEmbedHost("https://" + hostname).verdict === "resolve";
}

/** Hosts de reto anti-bot (Cloudflare): fetchHtml los salta a fast path directo,
 *  sin proxies. Coincide dominio exacto o subdominio. */
const CHALLENGE_DOMAINS = ["dsvplay.com", "do7go.com", "playmogo.com"];

export function isChallengeHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return CHALLENGE_DOMAINS.some((d) => h === d || h.endsWith("." + d));
}

/** Embed público de VOE (voe.sx/e/<code>). La fuente sale del payload de la
 *  página y la resuelve el relay Deno (/embed). */
const VOE_EMBED_RE = /^https?:\/\/(?:www\.)?voe\.sx\/e\/[a-z0-9]{6,20}(?:$|[/?#])/i;

export function isVoeEmbed(url: string): boolean {
  return VOE_EMBED_RE.test(url);
}
