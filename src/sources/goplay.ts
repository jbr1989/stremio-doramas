import { Env, StreamList } from "../lib/types";
import { cacheGet, cacheSet } from "../lib/cache";
import { cleanTitle, decodeEntities } from "../lib/html";
import { denoBaseFromEnv } from "../lib/hosts";
import { makeStreamDeduper } from "../lib/streams";
import {
  fetchHtmlGoplay,
  gplayProbe,
  resolveEpisodeStream,
} from "./goplay/client";
import { SourceBase, SourceCard, SourceEpisode } from "./base";

/**
 * GoPlay.su — fuente de doramas/kdramas. Toda la I/O (jar de cookies,
 * cascade de fetch y captura del player) vive en src/sources/goplay/client.ts.
 * Esta clase SOLO traduce HTML del sitio al contrato Stremio.
 *
 * Estructura del sitio (levantada in-vivo nov. 2026):
 *  - Catálogo:  GET /browse?page=N (HTML server-rendered, ~315 páginas).
 *  - Búsqueda:  GET /search?q=.
 *  - Serie:     /{hexSerie}/{Title}/ (muestra el Episodio 1 + lista).
 *  - Episodio:  /{hexEp}/{Title}/Episode-N/.
 *  - Los ids de URL son hex-ASCII del id interno (3132373333373876 →
 *    "1273378v") — se tratan opacos, sin decodificar.
 *  - Tarjeta:   <a href=/{HEX}/{Title}/><img class='browse_entry_image'
 *               src=cloudfront> + browse_entry_title (+ original coreano
 *               en browse_original_title) + browse_entry_description.
 *  - Episodios: sección id=episodes con hrefs /{hexEp}/{Title}/Episode-N/,
 *               thumbs CloudFront y id=episodecount con el total.
 *  - Player:    JW Player con scripts ofuscados (__p_* / cached_nextdata /
 *               json_api) — la resolución del stream corre client-side y la
 *               m3u8 sale de la RED (capture via Browser Run, ver cliente).
 */

const GOPLAY_BASE = "https://goplay.su";
/** TTL de las memorias propias del fan-out (metadatos, no del HTML). */
const FANOUT_TTL = 24 * 60 * 60;
const FANOUT_MISS_TTL = 15 * 60;

const HEX_ID_RE = /^[0-9a-f]{6,64}$/;

interface GoplayEpsEntry {
  seriesHex: string;
  slug: string;
  eps: { hex: string; n: number }[];
}

// ═════════════════════════════════════════════════════════════════════════
// Parsing
// ═════════════════════════════════════════════════════════════════════════

/** Tarjetas de /browse o /search. Cada card lleva el id compuesto
 *  "hexSeries:titleSlug" en el slug — formato de id de serie completo. */
