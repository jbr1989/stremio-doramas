import { Env } from "./lib/types";
import { cleanTitle } from "./lib/utils";
import { genreSlug, masterGenreLabels } from "./genres";
import { dlatSource, dplaySource } from "./sources/doramas";
import { kplaySource } from "./sources/kdramasplay";
import { yandiSource } from "./sources/yandispoiler";
import { doramasflixSource } from "./sources/doramasflix";
import { tudoramaSource } from "./sources/tudorama";
import { pandramaSource } from "./sources/pandrama";
import { doramaYtSource } from "./sources/doramasyt";
import { doramaSubSource } from "./sources/doramasub";
import { kisskhSource } from "./sources/kisskh";
import { oneTouchSource } from "./sources/onetouchtv";
import { kissAsiaSource } from "./sources/kissasia";
import { kisskhOrgSource } from "./sources/kisskhorg";
import { kisskhClubSource } from "./sources/kisskhclub";
import { goplaySource } from "./sources/goplay";

// ─── Catálogo consolidado "Todos los Doramas" ───────────────────────────────
// Orquesta los catálogos ya existentes en paralelo, fusiona, y de-duplica por
// título normalizado. Es la "opción A" (página espejo): el skip del catálogo
// se traduce en páginas de cada fuente. No hace scraping nuevo — solo
// orquesta las getXCatalog que ya aceptan {search}/{skip}/{genre}.
//
// El id ganador de cada título determina desde qué sitio se saca la /meta
// (poster/descripción); los streams salen igual por el fan-out de getStreams
// (slugmap + epmap), que es independiente del id elegido.

// Stremio avanza skip de 100 en 100 al paginar un catálogo, y toda página
// consolidada devuelve como máximo esto: antes devolvía la unión entera de
// las fuentes (~400 ítems) aunque el cliente solo mostrara la primera centena.
const PAGE_SIZE = 100;

// Ítems de más que se piden a cada fuente para absorber duplicados: un título
// repetido consume hueco del round-robin sin aportar resultado, y sin colchón
// la página saldría corta.
const DEDUP_SLACK = 10;

// Tope duro de páginas upstream por fuente y petición: la ventana normal son
// ~17 ítems (1 página), "Solo <fuente>" pide 100 (5 páginas con la más chica).
const MAX_PAGES = 6;

type SourceSpec = {
  name: string;
  /** Etiqueta del filtro directo "Solo <label>" (dropdown del consolidado). */
  label: string;
  /** Tamaño de página upstream de la fuente (el que su getXCatalog usa
   * internamente para convertir skip → página). */
  page: number;
  fetch: (
    extra: Record<string, string>,
    env?: Env
  ) => Promise<{ metas?: any[] }>;
};

// Orden = prioridad de fusión: el primer hit de un título gana. dflix
// primero (GraphQL, estructura estable); pandrama al final (su orden
// "views_day" cambia a diario, aporta variedad al final de la lista).
const SOURCES: SourceSpec[] = [
  { name: "dflix", label: "Doramasflix", page: 20, fetch: (e) => doramasflixSource.getCatalog(e) },
  { name: "dlat", label: "Doramas Latino", page: 45, fetch: (e, env) => dlatSource.getCatalog(e, env) },
  { name: "dplay", label: "Doramed Play", page: 45, fetch: (e, env) => dplaySource.getCatalog(e, env) },
  { name: "dyt", label: "DoramasYT", page: 24, fetch: (e, env) => doramaYtSource.getCatalog(e, env) },
  { name: "dsub", label: "DoramaSub", page: 24, fetch: (e, env) => doramaSubSource.getCatalog(e, env) },
  { name: "tudorama", label: "TuDorama", page: 24, fetch: (e, env) => tudoramaSource.getCatalog(e, env) },
  // Desactivadas de momento (2026-12-14): comentar/quitar en `registry.ts`
  // y aquí a la vez. Ver motivo en registry.ts.
  // { name: "kplay", label: "KDramas Play", page: 24, fetch: (e, env) => kplaySource.getCatalog(e, env) },
  { name: "yandi", label: "Yandispoiler", page: 24, fetch: (e, env) => yandiSource.getCatalog(e, env) },
  { name: "kisskh", label: "KissKH", page: 24, fetch: (e, env) => kisskhSource.getCatalog(e, env) },
  { name: "onetouch", label: "OneTouch TV", page: 30, fetch: (e, env) => oneTouchSource.getCatalog(e, env) },
  // { name: "kissasia", label: "KissAsia", page: 24, fetch: (e, env) => kissAsiaSource.getCatalog(e, env) },
  { name: "korg", label: "KissKH.org", page: 24, fetch: (e, env) => kisskhOrgSource.getCatalog(e, env) },
  { name: "kclub", label: "KissKH.club", page: 24, fetch: (e, env) => kisskhClubSource.getCatalog(e, env) },
  // GoPlay al final: su jar de cookies es manual (secret GOPLAY_COOKIES) —
  // si no está donada, su getCatalog devuelve vacío en segundos.
  // { name: "gplay", label: "GoPlay", page: 24, fetch: (e, env) => goplaySource.getCatalog(e, env) },
  { name: "pandrama", label: "Pandrama", page: 48, fetch: (e, env) => pandramaSource.getCatalog(e, env) },
];

