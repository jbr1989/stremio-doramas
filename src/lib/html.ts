import { MetaPreview } from "./types";

export function toMetaPreview(c: {
  id: string;
  name: string;
  poster: string;
}): MetaPreview {
  return {
    id: c.id,
    type: "series",
    name: c.name,
    poster: c.poster || "",
    posterShape: "poster",
  };
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  eacute: "é",
  aacute: "á",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  ntilde: "ñ",
  Eacute: "É",
  Aacute: "Á",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  Ntilde: "Ñ",
  uuml: "ü",
  Uuml: "Ü",
  ordf: "ª",
  ordm: "º",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&([a-z]+);/gi, (m, e) => ENTITIES[e] ?? m);
}

// ─── helpers compartidos por las fuentes ────────────────────────────────────

/** Limpieza común de títulos de los sitios DooPlay/WP: quita un "Ver " inicial,
 * corta en " – / — / |" y desecha las colas del tema ("subtitulado", "doblado",
 * "online", "en hd", "castellano", "latino", "(en emisión)", "(finalizado)").
 * Antes vivía copiado ×5 como cleanTudoramaTitle, cleanKplayTitle,
 * cleanDoramaYtTitle, cleanDoramasflixTitle y cleanDoramaTitle. */
export function cleanTitle(s: string): string {
  let t = decodeEntities(s).replace(/^\s*Ver\s+/i, "");
  t = t.split(/\s+[–—|]\s+/)[0];
  t = t.split(
    /\s+(?:subtitulad[oa]|doblad[oa]|online|en\s+hd|sub\s+(?:esp|sp)\w*|castellano|latino)\b/i
  )[0];
  return t
    .replace(/\s*\((?:en\s+emisi[oó]n|finalizado)\)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Hosts de reto: su página de embed rechaza TLS no-navegador (challenge
 *  activo de Cloudflare). La cascada de proxies públicos es inútil contra
 *  ellos (corsproxy 403 al instante, allorigins/codetabs timeout 8s ≈ 24s
 *  perdidos por embed), así que fetchHtml va directo con techo corto y —
 *  si hay Browser Rendering — hace render. Lista con su evidencia:
 *  - dsvplay.com   embed dyt: direct THROW, codetabs/allorigins timeout 8s,
 *                  corsproxy 403 (visto en /debug-all dyt).
 *  - do7go.com / playmogo.com   familia Dood: la página /e/ desafía TLS
 *                  no-navegador (probado con egress Deno/.NET/CF Worker);
 *                  el pass_md5 funciona GET server-side directo. */
