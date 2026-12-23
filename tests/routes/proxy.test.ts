import { describe, expect, it } from "vitest";
import { proxyM3u8 } from "../../src/routes/proxy";

describe("proxyM3u8", () => {
  it("400 si falta el parámetro url", async () => {
    const u = new URL("http://worker/proxy/m3u8");
    const r = await proxyM3u8(new Request(u.toString()), u);
    expect(r.status).toBe(400);
  });
});
