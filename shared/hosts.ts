// CAPA 1 — Capacidad del relay Deno: qué hosts descarga y reescribe el relay.
// Es la única barrera contra abuso del relay (nuestra IP pidiendo URLs elegidas
// por terceros). Solo lista lo que Deno procesa de verdad. No decide qué se
// muestra en Stremio: eso es la capa 2 (shared/stream-hosts.ts).
// Sin efectos ni APIs de Deno: se importa desde deno/pure.ts (y tests).

// ─── savefiles / streamhls / streamwish HLS ─────────────────────────────────
// premilkyway.com is StreamWish's HLS CDN. Its playlist/segment tokens
// are IP-bound, so they must be fetched from this same Deno IP that resolved the embed.
// Host de familia: el token debe empezar una etiqueta (tras ".", "-" o al
// inicio) y el host acabar en ".<tld>" sin etiquetas extra. Antes eran
// substrings sin anclar: "evildood.example" o "dood.attacker.com" pasaban.
// Residual conocido: un dominio propio tipo "dood-algo.com" aún casa.
export function famRe(tokens: string): RegExp {
  return new RegExp(`(^|[.-])(?:${tokens})[a-z0-9-]*\\.[a-z]+$`, "i");
}

export function hlsHostAllowed(host: string): boolean {
  return /(^|\.)(savefiles\.com|streamhls\.to|premilkyway\.com|devcorp\.me)$/i.test(host) ||
    // CDN de la familia filelions (lulu): cdn-tnmr.org / .1x / .1y — TLDs raros que rotan.
    famRe("cdn-tnmr").test(host) ||
    // CDN de ok.ru (vd400.okcdn.ru): los m3u8 van firmados con la IP de quien los pide.
    famRe("okcdn").test(host) ||
    // CDN owphbf24 (origen de la familia byse; se conserva por si lo usa otra fuente)
    /^[a-z0-9-]*owphbf24\.[a-z0-9-]+\.[a-z]+$/i.test(host) ||
    // CDN de Morencius (acek-cdn.com): master y segmentos con token propio.
    /(^|\.)acek-cdn\.com$/i.test(host) ||
    // sooplive.com sirve los m3u8 de las películas de kisskh.club
    // (verificado in-vivo: no exige Referer, responde 200 sin él).
    /(^|\.)sooplive\.com$/i.test(host) ||
    // CDN de VOE: el master va firmado con la IP de quien lo pide (&i=IP).
    famRe("latencywriter-uplink").test(host);
}

// ─── MP4 relay (Dood + zudrama) ─────────────────────────────────────────────
// Los MP4 progresivos de la familia Dood (do7go/playmogo/dood.*) y de
// zudrama.top (playlist de kisskh.org) están gateados por Referer — NO son
// IP-bound, pero el player de Stremio no envía Referer. Este relay lo añade y
// pasa Range para el seeking (respuesta 206 upstream).
export function doodMp4HostAllowed(host: string): boolean {
  // CDN de ok.ru: MP4 firmado con la IP de quien lo pide (se relaya desde Deno).
  if (famRe("okcdn").test(host)) return true;
  // CDN generoso: los MP4 de Dood viven en cloudatacdn.com y dominios
  // doodcdn/dscdn/dl-*; también acepta CNAMEs con "dood" en el host.
  // zudrama.* sirve los mp4 de kisskh.org (hlsz.zudrama.top) y exige
  // Referer https://kisskh.org/ (verificado: sin él → 403).
  // hlscdn.vip sirve los mp4 de kisskh.club y exige Referer: https://kisskh.club/.
  return famRe("cloudatacdn|doodcdn|dscdn|dood|zudrama|hlscdn").test(host);
}
