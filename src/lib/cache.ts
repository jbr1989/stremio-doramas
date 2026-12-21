export const TTL = {
  catalog: 10 * 60, // 10 min (seconds for KV)
  meta: 2 * 60 * 60, // 2 hr
  /** Ficha vacía ({meta: null}): la API falló o la fuente no la tiene.
   *  Castigo corto — 2 h de null tras un fallo puntual deja la ficha muerta. */
  metaNeg: 10 * 60,
  stream: 30 * 60, // 30 min
};

export async function cacheGet(
  key: string,
  kv: KVNamespace | undefined
): Promise<unknown> {
  if (!kv) return null;
  try {
    const val = await kv.get(key);
    return val ? JSON.parse(val) : null;
  } catch {
    return null;
  }
}

export async function cacheSet(
  key: string,
  data: unknown,
  ttlSec: number,
  kv: KVNamespace | undefined
) {
  if (!kv) return;
  try {
    await kv.put(key, JSON.stringify(data), { expirationTtl: ttlSec });
  } catch (e) {
    console.log(`[cache] KV write failed for ${key}: ${e}`);
  }
}

