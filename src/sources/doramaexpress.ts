import { cleanTitle, decodeEntities } from "../lib/html";
import { dooplayEpisodeList } from "./dooplay/parser";
import { EmbedLink, SourceBase, SourceCard, SourceEpisode } from "./base";

const DEXPRESS_BASE = "https://doramaexpress.com";

/** DoramaExpress (WordPress/DooPlay): series en /serie/<slug>/, episodios en
 *  /episodio/<slug>-SxE/. El reproductor no es DooPlay estándar: cada servidor es
 *  un <button data-yan-act="pick-src" data-url data-name>. Solo se leen esos
 *  botones; el resto de la página lleva anuncios y enlaces ajenos. */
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

  protected async extractEmbeds(html: string, slug: string): Promise<EmbedLink[]> {
    const found = new Map<string, EmbedLink>();
    for (const [button] of html.matchAll(/<button\b[^>]*\bdata-yan-act=["']pick-src["'][^>]*>/gi)) {
      const attr = (name: string) =>
        decodeEntities(button.match(new RegExp(`\\s${name}=(["'])(.*?)\\1`, "i"))?.[2] ?? "").trim();
      const raw = attr("data-url");
      try {
        const url = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
        if (!/^https?:$/.test(url.protocol) || found.has(url.href)) continue;
        found.set(url.href, { url: url.href, server: attr("data-name") || undefined });
      } catch {
        // URL mal formada: se ignora solo ese servidor.
      }
    }
    if (!found.size) console.log(`[dexpress] sin botones de servidor en ${slug}: ¿ha cambiado el HTML?`);
    return [...found.values()];
  }
}

export const doramaExpressSource = new DoramaExpressSource();
