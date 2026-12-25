import { MANIFEST } from "../manifest";
import { SOURCES } from "../registry";
import { Env } from "../lib/types";
import { json } from "../lib/http";
import { cacheSet } from "../lib/cache";
import { denoBaseFromEnv, relayEnabledFromEnv } from "../lib/hosts";
import { mediaflowFromEnv } from "../lib/mediaflow";
import { browserRenderingReady } from "../lib/render";
import { TMDB_BASE, tmdbKey } from "../lib/tmdb/client";

// ---------------------------------------------------------------------------
// /debug - estado de configuración, sin red. Con ?check=1 además comprueba que
// TMDB, KV y el proxy de Deno responden. La ruta es pública: nunca devuelve
// valores de secretos ni direcciones, solo set/not set/invalid y errores genéricos.
// ---------------------------------------------------------------------------

const CHECK_KEY = "debug:check:v1";
/** Limita el abuso de ?check=1 (60 s es el mínimo que admite KV). */
const CHECK_TTL = 60;
const CHECK_TIMEOUT_MS = 5000;

type Check = {
  ok: boolean;
  ms: number;
  error?: string;
  /** Solo en deno: estado de RELAY_ENABLED en ese servicio. */
  relay?: "enabled" | "disabled";
};
type NetChecks = { at: string; tmdb: Check; deno: Check };

type State = "set" | "not set" | "invalid";
type Finding = { state: State; warning?: string };

const isHttpUrl = (v: string): boolean => {
  try {
    return /^https?:$/.test(new URL(v).protocol);
  } catch {
    return false;
  }
};
const HEX32 = /^[0-9a-f]{32}$/i;

/** Formato esperado de cada variable de texto: devuelve el problema o null.
 *  Solo avisa (no bloquea nada) y nunca incluye el valor en el mensaje. */
const FORMATS = {
  TMDB_KEY: (v) =>
    HEX32.test(v)
      ? null
      : v.startsWith("eyJ")
        ? "parece un token v4; hace falta la clave v3 (32 hexadecimales)"
        : "no parece una clave v3 (32 hexadecimales)",
  FETCH_PROXY_URL: (v) =>
    !isHttpUrl(v)
      ? "no es una URL http(s) válida"
      : /\/fetch\/?$/.test(v)
        ? null
        : "no termina en /fetch",
  MEDIAFLOW_URL: (v) => (isHttpUrl(v) ? null : "no es una URL http(s) válida"),
  MEDIAFLOW_API_PASSWORD: () => null,
  RELAY_ENABLED: (v) =>
    /^(true|false)$/i.test(v)
      ? null
      : "solo admite true o false; con otro valor el relay queda apagado",
  CF_ACCOUNT_ID: (v) =>
    HEX32.test(v) ? null : "no parece un id de cuenta (32 hexadecimales)",
  CF_API_TOKEN: () => null,
} satisfies Record<string, (v: string) => string | null>;

type VarName = keyof typeof FORMATS;
const VAR_NAMES = Object.keys(FORMATS) as VarName[];

function inspectVar(name: VarName, raw: unknown): Finding {
  if (raw == null) return { state: "not set" };
  // relayEnabledFromEnv acepta el booleano (true sin comillas en wrangler.toml).
  if (name === "RELAY_ENABLED" && typeof raw === "boolean")
    return { state: "set" };
  if (typeof raw !== "string")
    return { state: "invalid", warning: `${name}: debe ser texto (¿faltan comillas?)` };
  const v = raw.trim();
  if (!v) return { state: "not set" };
  const problem = FORMATS[name](v);
  return problem
    ? { state: "invalid", warning: `${name}: ${problem}` }
    : { state: "set" };
}

function inspectKv(kv: unknown): Finding {
  if (!kv) return { state: "not set" };
  const k = kv as Partial<KVNamespace>;
  return typeof k.get === "function" && typeof k.put === "function"
    ? { state: "set" }
    : { state: "invalid", warning: "STREAM_CACHE: no es un namespace KV" };
}

/** Valida env y devuelve además una copia `safe` sin valores de tipo erróneo,
 *  para que los helpers que hacen .trim() no tumben el diagnóstico. */
function inspectEnv(env: Env) {
  const vars = {} as Record<VarName, Finding>;
  const text = {} as Record<VarName, string>;
  for (const name of VAR_NAMES) {
    const raw: unknown = env[name];
    vars[name] = inspectVar(name, raw);
    text[name] =
      typeof raw === "string" || typeof raw === "boolean" && name === "RELAY_ENABLED"
        ? String(raw)
        : "";
  }
  const kv = inspectKv(env.STREAM_CACHE);
  const safe = {
    ...text,
    STREAM_CACHE: kv.state === "set" ? env.STREAM_CACHE : undefined,
  } as Env;
  return { vars, kv, safe };
}

