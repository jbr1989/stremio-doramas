import { describe, it, expect } from "vitest";
import { classifyEmbedHost, isDoodHost, isChallengeHost, isVoeEmbed } from "../../shared/stream-hosts";

describe("classifyEmbedHost", () => {
  it("descartados y desactivados → external (enlace, sin resolver)", () => {
    expect(classifyEmbedHost("https://ok.ru/videoembed/123").verdict).toBe("external");
    expect(classifyEmbedHost("https://bysevepoin.com/e/abc123").verdict).toBe("external");
    expect(classifyEmbedHost("https://bysekoze.com/e/abc123").verdict).toBe("external");
    expect(classifyEmbedHost("https://lulustream.com/e/abc123").verdict).toBe("external");
    expect(classifyEmbedHost("https://lulu.st/e/abc123").verdict).toBe("external");
    expect(classifyEmbedHost("https://primeload.co/embed/abc123").verdict).toBe("external");
    expect(classifyEmbedHost("https://vk.com/video_ext.php?oid=1&id=2").verdict).toBe("external");
  });

  it("validados, parciales y pendientes → resolve", () => {
    expect(classifyEmbedHost("https://voe.sx/e/abcdef").verdict).toBe("resolve");
    expect(classifyEmbedHost("https://streamwish.to/e/abc").verdict).toBe("resolve");
    expect(classifyEmbedHost("https://mixdrop.top/e/abc").verdict).toBe("resolve");
    expect(classifyEmbedHost("https://ds2play.com/e/abc").verdict).toBe("resolve");
    expect(classifyEmbedHost("https://savefiles.com/abc").verdict).toBe("resolve");
    expect(classifyEmbedHost("https://drive.google.com/file/d/x").verdict).toBe("resolve");
  });

  it("subdominios cuentan; subcadenas no", () => {
    expect(classifyEmbedHost("https://www.voe.sx/e/abcdef").verdict).toBe("resolve");
    expect(classifyEmbedHost("https://notvoe.sx/e/abcdef").verdict).toBe("unknown");
    expect(classifyEmbedHost("https://ok.ru.evil.example/videoembed/1").verdict).toBe("unknown");
  });

  it("host fuera de la lista → unknown", () => {
    expect(classifyEmbedHost("https://embedwish.xyz/e/abc").verdict).toBe("unknown");
    expect(classifyEmbedHost("https://item.link/abc").verdict).toBe("unknown");
    expect(classifyEmbedHost("https://example.com/x").verdict).toBe("unknown");
    expect(classifyEmbedHost("no es una url").verdict).toBe("unknown");
  });

  it("isDoodHost: familia Dood resoluble, sin subcadenas", () => {
    for (const h of ["do7go.com", "playmogo.com", "dood.la", "doodstream.com", "ds2play.com", "dsvplay.com", "https://dood.la/e/abc"]) expect(isDoodHost(h)).toBe(true);
    for (const h of ["dood-evil.com", "evildood.example", "dood.attacker.com", "evil-dood.com", "dood.xyz", "streamwish.to", "cloudatacdn.com"]) expect(isDoodHost(h)).toBe(false);
  });

  it("isChallengeHost: dominio exacto o subdominio", () => {
    for (const h of ["do7go.com", "www.playmogo.com", "dsvplay.com"]) expect(isChallengeHost(h)).toBe(true);
    for (const h of ["evil-do7go.com", "do7go.com.evil.example", "streamwish.to"]) expect(isChallengeHost(h)).toBe(false);
  });
  it("isVoeEmbed: solo embed de voe.sx", () => {
    expect(isVoeEmbed("https://voe.sx/e/sbkdfn6ud5b3")).toBe(true);
    expect(isVoeEmbed("https://bysevepoin.com/e/sbkdfn6ud5b3")).toBe(false);
  });
});
