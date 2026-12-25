import { Env } from "../types";
import { cacheGet, cacheSet } from "../cache";
import { cleanTitle } from "../html";
import { titleKey, scoreTitle, titleTokens } from "../titleMatch";
import {
  FIND_KEY_PREFIX,
  TMDB_SCORE_MIN,
  TTL_MISSING,
  TTL_NOT_FOUND,
  TTL_SERIES,
  tmdbKey,
  tmdbSearchTv,
  tmdbSeriesLookup,
  type TmdbMatchVia,
  type TmdbSeries,
} from "./client";

/** Título base para una segunda búsqueda: quita el año entre paréntesis,
 *  los subtítulos tras ":" / raya y "Temporada N" / "Season N". Solo se usa
 *  como variante cuando la consulta completa no devuelve nada. */
export function tmdbBaseTitle(title: string): string {
  let t = String(title || "").trim();
  t = t.replace(/\s*\((?:19|20)\d{2}\)\s*$/, "").trim();
  t = t.split(/\s*[:：]\s*|\s+[–—]\s+/)[0].trim();
  t = t.replace(/\s+(?:temporada|season)\s+\d+\b.*$/i, "").trim();
  t = t.replace(/\s*\((?:19|20)\d{2}\)\s*$/, "").trim();
  return t;
}

/** Título y año de un meta de fuente. El año sale de releaseInfo o del
 *  "(YYYY)" que algunos catálogos (korg) meten en el nombre. */
export function tmdbMetaTitle(meta: any): { title: string; year: string } {
  const cleaned = cleanTitle(String(meta?.name || ""));
  const m = cleaned.match(/\(((?:19|20)\d{2})\)\s*$/);
  const title = cleaned.replace(/\s*\((?:19|20)\d{2}\)\s*$/, "").trim();
  const year =
    String(meta?.releaseInfo || "").slice(0, 4) || (m ? m[1] : "");
  return { title, year };
}

/** Mejor score de un título contra varios nombres de la ficha. */
export function tmdbScoreNames(names: string[], title: string): number {
  let best = 0;
  for (const n of names) {
    if (!n) continue;
    const s = scoreTitle(n, title);
    if (s > best) best = s;
  }
  return best;
}

/** Países de los sitios que cubre el addon. Filtro de seguridad para los
 *  matches que NO vienen del score: evita aceptar, por ejemplo, un reality
 *  USA con el mismo nombre que un dorama. */
const DORAMA_COUNTRIES = new Set([
  "KR",
  "CN",
  "JP",
  "TW",
  "TH",
  "HK",
  "PH",
  "ID",
  "VN",
  "SG",
  "MY",
  "MO",
]);

function isDoramaResult(r: any): boolean {
  const c: string[] = Array.isArray(r?.origin_country)
    ? r.origin_country.map((x: any) => String(x).toUpperCase())
    : [];
  // Sin dato de país no se descarta: TMDB deja origin_country vacío en fichas
  // viejas y rechazarlas perdería matches buenos.
  return !c.length || c.some((x) => DORAMA_COUNTRIES.has(x));
}

/** Slug de un id de fuente como pista de título para TMDB. yandi/dsub publican
 *  el nombre en español pero su slug es el título inglés exacto de TMDB
 *  ("La Venganza de Yunchu" -> yunchus-vengeance -> Yunchu's Vengeance). */
