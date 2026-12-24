import { describe, it, expect } from "vitest";
import { STREAM_HOSTS } from "../../shared/stream-hosts";
import { hlsHostAllowed, doodMp4HostAllowed } from "../../shared/hosts";

// Invariante: todo CDN que la política del Worker considera reproducible
// (validado/parcial/pendiente) debe ser descargable por el relay Deno.
// Si falla, o se añade el host a la allowlist de shared/hosts.ts o se
// marca como desactivado/descartado en shared/stream-hosts.ts.
describe("invariante relay ↔ política", () => {
  const active = STREAM_HOSTS.filter(
    (e) => e.status !== "descartado" && e.status !== "desactivado"
  );

  for (const e of active.filter((x) => x.uses.includes("cdn") && x.uses.includes("hls"))) {
    for (const d of e.domains) {
      it(`${e.family}: ${d} pasa hlsHostAllowed`, () => {
        expect(hlsHostAllowed(d)).toBe(true);
      });
    }
  }

  for (const e of active.filter((x) => x.uses.includes("cdn") && x.uses.includes("mp4"))) {
    for (const d of e.domains) {
      it(`${e.family}: ${d} pasa doodMp4HostAllowed`, () => {
        expect(doodMp4HostAllowed(d)).toBe(true);
      });
    }
  }
});
