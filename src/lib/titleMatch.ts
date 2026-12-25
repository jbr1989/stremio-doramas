// ─── Matching de títulos de series ──────────────────────────────────────────
// Una sola implementación para el resolvedor entre fuentes (seriesMatch.ts),
// el rescate por slug (slugmap.ts) y la capa IMDb (imdb.ts). Antes había dos
// copias con stopwords y criterios ligeramente distintos (una sobre slugs y
// otra sobre nombres visibles), lo que hacía que el mismo par de títulos
// puntuara distinto según el camino.

export const STOPWORDS = new Set([
  "de", "la", "el", "los", "las", "del", "y", "o", "a", "en", "con", "por",
  "para", "un", "una", "al", "su", "the", "of", "and", "from",
  "sub", "subtitulado", "subtitulada", "latino", "castellano", "dobrado",
  "doblada", "online", "hd", "completo", "estreno", "temporada", "ver",
  "season", "episodio",
]);

/** Normaliza a minúsculas, sin acentos ni puntuación. */
export function normTitle(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    // Posesivo/plural inglés: "Yunchu's Vengeance" -> "yunchu vengeance", que
    // es lo que produce el slug de las fuentes ("yunchus-vengeance").
    .replace(/['’]s\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** ¿Tiene letras de un alfabeto no latino? */
function hasNonLatin(s: string): boolean {
  return /(?!\p{Script=Latin})\p{L}/u.test((s || "").normalize("NFKC"));
}

/** Clave de identidad de un título (caché KV, memos). Igual que `normTitle` si
 *  solo hay letras latinas; con otros alfabetos (CJK, hangul, tailandés…) los
 *  conserva, porque `normTitle` los borra y títulos distintos acabarían en la
 *  misma clave. Devuelve "" si el título no tiene letras ni números. No sirve
 *  para slugs. */
export function titleKey(s: string): string {
  if (!hasNonLatin(s)) return normTitle(s);
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]s\b/g, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

/** Tokens significativos (sin artículos/preposiciones ni basura de catálogo). */
export function titleTokens(s: string): string[] {
  return normTitle(s)
    .split(" ")
    .filter(Boolean)
    .filter((w) => !STOPWORDS.has(w));
}

/** Contención bidireccional de tokens: max(hits/|a|, hits/|b|). Da 1.0 cuando
 *  un lado es una versión corta del otro ("goblin" / "goblin el…"). Un título
 *  multi-palabra exige ≥2 tokens comunes: así una sola palabra genérica
 *  ("amor", "muerte") no cuela un candidato distinto. */
export function scoreTokens(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const setB = new Set(b);
  let hits = 0;
  for (const t of a) if (setB.has(t)) hits++;
  if (hits < Math.min(2, a.length)) return 0;
  return Math.max(hits / a.length, hits / b.length);
}

/** Mínimo para dar por buena una serie hallada en el buscador de una fuente
 *  (seriesMatch, slugmap y el rescate de Pandrama). Con 0,5 bastaba compartir
 *  la mitad de las palabras. El matching TMDB tiene el suyo (TMDB_SCORE_MIN). */
export const SERIES_SCORE_MIN = 0.75;

/** Puntúa dos títulos visibles. Los tokens solo ven letras latinas y números,
 *  así que un título en otro alfabeto casa si es idéntico; si no, solo puntúa
 *  por su parte latina ("Goblin 도깨비"), nunca por un número suelto ("사랑 2"
 *  no es "Goblin 2"). */
export function scoreTitle(a: string, b: string): number {
  const ta = titleTokens(a);
  const tb = titleTokens(b);
  const foreignA = hasNonLatin(a);
  const foreignB = hasNonLatin(b);
  if (foreignA && foreignB && titleKey(a) === titleKey(b)) return 1;
  const onlyNumbers = (t: string[]) => t.every((w) => /^\d+$/.test(w));
  if ((foreignA && onlyNumbers(ta)) || (foreignB && onlyNumbers(tb))) return 0;
  return scoreTokens(ta, tb);
}

/** Variantes de búsqueda para los buscadores de los sitios (REST/LIKE de
 *  DooPlay y compañía): frase completa + primeras 2 palabras significativas.
 *  Las variantes cortas NO falsean el matching porque scoreTokens exige ≥2
 *  tokens comunes en títulos multi-palabra. */
export function searchVariants(title: string): string[] {
  const sig = (title || "")
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !STOPWORDS.has(w.toLowerCase()));
  const out = [(title || "").trim()];
  if (sig.length >= 2) out.push(`${sig[0]} ${sig[1]}`);
  const seen = new Set<string>();
  return out.filter((v) => {
    if (!v) return false;
    const k = v.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}