import { cleanTitle, decodeEntities } from "../lib/html";
import { dooplayEpisodeList } from "./dooplay/parser";
import { SourceBase, SourceCard, SourceEpisode } from "./base";

const DEXPRESS_BASE = "https://doramaexpress.com";

/** DoramaExpress (WordPress/DooPlay): series en /serie/<slug>/, episodios en
 *  /episodio/<slug>-SxE/. Las pestañas del reproductor no son siempre DooPlay
 *  estándar, así que además de los iframes se escanean las URLs escapadas de los
 *  scripts; solo se aceptan hosts de familias de vídeo conocidas. */
const HOST_FAMILY_RE =
  /(earnvid|morencius|filemoon|bysevepoin|playmogo|ok[.]ru|odnoklassniki|abyss|dood|lulu|uqload|streamwish|mixdrop|savefiles|streamhls)/i;

class DoramaExpressSource extends SourceBase {
  readonly prefix = "dexpress";
  readonly label = "DoramaExpress";
  readonly catalogId = "doramaexpress";
  readonly siteUrl = DEXPRESS_BASE;

  protected buildPageUrl(epSlug: string): string {
    return `${DEXPRESS_BASE}/episodio/${epSlug}/`;
  }

  protected buildSeriesPageUrl(slug: string): string {
    return `${DEXPRESS_BASE}/serie/${slug}/`;
  }

  protected buildSearchUrl(q: string): string {
    return `${DEXPRESS_BASE}/?s=${encodeURIComponent(q)}`;
  }

  protected buildListUrl(page: number): string {
    return page > 1 ? `${DEXPRESS_BASE}/serie/page/${page}/` : `${DEXPRESS_BASE}/serie/`;
  }

  protected parseCards(html: string): SourceCard[] {
    const out: SourceCard[] = [];
    const seen = new Set<string>();
    const re = /<a\b[^>]*href=["'](?:https?:\/\/doramaexpress\.com)?\/serie\/([a-z0-9-]+)\/?["'][^>]*>([\s\S]{0,1600}?)<\/a>/gi;
    for (const m of html.matchAll(re)) {
      const slug = m[1];
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      const block = m[0];
      const name =
        cleanTitle(
          block.match(/title=["']([^"']+)["']/i)?.[1] ||
            block.match(/alt=["']([^"']+)["']/i)?.[1] ||
            block.replace(/<[^>]+>/g, " ")
        ) || slug.replace(/-/g, " ");
      const rawPoster = block.match(/(?:data-src|data-original|src)=["']([^"']+)["']/i)?.[1] || "";
      const poster = rawPoster.startsWith("//")
        ? `https:${rawPoster}`
        : rawPoster.startsWith("/")
          ? `${DEXPRESS_BASE}${rawPoster}`
          : rawPoster;
      out.push({ slug, name, poster, type: "series" });
    }
    return out.slice(0, 100);
  }

  protected filterCards(cards: SourceCard[]): SourceCard[] {
    return cards.filter((card) => card.type !== "movie");
  }

  protected listEpisodes(data: string | unknown): SourceEpisode[] {
    if (typeof data !== "string") return [];
    return dooplayEpisodeList(data, "episodio").map((ep) => ({ slug: ep.slug, s: ep.s, e: ep.e }));
  }

  protected async extractEmbeds(html: string): Promise<string[]> {
    const found = new Set<string>();
    const add = (raw: string) => {
      const value = decodeEntities((raw || "").trim()).replace(/\\\//g, "/");
      if (!value) return;
      const url = value.startsWith("//") ? `https:${value}` : value;
      if (!/^https?:\/\//i.test(url)) return;
      try {
        const parsed = new URL(url);
        if (parsed.hostname === "doramaexpress.com" || parsed.hostname.endsWith(".doramaexpress.com")) return;
        if (!HOST_FAMILY_RE.test(parsed.hostname)) return;
        if (/\.(?:png|jpe?g|webp|gif|css|js)(?:$|\?)/i.test(parsed.pathname)) return;
        found.add(parsed.toString());
      } catch {
        // URL mal formada: se ignora.
      }
    };

    for (const m of html.matchAll(/<(?:iframe|a|div|li|button)\b[^>]*(?:src|data-src|data-url|data-link|href)=["']([^"']+)["'][^>]*>/gi)) {
      if (/iframe|player|server|host|tab|option/i.test(m[0])) add(m[1]);
    }
    for (const m of html.matchAll(/data-player=["']([^"']+)["']/gi)) add(m[1]);
    const normalized = html.replace(/\\\//g, "/");
    for (const m of normalized.matchAll(/https?:\/\/[^"'\s<>]+/gi)) add(m[0]);
    return [...found];
  }
}

export const doramaExpressSource = new DoramaExpressSource();