export function tmdbSlugHint(rawId: string): string {
  const last = String(rawId || "").split(":").pop() || "";
  let s = last
    .replace(/^\d{4}\/\d{2}\//, "")
    .replace(/\.html?$/i, "")
    .replace(/-latino-sub-espanol$/i, "")
    .replace(/-sub-espanol$/i, "")
    .replace(/-subtitulado$/i, "")
    .replace(/-latino$/i, "")
    .replace(/-castellano$/i, "")
    .replace(/-doblado$/i, "")
    .replace(/-\d{4}-drama-.*$/i, "")
    .replace(/-\d{4}$/, "");
  s = s.replace(/[-_]+/g, " ").trim();
  return s.length >= 3 ? s : "";
}

/** Mismo token, o el mismo con la "s" del posesivo/plural que el slug pierde
 *  ("yunchus" vs "yunchu"). Deliberadamente estrecho: no es fuzzy matching. */
function sameToken(a: string, b: string): boolean {
  if (a === b) return true;
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  return (
    s.length >= 4 && l.length === s.length + 1 && l.startsWith(s) && l.endsWith("s")
  );
}

/** scoreTokens tolerante al posesivo, solo para pistas de slug. */
function scoreHintTokens(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  let hits = 0;
  for (const t of a) if (b.some((u) => sameToken(t, u))) hits++;
  if (hits < Math.min(2, a.length)) return 0;
  return Math.max(hits / a.length, hits / b.length);
}

/** Mejor score de una pista de slug contra varios nombres de la ficha. */
export function tmdbScoreHint(names: string[], hint: string): number {
  const h = titleTokens(hint);
  let best = 0;
  for (const n of names) {
    if (!n) continue;
    const s = scoreHintTokens(titleTokens(n), h);
    if (s > best) best = s;
  }
  return best;
}

/** Claves de búsqueda para un título+año: la del título tal cual y, si
 *  difiere, la del título base (así "X: subtítulo" y "X" comparten caché).
 *  La primera es siempre la del título exacto, la única que admite negativos.
 *  Un título sin letras ni números no tiene clave: no se cachea. */
function findKeys(title: string, year: string | undefined): string[] {
  const names = [titleKey(title), titleKey(tmdbBaseTitle(title))];
  return [...new Set(names.filter(Boolean))].map(
    (n) => `${FIND_KEY_PREFIX}${n}:${year || ""}`
  );
}

export type TmdbTitleLookup =
  | { status: "ok"; series: TmdbSeries; score: number; via: TmdbMatchVia }
  | { status: "missing" }
  | { status: "error" };

/** Consulta de búsqueda con su origen: el título visible, su versión base, el
 *  título sin el número de temporada final, o el slug del id de la fuente. */
type TmdbVariant = {
  query: string;
  kind: "title" | "base" | "season" | "hint";
  /** Temporada que el número del título promete (solo en `season`). */
  season?: number;
};

function tmdbVariants(title: string, hint?: string): TmdbVariant[] {
  const out: TmdbVariant[] = [{ query: title, kind: "title" }];
  const add = (query: string, kind: TmdbVariant["kind"], season?: number) => {
    const q = String(query || "").trim();
    const nq = titleKey(q);
    if (!nq || out.some((v) => titleKey(v.query) === nq)) return;
    out.push({ query: q, kind, season });
  };
  const base = tmdbBaseTitle(title);
  add(base, "base");
  // "Shadow Detective 2": TMDB no indexa el número de temporada en el título
  // (la consulta devuelve 0), pero la serie existe y su 2ª temporada también.
  const m = (base || title).match(/^(.*\S)\s+(\d{1,2})$/);
  if (m && titleTokens(m[1]).length >= 2) {
    add(m[1], "season", parseInt(m[2], 10));
  }
  if (hint) add(hint, "hint");
  return out;
}

/** Score cacheado, solo si se calculó contra este mismo título. Si la entrada
 *  viene de otro (misma clave de caché, título distinto) se recalcula con los
 *  nombres de la ficha, que es lo único siempre comparable. */
function cachedForTitle(s: TmdbSeries, title: string): TmdbSeries {
  const applies =
    !s.matchTitle ||
    s.matchTitle === titleKey(title) ||
    s.matchTitle === titleKey(tmdbBaseTitle(title));
  if (applies && s.matchScore != null) return s;
  const names = s.names?.length ? s.names : [s.name, s.originalName];
  return {
    ...s,
    matchScore: tmdbScoreNames(names, title),
    matchVia: undefined,
  };
}

/** Un match vale si el score pasa el umbral o si lo aceptó una heurística
 *  (resultado único / pista de slug, que ya trae su propio control). */
export function tmdbMatchAccepted(s: TmdbSeries, score: number): boolean {
  return !!s.tmdbId && (s.matchVia != null || score >= TMDB_SCORE_MIN);
}

/** Búsqueda TMDB por título visible (el de un sitio) + año opcional, con el
 *  slug del id como pista (`hint`) para las fuentes que publican el título en
 *  español pero guardan el inglés en el slug.
 *
 *  Estrategia, en orden (cada paso solo corre si el anterior no resolvió):
 *   1. `/search/tv` en `en-US`: TMDB devuelve el nombre que usan los sitios
 *      (inglés); en es-ES devuelve el doblado ("Our Sticky Love" ->
 *      "Acaramelados"), que no coincide con el de la fuente.
 *   2. Score contra TODOS los nombres de la ficha (es-ES, original y
 *      alternative_titles), sobre los 10 primeros resultados.
 *   3. Si ninguno puntúa: ficha de los 4 primeros candidatos del país del
 *      addon (KR/CN/JP/TW/TH/HK/…), que es donde están los nombres doblados.
 *   4. Si la búsqueda devuelve 1-2 resultados y ninguno puntúa, se acepta el
 *      primero (TMDB ya hizo el match bilingüe: "Grupo de Estudio" ->
 *      "Study Group"). Filtrado por país para no colar un show occidental.
 *   5. Título base ("X: subtítulo" -> "X", "Temporada/Season N" y "(YYYY)"
 *      fuera) y título sin el número final, que debe ser una temporada real
 *      de la ficha ("Shadow Detective 2" -> "Shadow Detective" 2ª temporada).
 *   6. Pista de slug con score tolerante al posesivo
 *      ("yunchus-vengeance" -> "Yunchu's Vengeance").
 *
 *  El score y la forma del match se guardan con la ficha (`matchScore`,
 *  `matchTitle`, `matchVia`) para no reevaluarlos al leer caché.
 *
 *  Cache: ficha 30 días, `{missing:true}` 24 h, o 1 h si se descartó algún
 *  candidato con 404 (solo las claves del título,
 *  nunca la pista). Los fallos de red/timeout/HTTP devuelven "error" y NO se
 *  cachean. */
export async function tmdbLookupByTitle(
  title: string,
  year: string | undefined,
  env: Env,
  hint?: string
): Promise<TmdbTitleLookup> {
  const kv = env?.STREAM_CACHE;
  const keys = findKeys(title, year);
  if (kv) {
    for (const [i, ck] of keys.entries()) {
      const cached = (await cacheGet(ck, kv)) as
        | (TmdbSeries & { missing?: boolean })
        | null;
      if (!cached) continue;
      if (cached.missing) {
        // Un negativo solo vale para su título exacto, no para sus variantes.
        if (i > 0) continue;
        return { status: "missing" };
      }
      const series = cachedForTitle(cached, title);
      const score = series.matchScore || 0;
      // Una entrada de otro título puede no valer para este: se sigue mirando
      // (y si ninguna sirve, se va a la red) en vez de dar un falso negativo.
      if (!tmdbMatchAccepted(series, score)) continue;
      return {
        status: "ok",
        series,
        score,
        via: series.matchVia || "score",
      };
    }
  }

  const key = tmdbKey(env);
  if (!key) return { status: "error" };

  const variants = tmdbVariants(title, hint);
  let hadError = false;
  // Algún candidato dio 404: el negativo del título dura lo mismo que el suyo.
  let hadNotFound = false;

  for (const v of variants) {
    const results = await tmdbSearchTv(v.query, "en-US", key);
    if (results === null) {
      hadError = true;
      continue;
    }
    if (!results.length) continue;

    // La pista de slug se puntúa contra sí misma: es un título, no una
    // traducción del visible (si no, "yunchus-vengeance" nunca casaría).
    const against = v.kind === "hint" ? v.query : title;
    const scoreNames =
      v.kind === "hint" ? tmdbScoreHint : tmdbScoreNames;

    const ranked = results.slice(0, 10).map((r: any, idx: number) => ({
      r,
      idx,
      score: scoreNames(
        [String(r?.name || ""), String(r?.original_name || "")],
        against
      ),
      year: String(r?.first_air_date || "").slice(0, 4),
    }));
    ranked.sort((a, b) => {
      const ay = year && a.year === year ? 1 : 0;
      const by = year && b.year === year ? 1 : 0;
      if (by !== ay) return by - ay;
      if (b.score !== a.score) return b.score - a.score;
      return a.idx - b.idx;
    });

    // La pista de slug es una suposición NUESTRA, no del buscador: solo se
    // acepta sobre fichas del país del addon (la pista "the-substitute" no
    // puede acabar en un show de bromas USA).
    const pool =
      v.kind === "hint" ? ranked.filter((x) => isDoramaResult(x.r)) : ranked;
    if (!pool.length) continue;

    const scored = pool.filter((x) => x.score >= TMDB_SCORE_MIN);
    const direct = scored.length > 0;
    // Resultado (casi) único de una consulta distintiva: TMDB ya decidió.
    const few =
      !direct &&
      v.kind === "title" &&
      ranked.length <= 2 &&
      titleTokens(v.query).length >= 2 &&
      isDoramaResult(ranked[0].r);
    let probes = direct
      ? scored.slice(0, 4)
      : few
      ? [ranked[0]]
      : pool.filter((x) => isDoramaResult(x.r)).slice(0, 4);
    if (!direct && !few && !probes.length) probes = pool.slice(0, 2);

    let best: { series: TmdbSeries; score: number; via: TmdbMatchVia } | null =
      null;
    let probeError = false;
    let settled = false;
    for (const cand of probes) {
      if (settled) break;
      const id = Number(cand.r?.id);
      if (!id) continue;
      const found = await tmdbSeriesLookup(id, env);
      // Ficha borrada en TMDB: no es un fallo, se prueba el siguiente.
      if (found.status === "not_found") {
        hadNotFound = true;
        continue;
      }
      // Con score basta el primero que exista; los demás eran su reserva.
      settled = direct;
      if (found.status === "error") {
        probeError = true;
        continue;
      }
      const series = found.series;
      // El número que se quitó del título tiene que ser una temporada real.
      if (v.season && series.seasonsCount && series.seasonsCount < v.season) {
        continue;
      }
      const names = [
        ...new Set(
          [...(series.names || []), cand.r?.name, cand.r?.original_name]
            .map((n) => String(n || "").trim())
            .filter(Boolean)
        ),
      ];
      const score = scoreNames(names, against);
      // El score del detalle manda (incluye el nombre es-ES); "single" solo
      // cuando la ficha está en otro idioma y el buscador ya había decidido.
      let via: TmdbMatchVia | null = null;
      if (score >= TMDB_SCORE_MIN) {
        via = v.kind === "hint" ? "slug" : "score";
      } else if (few) {
        via = "single";
      }
      if (!via) continue;
      if (!best || score > best.score) {
        best = { series: { ...series, names }, score, via };
      }
      if (score === 1) break;
    }

    if (best) {
      const stored: TmdbSeries = {
        ...best.series,
        matchScore: Number(best.score.toFixed(3)),
        matchTitle: titleKey(title),
        matchVia: best.via,
      };
      if (kv) {
        for (const ck of keys) await cacheSet(ck, stored, TTL_SERIES, kv);
      }
      return {
        status: "ok",
        series: stored,
        score: best.score,
        via: best.via,
      };
    }
    if (probeError) hadError = true;
  }

  if (hadError) return { status: "error" };
  // Solo la clave del título exacto: que falle "X: sub1" no dice nada de "X"
  // ni de "X: sub2".
  if (kv && keys.length) {
    const ttl = hadNotFound ? TTL_NOT_FOUND : TTL_MISSING;
    await cacheSet(keys[0], { missing: true }, ttl, kv);
  }
  return { status: "missing" };
}

/** Compatibilidad con los llamadores existentes: ficha o null. */
export async function tmdbFindByTitle(
  title: string,
  year: string | undefined,
  env: Env,
  hint?: string
): Promise<TmdbSeries | null> {
  const r = await tmdbLookupByTitle(title, year, env, hint);
  return r.status === "ok" ? r.series : null;
}

/** Peek en KV sin red: ficha ya resuelta por título, o "missing" si una
 *  búsqueda anterior no encontró nada (no gasta presupuesto de red). */
export async function tmdbCachedByTitle(
  title: string,
  year: string | undefined,
  env: Env
): Promise<TmdbSeries | null | "missing"> {
  const kv = env?.STREAM_CACHE;
  if (!kv) return null;
  for (const [i, ck] of findKeys(title, year).entries()) {
    const cached = (await cacheGet(ck, kv)) as
      | (TmdbSeries & { missing?: boolean })
      | null;
    if (!cached) continue;
    if (cached.missing) {
      if (i > 0) continue;
      return "missing";
    }
    const series = cachedForTitle(cached, title);
    if (!tmdbMatchAccepted(series, series.matchScore || 0)) return null;
    return series;
  }
  return null;
}

/** Detalle TV completo (incluye seasons[]) en es-ES. Cache 7 días. */
