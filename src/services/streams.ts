import { Env, SourceStreamStatus, StreamLink, StreamObject } from "../lib/types";
import { makeStreamDeduper, mapLimit, bingeGroupOf } from "../lib/streams";
import { relayBaseFromEnv, hostFromEmbed } from "../lib/hosts";
import { resolveEmbed, type EmbedResult } from "../lib/extractors";
import {
  dedupeLinks,
  finalMediaObject,
  sanitizeSubtitles,
  stremioSubtitles,
  type DedupedLink,
} from "../lib/streamLinks";
import { SOURCES, sourceByPrefix } from "../registry";
import type { SourceDef } from "../sources/types";
import {
  parseSeasonEpisode,
  resolveIdentity,
} from "../lib/identity/seriesIdentity";
import { resolveEpisodeIds } from "../lib/identity/seriesMatch";
import { normTitle } from "../lib/titleMatch";

// Fan-out de streams: identidad canónica → resolución por fuente (enlaces) →
// paso común (dedupe, extracción de embeds, StreamObjects).

/** Tope de la recogida de enlaces (todas las fuentes en paralelo). La fase de
 *  identidad ya gasta hasta 8-10 s: una fuente colgada no puede comerse la
 *  respuesta. */
const FANOUT_BUDGET_MS = 18000;
/** Presupuesto del paso común (extracción de embeds únicos). */
const EXTRACT_BUDGET_MS = 8000;
/** Techo por embed: uno lento no se come el presupuesto de los demás. */
const EMBED_BUDGET_MS = 6000;
/** Fin de respuesta medido desde el inicio de getStreams (el Worker corta a 30 s). */
const DEADLINE_MS = 29000;
/** Mínimo del paso común aunque la recogida se haya comido el margen. */
const EXTRACT_MIN_MS = 1500;

/** Resuelve con `null` si la promesa no termina a tiempo (el cliente la ve
 *  como "⚠️ Error o timeout" en las filas del final). */
function withBudget<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p,
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), ms);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export async function getStreams(rawId: string, env: Env) {
  const startedAt = Date.now();
  // Identidad canónica de la serie (tt/tmdb + nombres ES y original). Es el
  // pivote del fan-out: cada fuente busca la serie con SU buscador usando
  // esos nombres, en vez de reutilizar el slug de origen.
  const identity = await resolveIdentity(rawId, env);
  const sxe = parseSeasonEpisode(rawId);

  // Slug canónico compartido: fallback para las fuentes que no resuelvan
  // (la tabla registry soporta toEpSlug async, p.ej. pandrama vía KV). Es
  // también el filename de los streams extraídos.
  const def = sourceByPrefix(rawId.split(":")[0]);
  let epSlug = "";
  if (def) {
    epSlug = (await def.toEpSlug(rawId, env)) || "";
  } else if (identity) {
    // Id sin fuente (tt/tmdb): mismo fallback de slug que los ids de fuente,
    // usando el primer nombre que produzca un slug ASCII válido.
    for (const name of identity.names) {
      const slug = normTitle(name).replace(/\s+/g, "-");
      if (slug) {
        epSlug = `${slug}-${sxe.s}x${sxe.e}`;
        break;
      }
    }
  }

  // Resolución por fuente ANTES del fan-out; la de origen se salta porque su
  // id ya es el correcto. Presupuesto y concurrencia dentro de seriesMatch.
  const originPrefix = rawId.split(":")[0];
  const resolved = identity
    ? await resolveEpisodeIds(
        identity,
        sxe,
        env,
        new Set([originPrefix]),
        // Con slug canónico de respaldo hay segunda oportunidad en el fan-out;
        // sin él se da algo más de presupuesto a la resolución.
        epSlug ? 8000 : 10000
      )
    : new Map<string, string>();

  // Cada tarea conserva su fuente: sin esa atribución no se puede decir qué
  // sitio devolvió cero (el fan-out sigue siendo a TODAS las fuentes).
  const tasks: { src: SourceDef; p: Promise<StreamLink[]> }[] = [];

  for (const s of SOURCES) {
    let id = "";
    if (rawId.startsWith(`${s.prefix}:`)) id = rawId;
    else if (resolved.get(s.prefix)) id = resolved.get(s.prefix)!;
    else if (epSlug) id = s.buildId(epSlug);
    if (!id) continue;
    tasks.push({ src: s, p: s.getStreams(id, env) });
  }

  const results = await Promise.allSettled(
    tasks.map((t) => withBudget(t.p, FANOUT_BUDGET_MS))
  );
  const groups: { links: StreamLink[] }[] = [];
  const sources: SourceStreamStatus[] = [];

  results.forEach((res, i) => {
    const { src } = tasks[i];
    const raw =
      res.status === "fulfilled" && Array.isArray(res.value) ? res.value : [];
    // Solo {source,url,server,subtitles}: la fuente no puede colar más campos hasta Stremio.
    const links: StreamLink[] = raw
      .filter((l) => l && typeof l.url === "string" && l.url !== "")
      .map((l) => {
        const subtitles = sanitizeSubtitles(l.subtitles);
        return {
          source: src.prefix,
          url: l.url,
          ...(typeof l.server === "string" && l.server ? { server: l.server } : {}),
          ...(subtitles ? { subtitles } : {}),
        };
      });
    groups.push({ links });
    sources.push({
      prefix: src.prefix,
      label: src.label,
      siteUrl: src.siteUrl,
      count: links.length,
      ok: res.status === "fulfilled" && res.value != null,
    });
  });

  // Presupuesto propio del paso común, recortado al margen que deja la recogida.
  const budgetMs = Math.max(
    EXTRACT_MIN_MS,
    Math.min(EXTRACT_BUDGET_MS, DEADLINE_MS - (Date.now() - startedAt))
  );
  const streams = await resolveStreamLinks(groups, {
    env,
    epSlug,
    budgetMs,
  });

  return { streams, sources };
}

