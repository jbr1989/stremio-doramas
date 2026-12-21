import puppeteer from "@cloudflare/puppeteer";
import { CHROME_UA, netFetch } from "../../lib/http";
import { cacheGet, cacheSet } from "../../lib/cache";
import { browserRenderingReady, renderPage } from "../../lib/render";
import type { Env } from "../../lib/types";

/**
 * Cliente GoPlay.su — toda la I/O de la fuente gplay vive aquí (la clase en
 * src/sources/goplay.ts solo mapea HTML/urls).
 *
 * Lo que dictó el reconocimiento in-vivo (nov. 2026):
 *  - GoPlay exige cookies HttpOnly (`d`, `locl`, `d17`) emitidas por su wall
 *    "Generating Access Token" (form POST con Turnstile). Sin jar → 404.
 *  - La jar es server-issued: valores aleatorios → 404 (probado). No se
 *    fabrica server-side.
 *  - La jar es server-issued: valores aleatorios → 404 (probado). No se
 *    fabrica server-side.
 *  - GoPlay hace fingerprinting de stack de red: workerd/Deno/curl reciben
 *    el muro (404) AUNQUE envíen una jar válida del mismo IP. Solo un
 *    Chrome real pasa. → La vía fiable es Browser Run (binding BROWSER),
 *    el mismo Chrome que ya resolvió el wall con Playwright local.
 *
 * Estrategia por caso de uso:
 *  - HTML de catálogo/ficha/episodio: REST /content con cookies inyectadas
 *    (barato, ~1s) → si falla, sesión Puppeteer (cuesta ms de browser)
 *    → directo (hoy no pasa, best-effort).
 *  - JAR: si falta, mint con una sesión Puppeteer (page.cookies tras el
 *    wall) y caché en KV; con secret GOPLAY_COOKIES como semilla manual.
 *  - STREAMS: sesión Puppeteer sobre la página del episodio esperando las
 *    peticiones de red del player (m3u8/mp4) — el player resuelve su
 *    nextdata encriptado client-side y esa m3u8 es la que Stremio necesita.
 */

const GOPLAY_BASE = "https://goplay.su";
const COOKIES_KV_KEY = "gplay:cookies:v1";
const JAR_KV_TTL = 12 * 60 * 60;
/** TTL del stream capturado (los m3u8 de GoPlay vencen rápido). */
const STREAM_TTL = 25 * 60;
const STREAM_MISS_TTL = 15 * 60;

function goUrl(path: string): string {
  return path.startsWith("http") ? path : `${GOPLAY_BASE}${path}`;
}

// ═════════════════════════════════════════════════════════════════════════
// Jar de cookies
// ═════════════════════════════════════════════════════════════════════════

interface GoplayJar {
  cookie: string;
}

/** Acepta header-crudo ("d=…; locl=…") o JSON {"d":"…","locl":"…"}. */
export function parseCookieSpec(spec: string): string {
  const s = (spec || "").trim();
  if (!s) return "";
  if (s.startsWith("{")) {
    try {
      const j = JSON.parse(s) as Record<string, unknown>;
      const jar = Object.entries(j)
        .filter(([, v]) => typeof v === "string" && v)
        .map(([k, v]) => `${k}=${String(v)}`)
        .join("; ");
      if (jar) return jar;
    } catch {
      // cae al header-crudo abajo
    }
  }
  return s;
}

/** Guarda/refresca la jar en KV (lo usan el mint y /debug-goplay). */
export async function saveCookieJar(cookie: string, env?: Env): Promise<void> {
  if (!env?.STREAM_CACHE || !cookie) return;
  await cacheSet(
    COOKIES_KV_KEY,
    { cookie } satisfies GoplayJar,
    JAR_KV_TTL,
    env.STREAM_CACHE
  );
}

