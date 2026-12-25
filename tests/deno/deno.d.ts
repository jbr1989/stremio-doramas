// Tipo mínimo del global de Deno: tests/deno/handler.test.ts importa deno/routes/
// y tsc no carga los tipos de ese runtime (los reales los valida `deno check`).
declare const Deno: { env: { get(key: string): string | undefined } };
