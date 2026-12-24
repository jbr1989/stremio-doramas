import type {
  CatalogResult,
  Env,
  MetaResult,
  StreamLink,
} from "../lib/types";

/** Contrato que toda fuente singleton lista en SOURCES debe cumplir (los
 *  defaults de toEpSlug/buildId viven en SourceBase, así que son métodos
 *  concretos de cada instancia; las fuentes que se desvían del formato
 *  "prefijo:slug" los pisan en su clase). */
export type SourceDef = {
  /** Prefijo de id de stream/meta, p.ej. "kplay" → "kplay:ep:slug-1x2". */
  prefix: string;
  /** Nombre visible en streams/cards ("KDramas Play"). */
  label: string;
  /** Web pública del sitio (fila "no devuelve nada" de streams). */
  siteUrl: string;
  /** catalogId que resuelve esta fuente en /catalog (match por startsWith,
   *  respetando el orden de la tabla). */
  catalogId: string;
  getCatalog: (extra: Record<string, string>, env?: Env) => Promise<CatalogResult>;
  getMeta: (id: string, tmdbKey: string, env?: Env) => Promise<MetaResult>;
  getStreams: (id: string, env: Env) => Promise<StreamLink[]>;
  /** Pista de servidor para el título del enlace externo (tudorama: nombre del server). */
  serverHintOf?: (embed: string) => string | undefined;
  /** id propio → epSlug canónico compartido entre fuentes (fan-out de
   *  streams; default SourceBase: quitar "{prefix}:"). Puede ser async
   *  (pandrama resuelve su video a "titulo-NxM" vía KV). */
  toEpSlug: (rawId: string, env?: Env) => string | Promise<string>;
  /** epSlug → id propio para el fan-out (default SourceBase:
   *  `${prefix}:${epSlug}`; yandi/kplay hacen `${prefix}:ep:${epSlug}`). */
  buildId: (epSlug: string) => string;
  /** ¿Es id de EPISODIO (aceptable por getStreams)? Los catálogos traen ids
   *  de serie/lista y el getter de streams solo acepta episodios, así que
   *  /debug-all separa por formato (ver sources/base.ts). */
  isEpisodeId: (rawId: string) => boolean;
};
