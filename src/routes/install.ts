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

const STYLE = `
  :root { color-scheme: light dark; --accent: #7b5cff; --accent-2: #4f8cff; --bg: #f5f6fb; --card: #ffffff; --text: #1d1d28; --muted: #6b6b7b; --line: #d9dbe6; --field: #f0f1f7; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #0f0f14; --card: #1a1a22; --text: #ececf3; --muted: #9a9aab; --line: #33333f; --field: #101016; }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1.5rem;
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    background: radial-gradient(1200px 600px at 50% -10%, color-mix(in srgb, var(--accent) 22%, transparent), transparent), var(--bg);
    color: var(--text); line-height: 1.5;
  }
  .card {
    width: 100%; max-width: 520px; background: var(--card); border: 1px solid var(--line);
    border-radius: 16px; padding: 2rem; box-shadow: 0 10px 30px rgba(0,0,0,.12);
    text-align: center;
  }
  .logo { width: 88px; height: 88px; border-radius: 20px; margin: 0 auto 1rem; display: block; object-fit: cover; box-shadow: 0 6px 18px rgba(123,92,255,.35); }
  h1 { font-size: 1.6rem; margin: 0; letter-spacing: -.01em; }
  .version { display: inline-block; margin-top: .4rem; padding: .15rem .6rem; border-radius: 999px; font-size: .8rem; color: var(--muted); border: 1px solid var(--line); }
  p.lead { color: var(--muted); margin: 1rem 0 1.5rem; }
  .install {
    display: inline-flex; align-items: center; justify-content: center; gap: .5rem; width: 100%;
    padding: .85rem 1rem; border-radius: 12px; font-weight: 600; font-size: 1rem;
    color: #fff; text-decoration: none; background: linear-gradient(135deg, var(--accent), var(--accent-2));
    box-shadow: 0 8px 20px rgba(123,92,255,.3); transition: transform .08s ease, filter .15s ease;
  }
  .install:hover { filter: brightness(1.06); }
  .install:active { transform: translateY(1px); }
  .divider { display: flex; align-items: center; gap: .75rem; color: var(--muted); font-size: .85rem; margin: 1.5rem 0 1rem; }
  .divider::before, .divider::after { content: ""; flex: 1; height: 1px; background: var(--line); }
  .label { display: block; text-align: left; font-size: .85rem; color: var(--muted); margin-bottom: .4rem; }
  .row { display: flex; gap: .5rem; }
  input {
    flex: 1; min-width: 0; padding: .7rem .8rem; border-radius: 10px; font: inherit; font-size: .9rem;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    color: var(--text); background: var(--field); border: 1px solid var(--line);
  }
  button.copy {
    padding: .7rem 1rem; border-radius: 10px; font: inherit; font-weight: 600; cursor: pointer;
    color: var(--text); background: var(--field); border: 1px solid var(--line); white-space: nowrap;
  }
  button.copy:hover { border-color: var(--accent); }
  button.copy.done { color: #fff; background: #16a34a; border-color: #16a34a; }
  .steps { text-align: left; color: var(--muted); font-size: .9rem; margin: 1.5rem 0 0; padding-left: 1.2rem; }
  .steps li { margin: .3rem 0; }
  .footer { margin-top: 1.5rem; font-size: .85rem; }
  .footer a { color: var(--accent); text-decoration: none; }
  .footer a:hover { text-decoration: underline; }
`;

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
<meta name="color-scheme" content="light dark">
<title>${name} · Instalar</title>
<style>${STYLE}</style>
</head>
<body>
<main class="card">
  <img class="logo" src="${escapeHtml(url.origin)}/logo.png" alt="">
  <h1>${name}</h1>
  <span class="version">v${version}</span>
  <p class="lead">Añade el addon a Stremio en un clic o copia la URL del manifest.</p>

  <a class="install" href="${stremioEsc}">Instalar en Stremio</a>

  <div class="divider">o copia la URL</div>

  <label class="label" for="manifest">URL del manifest</label>
  <div class="row">
    <input id="manifest" type="text" readonly value="${manifestEsc}">
    <button type="button" class="copy" id="copy">Copiar</button>
  </div>

  <ol class="steps">
    <li>Abre Stremio y ve a <strong>Addons</strong>.</li>
    <li>Pulsa en <strong>Instalar desde URL</strong> (o usa el botón de arriba).</li>
    <li>Pega la URL del manifest y confirma.</li>
  </ol>

  <p class="footer"><a href="/manifest.json">Ver manifest (JSON)</a></p>
</main>
<script>
  (function () {
    var btn = document.getElementById("copy");
    var input = document.getElementById("manifest");
    var reset = function () { setTimeout(function () { btn.textContent = "Copiar"; btn.classList.remove("done"); }, 1800); };
    var done = function () { btn.textContent = "¡Copiada!"; btn.classList.add("done"); reset(); };
    btn.addEventListener("click", function () {
      input.select();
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