/** Lectura del jar: KV (mint/POST manual) → secret GOPLAY_COOKIES. */
async function readJar(env?: Env): Promise<{ cookie: string; from: "kv" | "secret" | "none" }> {
  if (!env) return { cookie: "", from: "none" };
  if (env.STREAM_CACHE) {
    const cached = (await cacheGet(COOKIES_KV_KEY, env.STREAM_CACHE)) as
      | GoplayJar
      | null;
    if (cached?.cookie) return { cookie: cached.cookie, from: "kv" };
  }
  const secret = parseCookieSpec(env.GOPLAY_COOKIES || "");
  return { cookie: secret, from: secret ? "secret" : "none" };
}

// ═════════════════════════════════════════════════════════════════════════
// Puppeteer (Browser Run binding) helpers
// ═════════════════════════════════════════════════════════════════════════

export function browserBindingReady(env?: Env): boolean {
  return !!env?.BROWSER;
}

/** Semaforo de 1: Browser Run limita sesiones concurrentes por account y
 *  cada llamada es cara — serializa TODAS las operaciones de browser. */
let browserChain: Promise<unknown> = Promise.resolve();

function withBrowserLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = browserChain.then(fn, fn);
  // no importa el resultado del previo para el encadenamiento
  browserChain = run.catch(() => undefined);
  return run;
}

/** Cookies → setCookie con fallback page/context (puppeteer 22 cambió la
 *  API; el fork Cloudflare está sobre 22.13). */
async function setCookies(best: unknown, page: unknown, cookie: string): Promise<void> {
  const list = cookie
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const i = p.indexOf("=");
      return {
        name: i >= 0 ? p.slice(0, i).trim() : p,
        value: i >= 0 ? p.slice(i + 1).trim() : "",
        domain: ".goplay.su",
        path: "/",
      };
    })
    .filter((c) => c.name && c.value);
  if (!list.length) return;
  const ctx = (best as { defaultBrowserContext?: () => { setCookie?: (c: unknown) => Promise<void> } })?.defaultBrowserContext?.();
  if (ctx?.setCookie) {
    for (const c of list) await ctx.setCookie(c);
    return;
  }
  const p = page as { setCookie?: (c: unknown) => Promise<void> };
  if (p?.setCookie) {
    for (const c of list) await p.setCookie(c);
  }
}

/** Abre una página GoPlay (con jar si hay) y espera a que el wall ceda.
 *  Devuelve {browser, page} ABIERTOS — el caller cierra (finally). */
async function openGoplay(
  url: string,
  env: Env,
  opts: {
    jar?: string;
    settleMs?: number;
    timeoutMs?: number;
  } = {}
): Promise<{ browser: unknown; page: unknown } | null> {
  const timeoutMs = opts.timeoutMs ?? 45000;
  const settleMs = opts.settleMs ?? 12000;
  let b: unknown = null;
  try {
    b = await puppeteer.launch(env.BROWSER! as never);
    const page = await (b as { newPage: () => Promise<unknown> }).newPage();
    if (opts.jar) await setCookies(b, page, opts.jar);
    const p = page as {
      setUserAgent?: (ua: string) => Promise<void>;
      goto: (u: string, o?: unknown) => Promise<unknown>;
      waitForFunction: (fn: string | ((...a: unknown[]) => boolean), o?: unknown) => Promise<void>;
    };
    await p.setUserAgent?.(CHROME_UA);
    await p.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
    // Wall: "Generating Access Token. Please wait..." — cede solo, con
    // el form POST de turnstile (pantallazo confirmado con Playwright).
    try {
      await p.waitForFunction(
        "() => document.body && document.body.innerText.length > 300 && !/Generating Access Token/i.test(document.body.innerText)",
        { timeout: Math.min(timeoutMs, 30000), polling: 500 }
      );
    } catch {
      // Sin redirección: puede que ya esté (jar vigente) o siga el wall.
    }
    await new Promise((r) => setTimeout(r, settleMs));
    return { browser: b, page };
  } catch (e) {
    console.log(`[goplay] openGoplay falló ${url}: ${String(e).slice(0, 160)}`);
    try {
      await (b as { close?: () => Promise<void> }).close?.();
    } catch {
      /* noop */
    }
    return null;
  }
}

