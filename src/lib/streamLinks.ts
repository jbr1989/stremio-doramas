import type { StreamLink, StreamObject } from "./types";
import { bingeGroupOf } from "./streams";
import { isDoodHost } from "../../shared/stream-hosts";

/** Media final por forma de URL (paso 4 del fan-out, services/streams.ts).
 *  Es media final si: (a) la ruta acaba en .m3u8/.mp4/.mpd; (b) es un host de
 *  relay conocido sin extensión (pandrama /hls/); (c) cuelga del relay Deno,
 *  que solo recibe URLs ya resueltas por la fuente. Todo lo demás es un embed
 *  que el paso común intenta extraer. */
const MEDIA_EXT_RE = /\.(?:m3u8|mp4|mpd)(?:[?#]|$)/i;
const KNOWN_RELAY_RE = /^https?:\/\/(?:www\.)?pandrama\.(?:vip|tv)\/hls\//i;

export function isFinalMediaUrl(url: string, denoBase: string): boolean {
  // La extensión se mira solo en el path: un embed con `?src=….m3u8` no es media.
  let path = url;
  try {
    path = new URL(url).pathname;
  } catch {
    /* URL no parseable: se evalúa tal cual */
  }
  if (MEDIA_EXT_RE.test(path) || KNOWN_RELAY_RE.test(url)) return true;
  return !!denoBase && url.startsWith(`${denoBase}/`);
}

/** Identidad de dedupe de un embed: host + código cuando la URL tiene forma
 *  de embed (/e/, /embed/, /videoembed/, /v/, /d/, /f/ + código). La familia
 *  Dood se unifica en "dood" porque sus alias comparten código. Sin código:
 *  la URL exacta. */
export function embedIdentity(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  const m = u.pathname.match(/^\/(?:e|embed|videoembed|v|d|f)\/([A-Za-z0-9_-]+)/);
  if (!m) return url;
  const host = isDoodHost(u.hostname) ? "dood" : u.hostname.toLowerCase();
  return `${host}/${m[1]}`;
}

/** Subtítulos en formato Stremio ({id,url,lang}). */
export type StreamSubtitles = { id: string; url: string; lang: string }[];

/** Subtítulos de una fuente, validados: url y lang strings, lista no vacía. */
export function sanitizeSubtitles(raw: unknown): StreamLink["subtitles"] {
  if (!Array.isArray(raw)) return undefined;
  const out: NonNullable<StreamLink["subtitles"]> = [];
  for (const s of raw as any[]) {
    if (!s || typeof s.url !== "string" || !s.url || typeof s.lang !== "string") continue;
    out.push({ url: s.url, lang: s.lang, ...(typeof s.id === "string" && s.id ? { id: s.id } : {}) });
  }
  return out.length ? out : undefined;
}

/** Subtítulos del enlace en formato Stremio; sin id se genera uno. Sin
 *  subtítulos devuelve undefined (el stream no lleva la clave). */
export function stremioSubtitles(link: StreamLink): StreamSubtitles | undefined {
  const subs = link.subtitles ?? [];
  if (!subs.length) return undefined;
  return subs.map((s, i) => ({
    id: s.id || `${link.source}-${s.lang}-${i}`,
    url: s.url,
    lang: s.lang,
  }));
}

export interface DedupedLink {
  kind: "media" | "embed";
  /** Primer enlace de esta identidad (su source es la primera fuente). */
  link: StreamLink;
  /** Todas las fuentes que devolvieron esta identidad. */
  sources: string[];
}

/** Dedupe entre fuentes ANTES de extraer. Orden = primera aparición. */
export function dedupeLinks(
  groups: { links: StreamLink[] }[],
  denoBase: string
): DedupedLink[] {
  const out: DedupedLink[] = [];
  const byKey = new Map<string, DedupedLink>();
  for (const { links } of groups) {
    for (const l of links) {
      if (!l?.url) continue;
      const kind = isFinalMediaUrl(l.url, denoBase) ? "media" : "embed";
      const key = `${kind}|${kind === "media" ? l.url : embedIdentity(l.url)}`;
      const hit = byKey.get(key);
      if (hit) {
        if (!hit.sources.includes(l.source)) hit.sources.push(l.source);
        if (!hit.link.server && l.server) hit.link.server = l.server;
        if (!hit.link.subtitles?.length && l.subtitles?.length)
          hit.link.subtitles = l.subtitles;
        continue;
      }
      const entry: DedupedLink = {
        kind,
        link: {
          source: l.source,
          url: l.url,
          ...(l.server ? { server: l.server } : {}),
          ...(l.subtitles?.length ? { subtitles: l.subtitles } : {}),
        },
        sources: [l.source],
      };
      byKey.set(key, entry);
      out.push(entry);
    }
  }
  return out;
}

/** StreamObject de media final. Los enlaces HLS/DASH/MP4 de las fuentes ya
 *  vienen resueltos (y relayados si hace falta); aquí solo se etiquetan. */
export function finalMediaObject(
  url: string,
  label: string,
  prefix: string,
  epSlug: string,
  subtitles?: StreamSubtitles
): StreamObject {
  const hls = /\.m3u8/i.test(url) || /\/hls\?/.test(url);
  const dash = !hls && /\.mpd/i.test(url);
  const kind = hls ? "hls" : dash ? "dash" : "mp4";
  const ext = hls ? "m3u8" : dash ? "mpd" : "mp4";
  return {
    url,
    name: `${label} ${kind.toUpperCase()}`,
    title: `▶ ${label}`,
    behaviorHints: {
      notWebReady: dash,
      filename: `${epSlug}.${ext}`,
      bingeGroup: bingeGroupOf(prefix, kind),
    },
    ...(subtitles ? { subtitles } : {}),
  };
}