/** Prefijo del pseudo-género que filtra por fuente. "Solo " deja claro que no
 * es un género upstream y evita colisiones ("Pandrama" vs "Drama"). */
const SOURCE_FILTER_PREFIX = "Solo ";

/** Opciones del dropdown del consolidado: primero los géneros maestros
 * (filtro transversal, cada fuente recibe su propio slug) y después un
 * "Solo <fuente>" por sitio, para navegar una fuente concreta sin filas
 * extra en el board de Stremio. */
export function allDoramasGenreOptions(): string[] {
  return [
    ...masterGenreLabels(),
    ...SOURCES.map((s) => SOURCE_FILTER_PREFIX + s.label),
  ];
}

/** Fuente que pide un valor "Solo <label>", o undefined si el valor es un
 * género maestro (o cualquier otra cosa). */
function sourceForGenre(genre: string): SourceSpec | undefined {
  if (!genre.startsWith(SOURCE_FILTER_PREFIX)) return undefined;
  const label = genre.slice(SOURCE_FILTER_PREFIX.length).trim().toLowerCase();
  return SOURCES.find((s) => s.label.toLowerCase() === label);
}

/** Metas utilizables de una respuesta de fuente (sin id o nombre no sirven). */
function validMetas(res: { metas?: any[] } | null | undefined): any[] {
  return (res?.metas || []).filter((m) => m?.id && m?.name);
}

/** Clave de dedup: cleanTitle ya limpia "Ver", "subtitulado", colas del tema;
 * aquí se baja a minúsculas sin acentos ni puntuación. Los ids de dedup NO
 * se usan (cada fuente nombra con slugs propios — la inversión del slugmap). */