/** Mint de jar: sesión fresca → wall → cookies. Guarda en KV. */
export async function mintJar(env: Env): Promise<string> {
  if (!env.BROWSER) return "";
  return withBrowserLock(async () => {
    const opened = await openGoplay(goUrl("/"), env, { settleMs: 4000 });
    if (!opened) return "";
    try {
      const p = opened.page as { cookies?: (u?: string) => Promise<{ name: string; value: string }[]> };
      const jar = (p.cookies ? await p.cookies("https://goplay.su") : [])
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");
      if (jar) {
        await saveCookieJar(jar, env);
        console.log(`[goplay] jar minteada (${jar.length}B)`);
        return jar;
      }
      console.log("[goplay] sin cookies tras el wall");
      return "";
    } finally {
      await (opened.browser as { close?: () => Promise<void> }).close?.();
    }
  }).catch(() => "");
}

/** HTML de cualquier página GoPlay (catálogo/ficha/episodio). Cascada:
 *  REST /content con cookies → sesión Puppeteer → directo. "" en fallo. */
export async function fetchHtmlGoplay(url: string, env: Env): Promise<string> {
  if (!env) return "";
  let jar = (await readJar(env)).cookie;
  // Mint on-demand (una vez, con KV de por medio) si hay browser binding.
  if (!jar && env.BROWSER) {
    jar = await mintJar(env);
  }
  if (!jar) {
    console.log("[goplay] sin jar ni mint (falta GOPLAY_COOKIES y/o binding BROWSER)");
    return "";
  }

  // 1) REST /content (barato): Chrome real de CF con cookies inyectadas.
  if (browserRenderingReady(env)) {
    const html = await renderPage(url, env, {
      referer: `${GOPLAY_BASE}/`,
      wait: "networkidle0",
      timeoutMs: 30000,
      cookies: jar
        .split(";")
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => {
          const i = p.indexOf("=");
          return {
            name: i >= 0 ? p.slice(0, i).trim() : p,
            value: i >= 0 ? p.slice(i + 1).trim() : "",
            domain: ".goplay.su",
            path: "/",
          };
        })
        .filter((c) => c.name && c.value),
    });
    if (html && html.length >= 2000 && !html.includes("Generating Access Token")) return html;
    if (html) console.log("[goplay] /content trajo el wall — jar muerto/rotado");
  }

  // 2) Sesión Puppeteer completa (cuesta ms de Browser Run, pero es la vía
  //    Nº1 en fiabilidad y mintea el jar si el wall lo regenera).
  const session = await withBrowserLock(() => openGoplay(url, env, { jar }));
  if (session) {
    try {
      const p = session.page as { content?: () => Promise<string>; cookies?: (u?: string) => Promise<{ name: string; value: string }[]> };
      if (p.cookies) {
        const fresh = (await p.cookies("https://goplay.su")).map((c) => `${c.name}=${c.value}`).join("; ");
        if (fresh && fresh !== jar) await saveCookieJar(fresh, env);
      }
      const html = p.content ? await p.content() : "";
      if (html.length >= 2000 && !html.includes("Generating Access Token")) return html;
      console.log(`[goplay] sesión trajo wall/contenido corto (${html.length}B)`);
    } finally {
      await (session.browser as { close?: () => Promise<void> }).close?.();
    }
  }

  // 3) Directo (hoy el fingerprint lo mata — queda por si GoPlay relaja).
  try {
    const r = await netFetch("goplay", url, {
      headers: {
        "User-Agent": CHROME_UA,
        Accept: "text/html,*/*;q=0.8",
        "Accept-Language": "es-ES,es;q=0.9",
        Cookie: jar,
        Referer: `${GOPLAY_BASE}/`,
      },
      signal: AbortSignal.timeout(12000),
      redirect: "follow",
    });
    if (r.ok) {
      const text = await r.text();
      if (text.length >= 2000 && !text.includes("Generating Access Token")) return text;
    }
  } catch {
    /* noop */
  }
  return "";
}

