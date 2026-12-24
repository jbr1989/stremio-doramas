// Cabeceras de navegador para el servicio Deno (relays HLS/MP4 y reintentos).
// Copia del contrato de src/lib/http.ts: mantener CHROME_UA y MOBILE_UA
// idénticos en ambos lados (runtimes distintos, no pueden importarse).

export type HeaderProfile = "desktop" | "mobile";

export const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";

// Perfil de escritorio: UA Chrome + Client Hints coherentes (Mobile ?0).
// Perfil móvil: solo UA iPhone; sin Client Hints para no contradecir el UA.
export function browserHeaders(
  profile: HeaderProfile,
  referer?: string,
): Record<string, string> {
  const h: Record<string, string> = {
    "Accept": "*/*",
    "Accept-Language": "es-MX,es;q=0.9,en-US;q=0.8,en;q=0.7",
    "Accept-Encoding": "gzip, deflate, br",
  };
  if (profile === "desktop") {
    h["User-Agent"] = CHROME_UA;
    h["Sec-CH-UA"] = '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"';
    h["Sec-CH-UA-Mobile"] = "?0";
    h["Sec-CH-UA-Platform"] = '"Windows"';
    h["Sec-Fetch-Dest"] = "empty";
    h["Sec-Fetch-Mode"] = "cors";
    h["Sec-Fetch-Site"] = "cross-site";
  } else {
    h["User-Agent"] = MOBILE_UA;
  }
  if (referer) h["Referer"] = referer;
  return h;
}
