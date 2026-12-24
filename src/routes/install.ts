import { MANIFEST } from "../manifest";

// Página HTML de instalación. Sin CORS: es para navegadores, no para la API.
// El origen sale del request, igual que el logo y el manifest, así que no hace
// falta ninguna variable de entorno.

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

// Una petición del navegador acepta text/html; los clientes que piden JSON
// (Stremio y similares) no, y siguen recibiendo el manifest.
export function wantsHtml(request: Request): boolean {
  return (request.headers.get("Accept") || "").includes("text/html");
}

export function installPage(url: URL): Response {
  const manifestUrl = `${url.origin}/manifest.json`;
  // stremio:// espera el host y la ruta sin el esquema https://.
  const stremioUrl = `stremio://${url.host}/manifest.json`;
  const name = escapeHtml(MANIFEST.name);
  const version = escapeHtml(MANIFEST.version);
  const manifestEsc = escapeHtml(manifestUrl);
  const stremioEsc = escapeHtml(stremioUrl);

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name} — Instalar</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 640px; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; color: #222; }
  h1 { font-size: 1.5rem; margin-bottom: .25rem; }
  .muted { color: #666; font-size: .9rem; }
  .row { display: flex; gap: .5rem; margin: 1rem 0; }
  input { flex: 1; padding: .5rem; font: inherit; font-family: monospace; }
  button, .btn { padding: .5rem 1rem; font: inherit; cursor: pointer; border: 1px solid #888; border-radius: 4px; background: #f4f4f4; text-decoration: none; color: #222; }
  .btn-primary { background: #7b5cff; color: #fff; border-color: #7b5cff; display: inline-block; }
</style>
</head>
<body>
<h1>${name}</h1>
<p class="muted">Versión ${version}</p>
<p>Instala el addon en Stremio con el botón, o copia la URL del manifest y pégala en Stremio → Addons → «Instalar desde URL».</p>
<p><a class="btn btn-primary" href="${stremioEsc}">Instalar en Stremio</a></p>
<div class="row">
  <input id="manifest" type="text" readonly value="${manifestEsc}">
  <button type="button" id="copy">Copiar URL</button>
</div>
<p class="muted"><a href="/manifest.json">Ver manifest (JSON)</a></p>
<script>
  (function () {
    var btn = document.getElementById("copy");
    var input = document.getElementById("manifest");
    btn.addEventListener("click", function () {
      input.select();
      var done = function () { btn.textContent = "Copiado"; };
      if (navigator.clipboard) {
        navigator.clipboard.writeText(input.value).then(done, function () { document.execCommand("copy"); done(); });
      } else {
        document.execCommand("copy");
        done();
      }
    });
  })();
</script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}