import { describe, expect, it } from "vitest";
import { json, safeDecode, shortUrl } from "../../src/lib/http";

describe("http helpers", () => {
  it("safeDecode decodifica y no lanza con secuencias malformadas", () => {
    expect(safeDecode("hola%20mundo")).toBe("hola mundo");
    expect(safeDecode("a%2Fb")).toBe("a/b");
    expect(safeDecode("%ZZ")).toBe("%ZZ");
    expect(safeDecode("%")).toBe("%");
    expect(safeDecode("%2")).toBe("%2");
  });

  it("json responde JSON con CORS y status", async () => {
    const res = json({ ok: 1 });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(await res.json()).toEqual({ ok: 1 });

    const err = json({ error: "x" }, 500);
    expect(err.status).toBe(500);
  });

  it("shortUrl recorta URLs largas", () => {
    const long = "https://example.com/" + "a".repeat(300);
    const out = shortUrl(long);
    expect(out.length).toBeLessThan(long.length);
    expect(out.endsWith("…")).toBe(true);
    expect(shortUrl("https://a.com")).toBe("https://a.com");
  });
});