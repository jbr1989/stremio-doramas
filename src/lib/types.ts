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
  // Optional Cloudflare Browser Rendering (REST API).
  CF_ACCOUNT_ID: string;
  CF_API_TOKEN: string;
  // GoPlay.su cookie jar ("d=…; locl=…" emitted by its anti-bot token flow).
  GOPLAY_COOKIES?: string;
  // Binding de Browser Run (Chrome real en Cloudflare). La fuente GoPlay lo
  // usa para mintear el jar (Turnstile solo pasa en un Chrome real) y para
  // capturar el stream del player. Opcional: si falta, todo falla suave.
  BROWSER?: Fetcher;
}

export interface MetaPreview {
  id: string;
  type: string;
  name: string;
  poster: string;
  posterShape: string;
}
