// Google Drive (preview): el Worker resuelve la descarga directa. El MP4 no va firmado
// por IP, así que Stremio puede seguir el enlace a Google sin pasar por ningún relay.
import { CHROME_UA } from "./http";

export function driveFileId(embed: string): string | null {
  const m = embed.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : null;
}

/** Formulario del aviso de escaneo de virus: confirm y uuid. */
export function driveConfirmFrom(html: string): { confirm: string; uuid: string | null } | null {
  const c = html.match(/name="confirm" value="([^"]+)"/);
  if (!c) return null;
  const u = html.match(/name="uuid" value="([^"]+)"/);
  return { confirm: c[1], uuid: u ? u[1] : null };
}

/** URL directa del archivo, o null si no es público o Google cambió el formato. */
export async function extractDriveStream(embed: string): Promise<string | null> {
  const id = driveFileId(embed);
  if (!id) return null;
  const base = "https://drive.usercontent.google.com/download?id=" + id + "&export=download";
  const r = await fetch(base, { headers: { "User-Agent": CHROME_UA }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) return null;
  if (!(r.headers.get("content-type") || "").includes("text/html")) {
    await r.body?.cancel();
    return base;
  }
  const c = driveConfirmFrom(await r.text());
  if (!c) return null;
  return base + "&confirm=" + encodeURIComponent(c.confirm) + (c.uuid ? "&uuid=" + encodeURIComponent(c.uuid) : "");
}
