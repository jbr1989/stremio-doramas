import { describe, it, expect } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/lib/types";
import { escapeHtml, wantsHtml } from "../src/routes/install";

const env = {} as unknown as Env;
const get = (path: string, headers: Record<string, string> = {}) =>
  worker.fetch(new Request("https://addon.example" + path, { headers }), env);

describe("página de instalación", () => {
  it("/install devuelve HTML con la URL del manifest y el enlace stremio://", async () => {
    const r = await get("/install");
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toContain("text/html");
    const body = await r.text();
    expect(body).toContain("https://addon.example/manifest.json");
    expect(body).toContain("stremio://addon.example/manifest.json");
    expect(body).toContain("prefers-color-scheme: dark");
    expect(r.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("/ redirige a /install cuando el navegador acepta text/html", async () => {
    const r = await get("/", { Accept: "text/html,application/xhtml+xml" });
    expect(r.status).toBe(302);
    expect(r.headers.get("Location")).toBe("https://addon.example/install");
  });

  it("/ sigue devolviendo el manifest JSON para clientes que no piden HTML", async () => {
    const r = await get("/", { Accept: "application/json" });
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toContain("application/json");
    const json = (await r.json()) as { logo: string };
    expect(json.logo).toBe("https://addon.example/logo.png");
  });

  it("/manifest.json sigue siendo JSON aunque el navegador lo pida", async () => {
    const r = await get("/manifest.json", { Accept: "text/html" });
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toContain("application/json");
  });

  it("escapa caracteres HTML", () => {
    expect(escapeHtml('<a href="x">&\'</a>')).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;");
  });

  it("wantsHtml detecta la cabecera Accept", () => {
    expect(wantsHtml(new Request("https://x", { headers: { Accept: "text/html" } }))).toBe(true);
    expect(wantsHtml(new Request("https://x", { headers: { Accept: "*/*" } }))).toBe(false);
  });
});
