import { Env } from "./types";
import { cacheGet, cacheSet } from "./cache";
import { SERIES_SCORE_MIN, scoreTokens, searchVariants, titleTokens } from "./titleMatch";

// Re-export: los adapters y la capa IMDb importan searchVariants de aquí desde
// antes de unificar el matching en titleMatch.ts.
export { searchVariants };

/**
 * Baja la página del episodio; si viene vacía, resuelve el slug real vía
 * slugmap y reintenta una vez. Lo usan las fuentes HTML con rescate
 * (dlat/dplay, kplay, yandi, tudo, dyt, dsub) desde su fetchEpisodePage.
 * Antes: bloque de rescate copiado dentro del esqueleto de getStreams de
 * cada fuente; se sacó de SourceBase porque NO es universal (kisskh/
 * pandrama/doramasflix no bajan una página de episodio).
 */
export async function fetchWithSlugRescue(
  urlFor: (slug: string) => string,
  slug: string,
  env: Env,
  fetcher: (url: string, env: Env) => Promise<string>,
  resolve: (slug: string, env: Env) => Promise<string | null>,
  tag: string
): Promise<string> {
  let html = await fetcher(urlFor(slug), env);
  if (html) return html;
  const resolved = await resolve(slug, env);
  if (resolved && resolved !== slug) {
    console.log(`[${tag}] slug resuelto: ${slug} → ${resolved}`);
    return fetcher(urlFor(resolved), env);
  }
  return html;
}

// ─── slug mapping entre sitios ──────────────────────────────────────────────
//
// El fan-out de getStreams (src/services/streams.ts) reutiliza el epSlug del sitio origen en
// los demás sitios, pero cada DooPlay nombra sus episodios con su propio slug.
// Cuando a un sitio le da 404, este módulo resuelve el slug correcto:
//   buscar la serie por título en el sitio → raspar su lista de episodios →
//   devolver el epSlug del SxE pedido. Cachea el mapa completo de la serie en
//   KV (TTL 24h), así los episodios siguientes salen de 1 lectura de KV sin
//   fetches. Ausencia confirmada → cache negativa (1h): por serie si el sitio
//   no la tiene, por episodio si la tiene sin ese SxE. Timeouts, errores de
//   red y listas vacías o incompletas NO la escriben.
//
// Es genérico e inyectado (SiteAdapter) para evitar imports circulares: los
// adapters viven en kdramasplay.ts (kplay) y doramas.ts (dplay).

/** Avisa de un fallo parcial: el resultado sirve si trae lo pedido, pero su
 *  ausencia no prueba nada y no se cachea. */
type OnFail = (reason: unknown) => void;

interface SiteAdapter {
  /** id estable para las claves KV */
  site: string;
  /** buscar la serie por título; devuelve slugs de serie candidatos */
  searchSeries: (title: string, onFail: OnFail) => Promise<string[]>;
  /** raspar la página de serie; devuelve su lista de episodios */
  fetchEpisodes: (
    seriesSlug: string,
    onFail: OnFail
  ) => Promise<{ s: number; e: number; epSlug: string }[]>;
}

const EP_MAP_TTL = 24 * 3600; // 24 h
const EP_NEG_TTL = 3600; // 1 h
const RESOLVE_BUDGET_MS = 12000;

const TIMEOUT_SENTINEL = Symbol("timeout"); // resolución no terminó a tiempo
const ERROR_SENTINEL = Symbol("error"); // resolución terminó con error de red

function parseSxE(epSlug: string): { s: number; e: number } | null {
  const m = epSlug.match(/-(\d+)x(\d+)$/);
  return m ? { s: parseInt(m[1], 10), e: parseInt(m[2], 10) } : null;
}

function titleFromEpSlug(epSlug: string): string {
  return epSlug.replace(/-\d+x\d+$/, "").replace(/-/g, " ").trim();
}

export async function resolveEpisodeSlug(
  adapter: SiteAdapter,
  epSlug: string,
  env: Env
): Promise<string | null> {
  const kv = env.STREAM_CACHE;
  const sxe = parseSxE(epSlug);
  if (!sxe) return null;
  const sxEKey = `${sxe.s}x${sxe.e}`;
  const title = titleFromEpSlug(epSlug);
  const mapKey = `epmap:v1:${adapter.site}:${title}`;
  const negKey = `epmap:v1nx:${adapter.site}:${title}`;
  const epNegKey = `${negKey}:${sxEKey}`;

  if (kv) {
    const cached = (await cacheGet(mapKey, kv)) as
      | Record<string, string>
      | null;
    if (cached && cached[sxEKey]) return cached[sxEKey];
    const negs = await Promise.all([cacheGet(negKey, kv), cacheGet(epNegKey, kv)]);
    if (negs.some(Boolean)) return null;
  }

  const work = (async (): Promise<string | null | typeof ERROR_SENTINEL> => {
    const tokens = titleTokens(title);
    const failures: unknown[] = [];
    const onFail: OnFail = (reason) => failures.push(reason);
    const candidates = await adapter.searchSeries(title, onFail);
    let best: string | null = null;
    let bestScore = 0;
    for (const c of candidates) {
      const sc = scoreTokens(tokens, titleTokens(c));
      if (sc > bestScore) {
        bestScore = sc;
        best = c;
      }
    }
    if (!best || bestScore < SERIES_SCORE_MIN) {
      // Con alguna búsqueda fallida no se sabe si la serie está: es un error.
      if (failures.length > 0) throw failures[0];
      console.log(
        `[slugmap] ${adapter.site}: sin candidato para "${title}" (mejor=${bestScore.toFixed(2)})`
      );
      await cacheSet(negKey, true, EP_NEG_TTL, kv);
      return null;
    }
    failures.length = 0;
    const episodes = await adapter.fetchEpisodes(best, onFail);
    const map: Record<string, string> = {};
    for (const ep of episodes) map[`${ep.s}x${ep.e}`] = ep.epSlug;
    if (!map[sxEKey]) {
      console.log(
        `[slugmap] ${adapter.site}: serie "${best}" sin episodio ${sxEKey} (${episodes.length} eps)`
      );
      if (episodes.length > 0 && failures.length === 0)
        await cacheSet(epNegKey, true, EP_NEG_TTL, kv);
      return null;
    }
    if (Object.keys(map).length > 0)
      await cacheSet(mapKey, map, EP_MAP_TTL, kv);
    return map[sxEKey];
  })().catch((e) => {
    console.log(`[slugmap] ${adapter.site}: resolve falló — ${e}`);
    return ERROR_SENTINEL;
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const result = await Promise.race([
    work,
    new Promise<typeof TIMEOUT_SENTINEL>(
      (resolve) => (timer = setTimeout(() => resolve(TIMEOUT_SENTINEL), RESOLVE_BUDGET_MS))
    ),
  ]);
  if (timer) clearTimeout(timer);

  if (typeof result === "string") return result;
  // Timeout o error de red: NO cachea negativo (podría ser transitorio).
  return null;
}
