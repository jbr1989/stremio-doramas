import { Env } from "./lib/types";
import { CORS, json } from "./lib/http";
import { MANIFEST } from "./manifest";
import { LOGO_PNG_BASE64 } from "./logo";
import { handleDebug, isDebugPath } from "./debug";
import { catalogRoute, metaRoute, streamRoute } from "./routes/stremio";
import { proxyM3u8, proxySeg } from "./routes/proxy";
import { installPage, wantsHtml } from "./routes/install";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Red de seguridad: cualquier throw que escape de las rutas (un id con
    // % malformado ya no puede —los decodes pasan por safeDecode— pero un
    // JSON.parse inesperado u otro fix futuro sí) responde 500 JSON con
    // CORS en vez de error 1101 de Cloudflare.
    return handleRequest(request, env).catch((e) => {
      console.error(`[fatal] request ${request.url} → ${String(e)}`);
      return json({ error: "internal", detail: String(e) }, 500);
    });
  },
};

async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const tmdbKey = (env.TMDB_KEY || "").trim();

  if (request.method === "OPTIONS")
    return new Response(null, { headers: CORS });

  if (path === "/logo.png") {
    const bytes = Uint8Array.from(atob(LOGO_PNG_BASE64), (c) =>
      c.charCodeAt(0)
    );
    return new Response(bytes, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400",
        "Content-Length": String(bytes.length),
      },
    });
  }

  // El logo se sirve desde el propio addon: en local apunta al origin del
  // request y en producción al workers.dev, sin depender de sitios externos.
  // Un navegador que abre la raíz va a la página de instalación; los clientes
  // que piden JSON siguen recibiendo el manifest en /.
  if (path === "/" && wantsHtml(request))
    return Response.redirect(`${url.origin}/install`, 302);
  if (path === "/install") return installPage(url);

  if (path === "/" || path === "/manifest.json")
    return json({ ...MANIFEST, logo: `${url.origin}/logo.png` });

  if (isDebugPath(path)) {
    const resp = await handleDebug(request, url, path, env);
    if (resp) return resp;
  }

  if (path === "/cache-clear") {
    const key = url.searchParams.get("key");
    if (key && env.STREAM_CACHE) {
      await env.STREAM_CACHE.delete(key);
      console.log(`[cache-clear] key=${key} deleted`);
      return json({ cleared: key });
    }
    if (url.searchParams.get("all") === "1" && env.STREAM_CACHE) {
      return clearAllCache(url, env.STREAM_CACHE);
    }
    return json({
      error:
        "Missing ?key= (full KV key, e.g. stream:v5:dflix:slug-1x1, meta:{id} or epmap:v1:kplay:{titleKey}) or no KV binding",
    });
  }

  if (path === "/_health") {
    return json({
      status: "alive",
      version: MANIFEST.version,
      kv: env.STREAM_CACHE ? "bound" : "missing",
    });
  }

  const catalog = await catalogRoute(url, env);
  if (catalog) return catalog;

  const meta = await metaRoute(url, tmdbKey, env);
  if (meta) return meta;

  const stream = await streamRoute(url, env);
  if (stream) return stream;

  if (path === "/proxy/m3u8") return proxyM3u8(request, url);
  if (path === "/proxy/seg") return proxySeg(url);

  return new Response("Not found", { status: 404, headers: CORS });
}

// Barrido de la caché KV por lotes (`/cache-clear?all=1`). Cada delete es una
// subrequest, así que cada llamada borra como mucho CACHE_CLEAR_BATCH claves y
// devuelve un cursor para que el cliente reanude con `&cursor=`. El `limit` del
// list se recorta al presupuesto restante para no pasarse del tope.
const CACHE_CLEAR_BATCH = 500;

async function clearAllCache(url: URL, kv: KVNamespace): Promise<Response> {
  let cursor = url.searchParams.get("cursor") || undefined;
  let deleted = 0;
  console.log(`[cache-clear] all=1 inicio cursor=${cursor ?? "none"}`);
  for (;;) {
    const page = await kv.list({
      cursor,
      limit: Math.min(1000, CACHE_CLEAR_BATCH - deleted),
    });
    for (const k of page.keys) await kv.delete(k.name);
    deleted += page.keys.length;
    if (page.list_complete || deleted >= CACHE_CLEAR_BATCH) {
      const next = page.list_complete ? undefined : page.cursor;
      console.log(
        `[cache-clear] all=1 lote: deleted=${deleted} cursor=${next ?? "none"} done=${page.list_complete}`
      );
      return page.list_complete
        ? json({ deleted, done: true })
        : json({ deleted, cursor: next, done: false });
    }
    cursor = page.cursor;
  }
}