export function parseGoplayCards(html: string): SourceCard[] {
  const cards: SourceCard[] = [];
  const seen = new Set<string>();
  const hrefRe = /<a href=\/([0-9a-f]{6,64})\/([A-Za-z0-9'()\-]+)\//g;
  let m: RegExpExecArray | null;
  while ((m = hrefRe.exec(html))) {
    const seriesHex = m[1];
    const slug = m[2];
    // /browse repite el href en el propio anchor del bookmark: dedupe.
    if (seen.has(seriesHex) || seen.has(slug)) continue;
    seen.add(seriesHex);
    seen.add(slug);
    // Ventana posterior: img del poster, título y original coreano.
    const zone = html.slice(m.index, m.index + 1800);
    const imgM = zone.match(
      /img[^>]*?src=['"]?(https:\/\/d1nhzfp3c867fh\.cloudfront\.net\/[^'"\s>]+)/i
    );
    const titleM = zone.match(/browse_entry_title[^>]*>([^<]+)/);
    cards.push({
      slug: `${seriesHex}:${slug}`,
      name:
        (titleM && cleanTitle(titleM[1].trim())) ||
        slug.replace(/-/g, " "),
      poster: imgM ? imgM[1] : "",
      type: "series",
    });
  }
  return cards;
}

/** <title> de la ficha: "The Painted Soul (도화) (Episodio 1) - GoPlay"
 *  → { name: "The Painted Soul", original: "도화" } (el paren coreano es
 *  el título original de MyDramaList/TMDB). */
export function parseGoplayTitleTag(titleTag: string): {
  name: string;
  original: string;
  episode?: number;
} {
  let t = decodeEntities(
    titleTag.replace(/<title>([\s\S]*?)<\/title>/i, "$1")
  ).trim();
  // Orden: - GoPlay → (Episodio N) → (original coreano).
  t = t.replace(/\s*-\s*GoPlay\s*$/i, "").trim();
  let episode: number | undefined;
  const epM = t.match(/\s*\(\s*Episodio\s*(\d+)\s*\)\s*$/i);
  if (epM) {
    episode = parseInt(epM[1], 10) || undefined;
    t = t.slice(0, epM.index).trim();
  }
  let original = "";
  const origM = t.match(/\s+\(([^()]+)\)\s*$/);
  if (origM) {
    const cand = origM[1].trim();
    // Solo lo tomamos si aporta (Hangul/cirílico/CJK o texto no numérico);
    // títulos tipo "(2012)" o "(Sub Español)" no son originales.
    if (cand && /[^\x00-\x7F]/.test(cand) && !/^\d+$/.test(cand)) {
      original = cand;
      t = t.slice(0, origM.index).trim();
    }
  }
  return { name: cleanTitle(t) || t, original, episode };
}

/** Lista de episodios de la zona id=episodes de la ficha:
 *  href /{hexEp}/{Title}/Episode-N/ (con episodios 1..N en orden). */
export function parseGoplayEps(html: string): { hex: string; n: number }[] {
  const cut = html.indexOf("id=episodes");
  const zone = cut >= 0 ? html.slice(cut, cut + 150000) : html;
  const out: { hex: string; n: number }[] = [];
  const seen = new Set<number>();
  const hrefRe =
    /<a\s+href=\/([0-9a-f]{6,64})\/(?:[A-Za-z0-9'()\-]+)\/Episode-(\d+)\//g;
  let m: RegExpExecArray | null;
  while ((m = hrefRe.exec(zone))) {
    const n = parseInt(m[2], 10);
    if (!n || seen.has(n)) continue;
    seen.add(n);
    out.push({ hex: m[1], n });
  }
  return out;
}

/** Thumb de un episodio: img CloudFront /v/ tras el anchor /{hexEp}/. */
function epThumb(html: string, epHex: string): string {
  const i = html.indexOf(`/${epHex}/`);
  if (i < 0) return "";
  const zone = html.slice(Math.max(0, i - 160), i + 320);
  const m = zone.match(
    /img[^>]*?src=['"]?(https:\/\/d1nhzfp3c867fh\.cloudfront\.net\/v\/[^'"\s>]+)/i
  );
  return m ? m[1] : "";
}

// ═════════════════════════════════════════════════════════════════════════
// Fuente
// ═════════════════════════════════════════════════════════════════════════

class GoplaySource extends SourceBase {
  readonly prefix = "gplay";
  readonly label = "GoPlay";
  readonly catalogId = "goplay-directory";
  readonly siteUrl = GOPLAY_BASE;

  /** Episodio propio: "gplay:ep:{hexEp}:{n}". También acepta el epSlug
   *  canónico del fan-out/IMDb: "gplay:{title-slug}-1xN". Los ids de
   *  CATÁLOGO/serie son "gplay:{hex}:{slug}" y NO matchean (distinguen por
   *  el marcador "ep:" / el sufijo -SxE). */
  protected override readonly epIdPattern =
    "ep\\:[0-9a-f]{6,64}(?::\\d+)?|.+?-\\d+x\\d+";

  /** El sitio exige jar + fingerprint de browser: toda la I/O en el cliente. */
  protected override async fetchBody(url: string, env: Env): Promise<string> {
    return fetchHtmlGoplay(url, env);
  }

  // ── Catálogo ────────────────────────────────────────────────────────────
  // /browse usa ?page=N (skip de Stremio ÷ 24 → N). El número real de
  // entradas por página del sitio (24/32) decide el drift; revisar cuando
  // se mida in-vivo con jar.
  protected override buildSearchUrl(q: string): string {
    return `${GOPLAY_BASE}/search?q=${encodeURIComponent(q)}`;
  }

  protected override buildListUrl(page: number): string {
    return `${GOPLAY_BASE}/browse?page=${page}`;
  }

  protected override parseCards(html: string): SourceCard[] {
    return parseGoplayCards(html);
  }

  protected override cardId(entry: SourceCard): string {
    return `${this.prefix}:${entry.slug}`;
  }

  // ── Meta ────────────────────────────────────────────────────────────────

  /** id de catálogo: "gplay:{hex}:{slug}" (parseId devuelve ese content). */
  protected override buildSeriesPageUrl(slug: string): string {
    const [seriesHex, titleSlug] = slug.split(":");
    if (!seriesHex || !titleSlug) return "";
    return `${GOPLAY_BASE}/${seriesHex}/${titleSlug}/`;
  }

  /** Guarda la ficha en KV (goplay:eps:{hex} + goplay:epact:{epHex}) para
   *  el fan-out bidireccional antes de ensamblar el meta. */
  protected override async fetchMetaPage(
    slug: string,
    env?: Env
  ): Promise<string> {
    const url = this.buildSeriesPageUrl(slug);
    if (!url) return "";
    const html = env ? await this.fetchBody(url, env) : "";
    const [seriesHex, titleSlug] = slug.split(":");
    if (html && seriesHex && titleSlug && env?.STREAM_CACHE) {
      await this.cacheSeriesData(seriesHex, titleSlug, html, env);
    }
    return html;
  }

  /** Basics de la ficha (la ficha ES la página "Episodio 1"): <title> +
   *  poster CloudFront + descripción (browse_entry_description). */
  protected override parseMetaBasics(html: string, slug: string) {
    const titleM = html.match(/<title>([\s\S]{0,300}?)<\/title>/i);
    const parsed = parseGoplayTitleTag(
      titleM ? titleM[1] : slug.split(":")[1] || slug.replace(/-/g, " ")
    );
    let poster = "";
    const posterM =
      html.match(
        /img[^>]*?src=['"]?(https:\/\/d1nhzfp3c867fh\.cloudfront\.net\/c\/[^'"\s>]+)/i
      ) ||
      html.match(
        /img[^>]*?src=['"]?(https:\/\/d1nhzfp3c867fh\.cloudfront\.net\/v\/[^'"\s>]+)/i
      );
    if (posterM) poster = posterM[1];
    let description = "";
    const descM =
      html.match(/browse_entry_description[^>]*>([\s\S]{0,900}?)<\/div>/) ||
      html.match(
        /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i
      );
    if (descM) {
      description = decodeEntities(
        descM[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()
      );
    }
    return { name: parsed.name, poster, description };
  }

  protected override listEpisodes(html: string, slug: string): SourceEpisode[] {
    const titleSlug = (slug.split(":")[1] || "").toLowerCase();
    if (!titleSlug) return [];
    const eps = parseGoplayEps(html);
    return eps.map((ep) => {
      const thumb = epThumb(html, ep.hex);
      return {
        id: `${this.prefix}:ep:${ep.hex}:${ep.n}`,
        slug: `${titleSlug}-1x${ep.n}`,
        s: 1,
        e: ep.n,
        ...(thumb ? { thumb } : {}),
      };
    });
  }

  // ── Fan-out (id ↔ epSlug canónico "titulo-1xN") ─────────────────────────
  // KV: goplay:epact:{epHex} = {seriesHex, slug, n}  (id → epSlug)
  //     goplay:eps:{seriesHex} = {eps:[{hex,n}]}      (epSlug → id)
  //     goplay:slug:{title}    = seriesHex            (título → ficha)

  override async toEpSlug(rawId: string, env?: Env): Promise<string> {
    const content = rawId.slice(this.prefix.length + 1);
    if (!content.startsWith("ep:")) return content;
    const parts = content.split(":");
    const epHex = parts[1] || "";
    const n = parseInt(parts[2] || "1", 10) || 1;
    if (!epHex || !env?.STREAM_CACHE) return "";
    const kv = env.STREAM_CACHE;
    const cached = await cacheGet(`goplay:fanout:${epHex}`, kv);
    if (typeof cached === "string") return cached;
    const act = (await cacheGet(`goplay:epact:${epHex}`, kv)) as
      | { slug?: string; n?: number }
      | null;
    const slugOut = act?.slug ? `${act.slug}-1x${act.n || n}` : "";
    await cacheSet(
      `goplay:fanout:${epHex}`,
      slugOut,
      slugOut ? FANOUT_TTL : FANOUT_MISS_TTL,
      kv
    );
    return slugOut;
  }

  /** epSlug canónico → id propio; getStreams resuelve el SxE (kissasia-style). */
  override buildId(epSlug: string): string {
    return `${this.prefix}:${epSlug}`;
  }

  // ── Streams ─────────────────────────────────────────────────────────────

  protected override buildPageUrl(slug: string): string {
    return slug;
  }

  protected override extractEmbeds(): Promise<string[]> {
    return Promise.resolve([]);
  }

  /** Resuelve "hexEp" + "titleSlug" para los dos formatos de id:
   *   "gplay:ep:{hexEp}:{n}" (propio) y "gplay:{title-slug}-1xN" (fan-out).
   *  Devuelve null si no puede cuadrar el episodio. */
  private async resolveEpisodeId(
    rawId: string,
    env: Env
  ): Promise<{ epHex: string; epNum: number; titleSlug: string } | null> {
    let epHex = "";
    let epNum = 1;
    let titleSlug = "";

    if (rawId.startsWith("gplay:ep:")) {
      const parts = rawId.slice("gplay:ep:".length).split(":");
      epHex = parts[0] || "";
      epNum = parseInt(parts[1] || "1", 10) || 1;
      if (env.STREAM_CACHE) {
        const act = (await cacheGet(`goplay:epact:${epHex}`, env.STREAM_CACHE)) as
          | { slug?: string }
          | null;
        titleSlug = act?.slug || "";
      }
    } else {
      const epSlug = rawId.slice(this.prefix.length + 1);
      const m = epSlug.match(/^(.*?)-(\d+)x(\d+)$/);
      if (!m) return null;
      titleSlug = m[1].toLowerCase();
      epNum = parseInt(m[3], 10) || 1;
      if (env.STREAM_CACHE) {
        const seriesHex = (await cacheGet(
          `goplay:slug:${titleSlug}`,
          env.STREAM_CACHE
        )) as string | null;
        if (seriesHex) {
          const data = (await cacheGet(
            `goplay:eps:${seriesHex}`,
            env.STREAM_CACHE
          )) as GoplayEpsEntry | null;
          const hit = data?.eps?.find((e) => e.n === epNum);
          if (hit) epHex = hit.hex;
        }
      }
    }

    // Rescate cuando el KV está frío: /search por el título + ficha en KV.
    if (!epHex && titleSlug && env?.STREAM_CACHE) {
      epHex = await this.resolveEpHexBySearch(titleSlug, epNum, env);
    }

    if (!HEX_ID_RE.test(epHex) || !titleSlug || !epNum) return null;
    return { epHex, epNum, titleSlug };
  }

  override async getStreams(
    rawId: string,
    env: Env
  ): Promise<StreamList> {
    const id = await this.resolveEpisodeId(rawId, env);
    if (!id) return { streams: [] };
    const { epHex, epNum, titleSlug } = id;
    const pageUrl = `${GOPLAY_BASE}/${epHex}/${titleSlug}/Episode-${epNum}/`;

    const { add, streams } = makeStreamDeduper();
    const denoBase = denoBaseFromEnv(env);

    // Vía Chromium (Browser Run): captura las peticiones del player real
    // (el m3u8 del JW Player lo gasta hidden en nextdata encriptado).
    const capture = await resolveEpisodeStream(
      pageUrl,
      `${epHex}-${epNum}`,
      env
    );
    if (capture?.m3u8) {
      if (denoBase) {
        add({
          url: `${denoBase}/hls?u=${encodeURIComponent(capture.m3u8)}&r=${encodeURIComponent(
            `${GOPLAY_BASE}/`
          )}&gp=1`,
          name: "GoPlay HLS",
          title: `▶ GoPlay — Ep ${epNum}`,
          behaviorHints: {
            notWebReady: false,
            filename: "episode.m3u8",
            bingeGroup: "gplay-hls",
          },
        });
      } else {
        add({
          externalUrl: capture.m3u8,
          name: "GoPlay 🌐",
          title: `🌐 HLS Ep ${epNum} — GoPlay (sin relay para reescribir)`,
        });
      }
    }

    // Best-effort del HTML (fetch con jar): si algún episodio expone el
    // stream plano (m3u8/mp4 en el documento), se sirve directo/en relay.
    if (!capture?.m3u8 && env) {
      const html = await this.fetchBody(pageUrl, env).catch(() => "");
      const rel = (html.match(/https?:\/\/[^"'\s]+?\.m3u8[^"'\s]*/i) ||
        html.match(/https?:\/\/[^"'\s]+?\.mp4[^"'\s]*/i) ||
        [""])[0];
      if (rel && /^https?:\/\//i.test(rel)) {
        if (/\.m3u8/i.test(rel) && denoBase) {
          add({
            url: `${denoBase}/hls?u=${encodeURIComponent(rel)}&r=${encodeURIComponent(
              `${GOPLAY_BASE}/`
            )}&gp=1`,
            name: "GoPlay HLS",
            title: `▶ GoPlay — Ep ${epNum} (HTML)`,
            behaviorHints: {
              notWebReady: false,
              filename: "episode.m3u8",
              bingeGroup: "gplay-hls-html",
            },
          });
        } else if (rel) {
          add({
            externalUrl: rel,
            name: "GoPlay 🌐",
            title: `🌐 Video Ep ${epNum} — GoPlay (directo)`,
          });
        }
      }
    }

    // Fallback visible: abrir el episodio en el navegador. La resolución
    // del player corre client-side (ver cabecera del cliente).
    if (streams.length === 0) {
      add({
        externalUrl: pageUrl,
        name: "GoPlay 🌐",
        title: `🌐 Ep ${epNum} — GoPlay (abrir en el sitio)`,
      });
    }

    return { streams };
  }

  /** "{title}-1x{n}" → hexEp vía /search + ficha en KV. */
  private async resolveEpHexBySearch(
    title: string,
    epNum: number,
    env: Env
  ): Promise<string> {
    const html = await this.fetchBody(
      this.buildSearchUrl(title.replace(/-/g, " ")),
      env
    );
    if (!html) return "";
    const cards = parseGoplayCards(html);
    const normal = (s: string) => s.toLowerCase().replace(/\s+/g, "-");
    for (const card of cards) {
      const [seriesHex, cardSlug] = card.slug.split(":");
      if (!seriesHex || !cardSlug) continue;
      if (cardSlug.toLowerCase() !== title && normal(card.name) !== title) {
        continue;
      }
      await cacheSet(
        `goplay:slug:${cardSlug.toLowerCase()}`,
        seriesHex,
        FANOUT_TTL,
        env.STREAM_CACHE
      );
      // La ficha pobla goplay:eps (necesario para mapear n → hex).
      const page = await this.fetchPageFor(card.slug, env);
      if (!page) return "";
      await this.cacheSeriesData(seriesHex, cardSlug, page, env);
      const data = (await cacheGet(
        `goplay:eps:${seriesHex}`,
        env.STREAM_CACHE
      )) as GoplayEpsEntry | null;
      const hit = data?.eps?.find((e) => e.n === epNum);
      if (hit) return hit.hex;
    }
    return "";
  }

  /** fetch de ficha SIN el side-effect de cacheSeriesData (fetchMetaPage
   *  ya lo hace; el rescate de streams necesita*cargar el html crudo). */
  private async fetchPageFor(slug: string, env: Env): Promise<string> {
    const url = this.buildSeriesPageUrl(slug);
    return url ? this.fetchBody(url, env) : "";
  }

  /** KV de la ficha: goplay:eps:{hex} (lista) + goplay:epact:{epHex} (por
   *  episodio). También se llama desde fetchMetaPage. */
  private async cacheSeriesData(
    seriesHex: string,
    titleSlug: string,
    html: string,
    env: Env
  ): Promise<void> {
    const eps: { hex: string; n: number }[] = parseGoplayEps(html);
    await Promise.all([
      cacheSet(
        `goplay:eps:${seriesHex}`,
        { seriesHex, slug: titleSlug, eps } satisfies GoplayEpsEntry,
        FANOUT_TTL,
        env.STREAM_CACHE
      ),
      ...eps.map((e) =>
        cacheSet(
          `goplay:epact:${e.hex}`,
          { seriesHex, slug: titleSlug, n: e.n },
          FANOUT_TTL,
          env.STREAM_CACHE
        )
      ),
    ]);
  }

  /** Dump de diagnóstico (/debug-goplay): estado del jar/browser. */
  async probe(env: Env) {
    return gplayProbe(env);
  }
}

export const goplaySource = new GoplaySource();
