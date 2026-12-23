import { describe, expect, it } from "vitest";
import { SOURCES } from "../../src/registry";

// Prueba en vivo: llama a cada fuente ACTIVA contra su sitio real.
// No corre en el CI ni en "npm test" (depende de la red y de sitios que caen).
// Uso: LIVE=1 npm run test:live
// Variables opcionales: FETCH_PROXY_URL (relay Deno), TMDB_KEY.
const LIVE = process.env.LIVE === "1";

const env: any = {
  FETCH_PROXY_URL: process.env.FETCH_PROXY_URL || "",
  TMDB_KEY: process.env.TMDB_KEY || "",
};

describe.skipIf(!LIVE)("fuentes en vivo", () => {
  it.each(SOURCES.map((s) => [s.prefix, s] as const))(
    "%s: catálogo, meta y streams",
    async (_prefix, source) => {
      const cat = await source.getCatalog({}, env);
      expect(cat.metas.length, "catálogo vacío").toBeGreaterThan(0);

      const id = cat.metas[0].id;
      const got = await source.getMeta(id, env.TMDB_KEY, env);
      expect(got.meta, "meta null para " + id).toBeTruthy();
      expect(got.meta!.name, "meta sin nombre").toBeTruthy();

      const video = (got.meta as any).videos?.[0];
      if (!video) return; // película o sin episodios listados: nada más que probar
      const st = await source.getStreams(video.id, env);
      expect(Array.isArray(st.streams)).toBe(true);
      console.log(`[live] ${source.prefix}: ${st.streams.length} streams para ${video.id}`);
    },
    120_000
  );
});