/** Paso común: enlaces de todas las fuentes → StreamObject de Stremio.
 *
 *  1. Dedupe entre fuentes (lib/streamLinks.ts): un embed idéntico de dos
 *     fuentes se procesa UNA vez; gana la primera fuente para name/bingeGroup.
 *  2. Clasificación por forma de URL (isFinalMediaUrl): .m3u8/.mp4/.mpd, host
 *     de relay conocido o relay Deno ⇒ media final → StreamObject directo
 *     (sin extracción). Cualquier otra cosa ⇒ embed.
 *  3. Embeds únicos → resolveEmbed una vez, mapLimit 2, try/catch por embed
 *     y techo por embed; el conjunto va bajo budgetMs.
 *  4. direct ⇒ url; external ⇒ externalUrl. name/label/bingeGroup de la fuente
 *     (SOURCES por prefijo); filename = epSlug canónico de la petición. */
export async function resolveStreamLinks(
  groups: { links: StreamLink[] }[],
  ctx: { env: Env; epSlug: string; budgetMs: number }
): Promise<StreamObject[]> {
  // Sin relay activo la base es "": los embeds salen como externalUrl.
  const denoBase = relayBaseFromEnv(ctx.env);
  const epSlug = ctx.epSlug || "episode";
  const entries = dedupeLinks(groups, denoBase);
  const embeds = entries.filter((e) => e.kind === "embed");
  const resolved: (EmbedResult[] | undefined)[] = new Array(embeds.length);

  const work = mapLimit(
    embeds.map((_, i) => i),
    2,
    async (i) => {
      try {
        const out = await withBudget(
          resolveEmbed({ embed: embeds[i].link.url, denoBase, env: ctx.env }),
          EMBED_BUDGET_MS
        );
        // Embed que no termina a tiempo: se ofrece como enlace externo.
        resolved[i] = out ?? [{ kind: "external" }];
      } catch (e) {
        // Un embed que lanza NO tumba la respuesta: se ofrece como externo,
        // igual que un timeout.
        console.log(`[streams] resolve falló para ${embeds[i].link.url}: ${e}`);
        resolved[i] = [{ kind: "external" }];
      }
    }
  );
  // mapLimit no rechaza: cada worker captura sus errores arriba.
  await withBudget(work, ctx.budgetMs);

  const { add, streams } = makeStreamDeduper();
  let embedIdx = 0;
  for (const e of entries) {
    const def = SOURCES.find((s) => s.prefix === e.link.source);
    const label = def?.label ?? e.link.source;
    try {
      if (e.kind === "media") {
        add(
          finalMediaObject(
            e.link.url,
            label,
            e.link.source,
            epSlug,
            stremioSubtitles(e.link)
          )
        );
        continue;
      }
      const i = embedIdx++;
      for (const r of resolved[i] ?? []) {
        add(embedObject(r, e, label, def?.serverHintOf, epSlug));
      }
    } catch (err) {
      // Entrada malformada: se omite solo ella, el resto sigue.
      console.log(`[streams] construcción falló para ${e.link.url}: ${err}`);
      if (e.kind === "embed") {
        add({ externalUrl: e.link.url, name: `${label} 🌐`, title: `🌐 ${e.link.source} — ${label}` });
      }
    }
  }
  return streams;
}

/** StreamObject de un resultado de resolveEmbed. */
function embedObject(
  r: EmbedResult,
  e: DedupedLink,
  label: string,
  serverHintOf: ((embed: string) => string | undefined) | undefined,
  epSlug: string
): StreamObject {
  if (r.kind === "direct") {
    const subtitles = stremioSubtitles(e.link);
    return {
      url: r.url,
      name: `${label} ${r.ext === "m3u8" ? "HLS" : "MP4"}`,
      title: `▶ ${r.family} — ${label}`,
      behaviorHints: {
        notWebReady: false,
        filename: `${epSlug}.${r.ext}`,
        bingeGroup: bingeGroupOf(e.link.source, r.family),
      },
      ...(subtitles ? { subtitles } : {}),
    };
  }
  return {
    externalUrl: e.link.url,
    name: `${label} 🌐`,
    title: `🌐 ${e.link.server || hostFromEmbed(e.link.url, serverHintOf?.(e.link.url))} — ${label}`,
  };
}

/** Filas informativas del final de la lista de streams: una por fuente
 *  consultada que no devolvió ni un stream.
 *
 *  Stremio exige una fuente válida en cada stream (stremio-core deserializa
 *  StreamSource con un enum untagged: url / externalUrl / infoHash / ytId):
 *  un objeto sin ninguna de ellas invalida la lista ENTERA, así que la fila
 *  lleva `externalUrl` a la web del sitio. Solo `title`, nunca también
 *  `description`: son alias serde y un objeto con ambos también rompe el
 *  parseo (ver CLAUDE.md). */
export function sourceRows(sources: SourceStreamStatus[]) {
  return sources
    .filter((s) => s.count === 0)
    .map((s) => ({
      name: s.label,
      title: s.ok ? "❌ No devuelve nada" : "⚠️ Error o timeout",
      externalUrl: s.siteUrl,
    }));
}
