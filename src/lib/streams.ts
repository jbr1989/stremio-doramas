export function makeStreamDeduper() {
  const streams: any[] = [];
  const seen = new Set<string>();
  const add = (s: {
    url?: string;
    externalUrl?: string;
    [k: string]: unknown;
  }) => {
    const k = s.url || s.externalUrl;
    if (k && !seen.has(k)) {
      seen.add(k);
      streams.push(s);
    }
  };
  return { add, streams };
}

/** Ejecuta fn sobre items con concurrencia máxima `limit` (pool de workers).
 *  Los resultados mantienen el orden original de los items (out[i] = resultado
 *  de fn(items[i])), así que el consumo posterior es determinista.
 *  Uso principal: extraer N embeds en paralelo sin pasarse del wall-clock
 *  del Worker ni golpear a los origins con concurrencia descontrolada. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  const n = Math.max(0, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: n }, worker));
  return out;
}

/** Resuelve con rechazo si la promesa no termina dentro de `ms` (techo por
 *  fuente/chequeo; no cancela el trabajo en vuelo). */
export function withTimeout<T>(p: Promise<T>, ms: number, tag: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, rej) =>
      setTimeout(() => rej(new Error(`${tag}: timeout ${ms}ms`)), ms)
    ),
  ]);
}

/**
 * Clave de agrupación de "binge" (behaviorHints.bingeGroup). Única fuente de
 * verdad: solo prefijo de fuente + familia de extractor/formato. Nunca incluir
 * contentId, serverName, epSlug ni datos de episodio.
 */
export function bingeGroupOf(prefix: string, family: string): string {
  return `${prefix}-${family}`;
}
