export interface Env {
  STREAM_CACHE: KVNamespace;
  TMDB_KEY: string;
  // Non-Cloudflare HTML fetch proxy (deno/fetch.ts on Deno Deploy).
  // Relays dorama site HTML from Deno's edge when needed.
  FETCH_PROXY_URL: string;
  // Relay mediaflow-proxy-light self-hosted (Docker). Opcional: sin
  // MEDIAFLOW_URL todo sigue usando denoBase/externalUrl como antes.
  MEDIAFLOW_URL?: string;
  MEDIAFLOW_API_PASSWORD?: string;
  // Interruptor de los relays de media en Deno (/embed, /mp4, /hls) y de
  // mediaflow. Por defecto desactivado; "true" lo activa. Debe coincidir con
  // RELAY_ENABLED del servicio Deno. Sin relay, los streams salen como externalUrl.
  RELAY_ENABLED?: string | boolean;
  // Optional Cloudflare Browser Rendering (REST API).
  CF_ACCOUNT_ID: string;
  CF_API_TOKEN: string;
  // Versión desplegada (binding version_metadata); la muestra /debug.
  CF_VERSION_METADATA?: { id: string; tag: string; timestamp: string };
}

export interface MetaPreview {
  id: string;
  type: string;
  name: string;
  poster: string;
  posterShape: string;
}

export interface MetaVideo {
  id: string;
  season?: number;
  episode?: number;
  title?: string;
  number?: number;
  released?: string;
  overview?: string;
  thumbnail?: string;
  [key: string]: unknown;
}

export interface MetaDetail {
  id: string;
  type: string;
  name: string;
  poster?: string;
  posterShape?: string;
  background?: string;
  description?: string;
  releaseInfo?: string;
  genres?: string[];
  videos?: MetaVideo[];
  [key: string]: unknown;
}

export type CatalogResult = {
  metas: MetaPreview[];
  [key: string]: unknown;
};

export type MetaResult = {
  meta: MetaDetail | null;
  /** La lista de episodios puede estar cortada: no cachearla como definitiva.
   *  Uso interno; metaRoute la quita de la respuesta. */
  incomplete?: boolean;
  [key: string]: unknown;
};

/** Objeto stream que consume Stremio (url/externalUrl/title o description). */
export type StreamObject = {
  name?: string;
  title?: string;
  description?: string;
  url?: string;
  externalUrl?: string;
  behaviorHints?: Record<string, unknown>;
  [key: string]: unknown;
};

export type StreamList = { streams: StreamObject[] };

/** Enlace que devuelve una fuente en getStreams: solo la fuente y la URL
 *  (embed de la web o media final ya resuelta). El paso común de
 *  services/streams.ts lo convierte en StreamObject. */
export interface StreamLink {
  source: string;
  url: string;
  /** nombre del servidor para el título; opcional */
  server?: string;
  /** subtítulos externos que la fuente resolvió para este enlace; opcional. */
  subtitles?: { url: string; lang: string; id?: string }[];
}

/** Estado de una fuente en el fan-out de streams: cuántos streams devolvió
 *  (antes del dedupe — una fuente cuyos streams eran todos duplicados SÍ dio
 *  resultados) y si la promesa resolvió. */
export type SourceStreamStatus = {
  prefix: string;
  label: string;
  siteUrl: string;
  count: number;
  ok: boolean;
};
