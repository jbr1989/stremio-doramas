import { describe, expect, it } from "vitest";
import { relayBaseFromEnv, relayEnabledFromEnv } from "../../src/lib/hosts";

const FETCH = "https://proxy.deno.dev/fetch";

describe("RELAY_ENABLED", () => {
  it("desactivado por defecto: ausente, vacío o distinto de true", () => {
    expect(relayEnabledFromEnv({} as any)).toBe(false);
    expect(relayEnabledFromEnv(undefined)).toBe(false);
    expect(relayEnabledFromEnv({ RELAY_ENABLED: "" } as any)).toBe(false);
    expect(relayEnabledFromEnv({ RELAY_ENABLED: "1" } as any)).toBe(false);
    expect(relayEnabledFromEnv({ RELAY_ENABLED: "false" } as any)).toBe(false);
  });
  it("true (sin distinguir mayúsculas ni espacios) lo activa", () => {
    expect(relayEnabledFromEnv({ RELAY_ENABLED: "true" } as any)).toBe(true);
    expect(relayEnabledFromEnv({ RELAY_ENABLED: "  TRUE " } as any)).toBe(true);
  });
});

describe("relayBaseFromEnv", () => {
  it("vacía con relay desactivado, aunque FETCH_PROXY_URL esté puesta", () => {
    expect(relayBaseFromEnv({ FETCH_PROXY_URL: FETCH } as any)).toBe("");
  });
  it("base del Deno con relay activado", () => {
    expect(relayBaseFromEnv({ FETCH_PROXY_URL: FETCH, RELAY_ENABLED: "true" } as any)).toBe("https://proxy.deno.dev");
  });
});
