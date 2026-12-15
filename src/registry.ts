// Registro único de fuentes: cada entrada de REGISTRY es un singleton de
// SourceBase, que ya expone la interfaz completa (prefix, catalogId,
// getCatalog/getMeta/getStreams + los hooks del fan-out toEpSlug/buildId e
// isEpisodeId). getCatalog, getMeta, getStreams y el chequeo /debug-all de
// src/debug/index.ts recorren SOURCES; el catálogo consolidado "Todos los
// Doramas" recorre DIRECTORY_SOURCES. Añadir una fuente es crear la clase,
// instanciar el singleton en su archivo y añadir una entrada aquí.
//
// El orden de REGISTRY/SOURCES es el del fan-out de /stream (también fija el
// orden de streams y de las filas "no devuelve nada"): no reordenarlo sin
// querer. El catálogo consolidado usa su propio orden (directoryOrder) y el
// tamaño de página upstream que cada getCatalog espera en skip.
import { Env } from "./lib/types";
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
  getCatalog: (extra: Record<string, string>, env?: Env) => Promise<any>;
  getMeta: (id: string, tmdbKey: string, env?: Env) => Promise<any>;
  getStreams: (id: string, env: Env) => Promise<{ streams: any[] }>;
  /** id propio → epSlug canónico compartido entre fuentes (fan-out de
   *  streams; default SourceBase: quitar "{prefix}:"). Puede ser async
   *  (pandrama resuelve su video a "titulo-NxM" vía KV). */
  toEpSlug: (rawId: string, env?: Env) => string | Promise<string>;
  /** epSlug → id propio para el fan-out (default SourceBase:
   *  `${prefix}:${epSlug}`; yandi/kplay hacen `${prefix}:ep:${epSlug}`). */
  buildId: (epSlug: string) => string;
  /** ¿Es id de EPISODIO (aceptable por getStreams)? Los catálogos traen ids
   *  de serie/lista y el getter de streams solo acepta episodios, así que
   *  /debug-all separa por formato (ver sourceBase.ts). */
  isEpisodeId: (rawId: string) => boolean;
};

/** Entrada del registro: el singleton más los metadatos que necesita el
 *  catálogo consolidado (src/alldoramas.ts). */
type RegistryEntry = {
  source: SourceDef;
  /** Tamaño de página upstream con el que getCatalog traduce skip → página. */
  page: number;
  /** Posición en la fusión round-robin de "Todos los Doramas" (menor
   *  primero). Independiente del orden de REGISTRY para no alterar el
   *  fan-out de /stream. */
  directoryOrder: number;
  /** false = desactivada: queda en la tabla (una línea para reactivarla) pero
   *  no entra ni en SOURCES ni en DIRECTORY_SOURCES. */
  enabled: boolean;
};

/** kplay/yandi comparten formato de id: `x:ep:slug`, `x:movie:slug` o suelto;
 *  los ids de película se representan como episodio 1x1. Ver
 *  YandiSource.toEpSlug (kplay lo hereda). */

const REGISTRY: RegistryEntry[] = [
  // Desactivadas de momento (2026-12-14): kplay (DNS kdramasplay.com con
  // delegación rota), kissasia (Cloudflare Turnstile sin Browser Rendering) y
  // gplay (muro Turnstile sin jar). Se conservan en enabled: false; para
  // reactivarlas basta poner enabled: true aquí.
  { source: dlatSource, page: 45, directoryOrder: 1, enabled: true },
  { source: dplaySource, page: 45, directoryOrder: 2, enabled: true },
  { source: kplaySource, page: 24, directoryOrder: 6, enabled: false },
  { source: yandiSource, page: 24, directoryOrder: 7, enabled: true },
  { source: doramasflixSource, page: 20, directoryOrder: 0, enabled: true },
  { source: tudoramaSource, page: 24, directoryOrder: 5, enabled: true },
  { source: pandramaSource, page: 48, directoryOrder: 14, enabled: true },
  { source: doramaYtSource, page: 24, directoryOrder: 3, enabled: true },
  { source: doramaSubSource, page: 24, directoryOrder: 4, enabled: true },
  { source: kisskhSource, page: 24, directoryOrder: 8, enabled: true },
  { source: oneTouchSource, page: 30, directoryOrder: 9, enabled: true },
  { source: kissAsiaSource, page: 24, directoryOrder: 10, enabled: false },
  { source: kisskhOrgSource, page: 24, directoryOrder: 11, enabled: true },
  { source: kisskhClubSource, page: 24, directoryOrder: 12, enabled: true },
  // GoPlay al final: su jar de cookies es manual (secret GOPLAY_COOKIES) — si
  // no está donado, su getCatalog devuelve vacío en segundos.
  { source: goplaySource, page: 24, directoryOrder: 13, enabled: false },
];

/** Fuentes activas en el orden del fan-out de /stream. */
export const SOURCES: SourceDef[] = REGISTRY.filter((e) => e.enabled).map(
  (e) => e.source
);

/** Metadatos de una fuente activa para el catálogo consolidado. */
export type DirectorySource = {
  /** Prefijo de la fuente (clave en src/genres.ts y en los logs). */
  name: string;
  /** Etiqueta del filtro directo "Solo <label>" del dropdown. */
  label: string;
  page: number;
  source: SourceDef;
};

/** Fuentes activas en el orden de fusión round-robin de "Todos los Doramas":
 *  el primer hit de un título gana. dflix primero (GraphQL, estructura
 *  estable); pandrama al final (su orden "views_day" cambia a diario, aporta
 *  variedad al final de la lista). */
export const DIRECTORY_SOURCES: DirectorySource[] = REGISTRY.filter(
  (e) => e.enabled
)
  .sort((a, b) => a.directoryOrder - b.directoryOrder)
  .map((e) => ({
    name: e.source.prefix,
    label: e.source.label,
    page: e.page,
    source: e.source,
  }));

export function sourceByPrefix(prefix: string): SourceDef | undefined {
  return SOURCES.find((s) => s.prefix === prefix);
}