function normKey(name: string): string {
  return cleanTitle(name)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

/** Ítems [from, to) del flujo local de una fuente. Traduce el tramo a las
 * páginas upstream de ese sitio (pagina de 20 a 48) y recorta exacto, así el
 * round-robin global puede pedir a cada fuente su ventana sin depender de que
 * todas compartan tamaño de página. */
async function fetchSourceSlice(
  src: SourceSpec,
  from: number,
  to: number,
  genre: string | undefined,
  env?: Env
): Promise<any[]> {
  if (to <= from) return [];
  const firstPage = Math.floor(from / src.page) + 1;
  const lastPage = Math.min(
    Math.floor((to - 1) / src.page) + 1,
    firstPage + MAX_PAGES - 1
  );
  const list: any[] = [];
  for (let p = firstPage; p <= lastPage; p++) {
    const perExtra: Record<string, string> = {
      skip: String((p - 1) * src.page),
    };
    if (genre) perExtra.genre = genre;
    try {
      list.push(...validMetas(await src.fetch(perExtra, env)));
    } catch (e) {
      // Fallo de una página ≠ catálogo muerto: se corta ahí y se sirve lo que
      // haya (el resto de fuentes sigue aportando).
      console.log(`[alldoramas] fuente ${src.name} falló (página ${p}): ${e}`);
      break;
    }
  }
  const base = (firstPage - 1) * src.page;
  return list.slice(Math.max(0, from - base), Math.max(0, to - base));
}

/** Fusión intercalada (round-robin): en cada ronda entra un ítem de cada
 * fuente, primer hit gana, con dedupe por título y techo de `limit`. Un
 * duplicado solo aporta su póster si el ganador viene sin él. */
function mergeRoundRobin(lists: any[][], limit: number): any[] {
  const seen = new Map<string, any>();
  const out: any[] = [];
  const maxLen = lists.reduce((n, l) => Math.max(n, l.length), 0);
  for (let i = 0; i < maxLen && out.length < limit; i++) {
    for (const list of lists) {
      const meta = list[i];
      if (!meta) continue;
      const key = normKey(meta.name);
      if (!key) continue;
      const winner = seen.get(key);
      if (winner) {
        if (!winner.poster && meta.poster) winner.poster = meta.poster;
        continue;
      }
      seen.set(key, meta);
      out.push(meta);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export async function getAllAlldoramasCatalog(
  extra: Record<string, string>,
  env?: Env
) {
  const q = (extra.search || "").trim();
  const skip = Math.max(0, parseInt(extra.skip || "0", 10) || 0);
  // El dropdown del consolidado también ofrece "Solo <fuente>": ese valor no
  // es un género, es un filtro directo a una sola fuente.
  const only = extra.genre ? sourceForGenre(extra.genre) : undefined;

  // 1) Navegación por fuente: sin fan-out. Si el cliente manda búsqueda junto
  //    al filtro, se respeta la fuente elegida.
  if (only) {
    if (q) {
      try {
        return {
          metas: mergeRoundRobin(
            [validMetas(await only.fetch({ search: q }, env))],
            PAGE_SIZE
          ),
        };
      } catch (e) {
        console.log(`[alldoramas] fuente ${only.name} falló (búsqueda "${q}"): ${e}`);
        return { metas: [] };
      }
    }
    const sliceList = await fetchSourceSlice(
      only,
      skip,
      skip + PAGE_SIZE,
      undefined,
      env
    );
    return { metas: mergeRoundRobin([sliceList], PAGE_SIZE) };
  }

  // 2) Búsqueda: {search} plano para todas (ninguna fuente pagina el search
  //    igual, y Stremio no pagina la búsqueda en pasos de 100).
  if (q) {
    const lists = await Promise.all(
      SOURCES.map(async (src) => {
        try {
          return validMetas(await src.fetch({ search: q }, env));
        } catch (e) {
          console.log(`[alldoramas] fuente ${src.name} falló (búsqueda "${q}"): ${e}`);
          return [];
        }
      })
    );
    return { metas: mergeRoundRobin(lists, PAGE_SIZE) };
  }

  // 3) Directorio (todo el catálogo o un género maestro). El flujo mezclado es
  //    round-robin, así que el ítem global G sale de la fuente G % N en su
  //    posición local floor(G / N): la página [skip, skip+100) se traduce a
  //    una ventana de ~7 ítems por fuente, no a "su página N". Eso es lo que
  //    evita perder el contenido de cada fuente entre páginas consolidadas.
  //    Género: se omiten las fuentes que no lo soportan (su archivo no
  //    existe) y solo las que sí participan reparten el round-robin.
  const active = extra.genre
    ? SOURCES.filter((src) => !!genreSlug(src.name, extra.genre))
    : SOURCES;
  const n = active.length;
  if (!n) return { metas: [] };

  const lists = await Promise.all(
    active.map((src, i) => {
      const from = Math.max(0, Math.ceil((skip - i) / n));
      const to = Math.ceil((skip + PAGE_SIZE - i) / n) + DEDUP_SLACK;
      return fetchSourceSlice(src, from, to, extra.genre, env);
    })
  );
  return { metas: mergeRoundRobin(lists, PAGE_SIZE) };
}
