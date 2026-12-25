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
  let val: string | null;
  try {
    val = await kv.get(key);
  } catch (e) {
    console.log(`[cache] KV read failed for ${key}: ${e}`);
    return null;
  }
  if (!val) return null;
  try {
    return JSON.parse(val);
  } catch {
    // Sin el error: su mensaje incluye un trozo del contenido.
    console.log(`[cache] JSON inválido en ${key}`);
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