// ═════════════════════════════════════════════════════════════════════════
// Streams: captura de la m3u8 del player (Chrome real)
// ═════════════════════════════════════════════════════════════════════════

export interface GoplayStreamCapture {
  /** master/variant m3u8 (la petición del JW Player). */
  m3u8: string;
  /** URLs de video/mp4 vistas en la red (fallback por orden). */
  urls: string[];
}

/** Resuelve el stream de la página de episodio con el player real:
 *  abre Chrome, ignora ads, espera a que JW pida su m3u8 y la devuelve.
 *  Cacheada en KV 25 min (los masters vencen rápido). */
export async function resolveEpisodeStream(
  epUrl: string,
  cacheKey: string,
  env: Env
): Promise<GoplayStreamCapture | null> {
  if (!env.BROWSER) return null;
  const kv = env.STREAM_CACHE;
  const ck = `gplay:stream:${cacheKey}`;
  if (kv) {
    const cached = (await cacheGet(ck, kv)) as GoplayStreamCapture | null;
    if (cached?.m3u8 || cached?.urls?.length) return cached;
  }

  let { cookie: jar } = await readJar(env);
  if (!jar) jar = await mintJar(env);

  const capture = (await withBrowserLock(async () => {
    const seen: string[] = [];
    const opened = await openGoplay(epUrl, env, { jar });
    if (!opened) return null;
    try {
      const page = opened.page as unknown as {
        on: (ev: string, fn: (arg: unknown) => void) => void;
      };
      const grab = (candidate: unknown) => {
        const u = String(candidate || "");
        if (/\.m3u8/i.test(u) && !u.includes("proxySeg")) seen.push(u);
        else if (/\.mp4(\?|$)/i.test(u)) seen.push(u);
      };
      page.on("request", (arg: unknown) => grab((arg as { url?: () => string })?.url?.()));
      page.on("response", (arg: unknown) => grab((arg as { url?: () => string })?.url?.()));
      // El player resuelve su nextdata cifrado y pide el master m3u8 al
      // arrancar; 20s generosos para no cortar carga lenta.
      await new Promise((r) => setTimeout(r, 20000));
      const m3u8 = seen.find((u) => /\.m3u8/i.test(u)) || "";
      if (!seen.length) return null;
      return { m3u8, urls: seen } satisfies GoplayStreamCapture;
    } catch (e) {
      console.log(`[goplay] captura ${epUrl}: ${String(e).slice(0, 160)}`);
      return null;
    } finally {
      await (opened.browser as { close?: () => Promise<void> }).close?.();
    }
  }).catch(() => null)) as GoplayStreamCapture | null;

  if (capture && kv) {
    await cacheSet(
      ck,
      capture,
      capture.m3u8 ? STREAM_TTL : STREAM_MISS_TTL,
      kv
    );
  }
  return capture;
}

// ═════════════════════════════════════════════════════════════════════════
// Diagnóstico (/debug-goplay)
// ═════════════════════════════════════════════════════════════════════════

export async function gplayProbe(env: Env): Promise<{
  jarFrom: string;
  browser: boolean;
  cfbr: boolean;
  ok: boolean;
  note: string;
}> {
  const { cookie, from } = await readJar(env);
  const browser = browserBindingReady(env);
  const cfbr = browserRenderingReady(env);
  if (!cookie && !browser) {
    return { jarFrom: "none", browser, cfbr, ok: false, note: "sin jar ni mint" };
  }
  const html = await fetchHtmlGoplay(goUrl("/browse?page=1"), env);
  const ok = html.length >= 2000 && !html.includes("Generating Access Token");
  return {
    jarFrom: from,
    browser,
    cfbr,
    ok,
    note: ok
      ? `ok (${html.length} bytes)`
      : "fail: revisa GOPLAY_COOKIES/binding BROWSER en los logs del Worker",
  };
}
