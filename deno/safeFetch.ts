// fetch con allowlist en cada salto. Con redirect: "follow", un host permitido
// (o su HTML) podría llevar al relay a pedir cualquier destino.

const MAX_REDIRECTS = 5;

export class HostNotAllowedError extends Error {
  constructor(target: string) {
    super(`host not allowed: ${target}`);
    this.name = "HostNotAllowedError";
  }
}

/** Valida la URL inicial y cada redirección antes de pedirla. Devuelve también
 *  la URL final, base para resolver las rutas relativas de una playlist.
 *  Lanza HostNotAllowedError si algún salto no cumple `allowed`. */
export async function fetchAllowed(
  target: string,
  init: RequestInit,
  allowed: (u: URL) => boolean
): Promise<{ res: Response; url: string }> {
  let u = new URL(target);
  for (let hop = 0; ; hop++) {
    if (!allowed(u)) throw new HostNotAllowedError(u.origin);
    const res = await fetch(u.href, { ...init, redirect: "manual" });
    const location = [301, 302, 303, 307, 308].includes(res.status) ? res.headers.get("location") : null;
    if (!location) return { res, url: u.href };
    await res.body?.cancel();
    if (hop >= MAX_REDIRECTS) throw new Error("too many redirects");
    u = new URL(location, u);
  }
}