function configWarnings({ vars, kv, safe }: ReturnType<typeof inspectEnv>): string[] {
  const out = [...Object.values(vars), kv].flatMap((f) => f.warning ?? []);
  const missing = (name: VarName) => vars[name].state === "not set";
  const relay = relayEnabledFromEnv(safe);
  if (missing("TMDB_KEY"))
    out.push("Falta TMDB_KEY: sin catálogo ni fichas de TMDB");
  if (kv.state === "not set")
    out.push("Falta el binding STREAM_CACHE: no se cachea nada");
  if (missing("FETCH_PROXY_URL"))
    out.push("Falta FETCH_PROXY_URL: el HTML de las fuentes no pasa por Deno");
  if (!missing("MEDIAFLOW_URL") && !relay)
    out.push("MEDIAFLOW_URL está definida, pero RELAY_ENABLED no es true");
  if (relay && missing("FETCH_PROXY_URL") && missing("MEDIAFLOW_URL"))
    out.push("RELAY_ENABLED es true, pero no hay proxy de Deno ni mediaflow");
  if (missing("CF_ACCOUNT_ID") !== missing("CF_API_TOKEN"))
    out.push(
      `Browser Rendering: falta ${missing("CF_ACCOUNT_ID") ? "CF_ACCOUNT_ID" : "CF_API_TOKEN"}`
    );
  return out;
}

/** Ejecuta una comprobación con techo de tiempo. El detalle del error no se
 *  devuelve ni se registra: puede contener la URL con la api_key. */
async function runCheck(
  fn: (signal: AbortSignal) => Promise<Omit<Check, "ms">>
): Promise<Check> {
  const t0 = Date.now();
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Omit<Check, "ms">>((resolve) => {
    timer = setTimeout(() => {
      resolve({ ok: false, error: "timeout" });
      ctrl.abort();
    }, CHECK_TIMEOUT_MS);
  });
  try {
    const res = await Promise.race([fn(ctrl.signal), timeout]);
    return { ...res, ms: Date.now() - t0 };
  } catch {
    return { ok: false, error: "request failed", ms: Date.now() - t0 };
  } finally {
    clearTimeout(timer);
  }
}

function checkTmdb(env: Env): Promise<Check> {
  return runCheck(async (signal) => {
    const key = tmdbKey(env);
    if (!key) return { ok: false, error: "not configured" };
    // fetch y no netFetch: netFetch registra la URL, que lleva la api_key.
    const r = await fetch(
      `${TMDB_BASE}/configuration?api_key=${encodeURIComponent(key)}`,
      { signal }
    );
    await r.body?.cancel();
    if (r.ok) return { ok: true };
    return {
      ok: false,
      error: r.status === 401 ? "invalid key" : `HTTP ${r.status}`,
    };
  });
}

/** /hls sin ?u= no toca ningún proveedor: 400 "invalid url" si el relay está
 *  activo y 503 "relay disabled" si no. Otra respuesta no es de nuestro proxy. */
function checkDeno(env: Env): Promise<Check> {
  return runCheck(async (signal) => {
    const base = denoBaseFromEnv(env);
    if (!base) return { ok: false, error: "not configured" };
    const r = await fetch(`${base}/hls`, { signal });
    const body = await r.text();
    if (r.status === 400 && body.includes("invalid url"))
      return { ok: true, relay: "enabled" };
    if (r.status === 503 && body.includes("relay disabled"))
      return { ok: true, relay: "disabled" };
    return { ok: false, error: `unexpected HTTP ${r.status}` };
  });
}

async function runChecks(env: Env) {
  const kv = env.STREAM_CACHE;
  let cached: NetChecks | null = null;
  // La lectura de la caché de resultados es a la vez la prueba de KV.
  const kvCheck = await runCheck(async () => {
    if (!kv) return { ok: false, error: "not configured" };
    const raw = await kv.get(CHECK_KEY);
    if (raw) cached = JSON.parse(raw) as NetChecks;
    return { ok: true };
  });
  const hit = cached as NetChecks | null;
  if (hit) return { ...hit, cached: true, kv: kvCheck };

  const [tmdb, deno] = await Promise.all([checkTmdb(env), checkDeno(env)]);
  const net: NetChecks = { at: new Date().toISOString(), tmdb, deno };
  if (kvCheck.ok) await cacheSet(CHECK_KEY, net, CHECK_TTL, kv);
  return { ...net, cached: false, kv: kvCheck };
}

export async function debugStatus(url: URL, env: Env): Promise<Response> {
  const config = inspectEnv(env);
  const { vars, kv, safe } = config;
  const relay = relayEnabledFromEnv(safe) ? "enabled" : "disabled";
  const warnings = configWarnings(config);
  const checks =
    url.searchParams.get("check") === "1" ? await runChecks(safe) : undefined;
  if (checks?.deno.relay && checks.deno.relay !== relay)
    warnings.push(
      `RELAY_ENABLED no coincide: Worker ${relay}, Deno ${checks.deno.relay}`
    );

  const version = env.CF_VERSION_METADATA;
  return json({
    version: MANIFEST.version,
    deploy: version
      ? { id: version.id, tag: version.tag, timestamp: version.timestamp }
      : null,
    tmdbKey: vars.TMDB_KEY.state,
    kvBinding: kv.state,
    fetchProxy: vars.FETCH_PROXY_URL.state,
    relay,
    mediaflow: {
      url: vars.MEDIAFLOW_URL.state,
      password: vars.MEDIAFLOW_API_PASSWORD.state,
      active: !!mediaflowFromEnv(safe),
    },
    browserRendering: {
      accountId: vars.CF_ACCOUNT_ID.state,
      token: vars.CF_API_TOKEN.state,
      active: browserRenderingReady(safe),
    },
    sources: { total: SOURCES.length, ids: SOURCES.map((s) => s.prefix) },
    warnings,
    ...(checks ? { checks } : {}),
  });
}
