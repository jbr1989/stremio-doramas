import { Env } from "../lib/types";
import { json } from "../lib/http";
import { gplayProbe, saveCookieJar } from "../sources/goplay/client";

/**
 * /debug-goplay — diagnóstico del jar de cookies de GoPlay.su.
 *
 *   GET  /debug-goplay          → estado del jar (no toca el sitio).
 *   GET  /debug-goplay?probe=1  → además lanza el catálogo /browse y reporta
 *                                  cuántas metas devolvió (salud del jar).
 *   POST /debug-goplay {cookie} → dona un jar nuevo en KV (header-crudo
 *                                 "d=…; locl=…" o JSON {"d":…,"locl":…})
 *                                 y lo valida con un probe.
 *
 * GoPlay emite cookies HttpOnly (`d` + `locl`) vía su Turnstile; el addon
 * no puede fabricarlas server-side, así que se donan con el POST o en el
 * secret GOPLAY_COOKIES (ver docs/CONFIG.md).
 */

async function probe(env: Env): Promise<{
  browse: string;
  jar: string;
  cfbr: boolean;
}> {
  const p = await gplayProbe(env);
  const browse = p.ok ? `ok: página real servida (${p.note})` : p.note;
  return { browse, jar: p.jarFrom, cfbr: p.cfbr };
}

export async function debugGoplay(
  request: Request,
  url: URL,
  env: Env
): Promise<Response> {
  if (request.method === "POST") {
    const body = (await request.text()).trim();
    if (!body) {
      return json(
        { error: "POST body vacío: envía 'd=…; locl=…' o JSON {'d':…,'locl':…}" },
        400
      );
    }
    await saveCookieJar(body, env);
    const p = await probe(env);
    return json({ saved: true, ...p });
  }

  const out: Record<string, unknown> = {
    secret: (env.GOPLAY_COOKIES || "").trim()
      ? "GOPLAY_COOKIES set"
      : "not set",
    howTo: "POST {cookie} aquí, o secret GOPLAY_COOKIES + wrangler deploy",
  };
  if (url.searchParams.get("probe")) out.probe = await probe(env);
  return json(out);
}
