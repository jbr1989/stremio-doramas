import { Env } from "../lib/types";
import { json } from "../lib/http";
import {
  buildCatalogAllTmdb,
  buildCatalogAllTmdbResult,
  collectCatalogAll,
  parseBudget,
  parseCoverBudget,
  parsePositiveInt,
} from "../services/catalogAll";

// ---------------------------------------------------------------------------
// Handlers HTTP de /catalog-all, /catalog-all-tmdb y
// /catalog-all-tmdb-result. Toda la lógica (fan-out de catálogos,
// enriquecimiento TMDB y cobertura) vive en services/catalogAll.ts; aquí solo
// se leen los query params y se serializa la respuesta.
// ---------------------------------------------------------------------------

export async function catalogAll(url: URL, env: Env): Promise<Response> {
  const { status, data } = await collectCatalogAll(
    url.searchParams.get("source"),
    env
  );
  return json(data, status);
}

export async function catalogAllTmdb(
  url: URL,
  env: Env
): Promise<Response> {
  const { status, data } = await buildCatalogAllTmdb(
    {
      source: url.searchParams.get("source"),
      budget: parseBudget(url.searchParams.get("budget")),
    },
    env
  );
  return json(data, status);
}

export async function catalogAllTmdbResult(
  url: URL,
  env: Env
): Promise<Response> {
  const { status, data } = await buildCatalogAllTmdbResult(
    {
      source: url.searchParams.get("source"),
      budget: parseBudget(url.searchParams.get("budget")),
      cover: parseCoverBudget(url.searchParams.get("cover")),
      tmdb: parsePositiveInt(url.searchParams.get("tmdb")),
      limit: parsePositiveInt(url.searchParams.get("limit")),
    },
    env
  );
  return json(data, status);
}
