// CAPA 1 — Capacidad del relay Deno: qué hosts descarga y reescribe el relay.
// Es la única barrera contra abuso del relay (nuestra IP pidiendo URLs elegidas
// por terceros). Solo lista lo que Deno procesa de verdad. No decide qué se
// muestra en Stremio: eso es la capa 2 (shared/stream-hosts.ts).
// Sin efectos ni APIs de Deno: se importa desde deno/pure.ts (y tests).
//
// Dominios exactos, nunca patrones: con "streamwish-*" o "streamwish.<tld>"
// cualquiera puede registrar un dominio que pase el filtro. Si un proveedor
// rota de dominio, el log de Deno muestra el host rechazado: añádelo aquí.

/** true si el host es uno de los dominios o un subdominio suyo. */
function hostIn(host: string, domains: readonly string[]): boolean {
  const h = host.toLowerCase();
  return domains.some((d) => h === d || h.endsWith("." + d));
}

// ─── Embeds de StreamWish y espejos ─────────────────────────────────────────
const STREAMWISH_DOMAINS = [
  "streamwish.to",
  "embedwish.com",
  "swishsrv.com",
  // Familia filelions (lulu).
  "luluvdo.com",
];

export function isStreamwishHost(host: string): boolean {
  return hostIn(host, STREAMWISH_DOMAINS);
}

// ─── Embeds de Mixdrop (los resuelve mediaflow) ─────────────────────────────
const MIXDROP_DOMAINS = ["mixdrop.top", "mixdrop.co", "m1xdrop.bz"];

export function isMixdropHost(host: string): boolean {
  return hostIn(host, MIXDROP_DOMAINS);
}

// ─── CDN HLS (/hls y masters) ───────────────────────────────────────────────
const HLS_DOMAINS = [
  "savefiles.com",
  "streamhls.to",
  // CDN de StreamWish: tokens atados a la IP de Deno que resolvió el embed.
  "premilkyway.com",
  "devcorp.me",
  // CDN de la familia filelions (lulu). Rota de TLD: añadir los que salgan en el log.
  "cdn-tnmr.org",
  // CDN de ok.ru (vd400.okcdn.ru): los m3u8 van firmados con la IP de quien los pide.
  "okcdn.ru",
  // CDN de Morencius: master y segmentos con token propio.
  "acek-cdn.com",
  // m3u8 de las películas de kisskh.club (verificado in-vivo: no exige Referer).
  "sooplive.com",
  // CDN de VOE: el master va firmado con la IP de quien lo pide (&i=IP).
  "latencywriter-uplink.com",
];

export function hlsHostAllowed(host: string): boolean {
  return hostIn(host, HLS_DOMAINS);
}

// ─── MP4 relay (Dood + zudrama) ─────────────────────────────────────────────
// Los MP4 progresivos de la familia Dood y de zudrama.top (playlist de
// kisskh.org) están gateados por Referer — NO son IP-bound, pero el player de
// Stremio no envía Referer. Este relay lo añade y pasa Range para el seeking
// (respuesta 206 upstream).
const MP4_DOMAINS = [
  // CDN de Dood (do7go/playmogo/dood.*).
  "cloudatacdn.com",
  // CDN de ok.ru: MP4 firmado con la IP de quien lo pide.
  "okcdn.ru",
  // MP4 de kisskh.org (hlsz.zudrama.top); exige Referer https://kisskh.org/.
  "zudrama.top",
  // MP4 de kisskh.club; exige Referer https://kisskh.club/.
  "hlscdn.vip",
];

export function doodMp4HostAllowed(host: string): boolean {
  return hostIn(host, MP4_DOMAINS);
}
