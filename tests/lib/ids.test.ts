import { describe, expect, it } from "vitest";
import { isTmdbId, parseTmdbId } from "../../src/lib/tmdb";
import { isImdbId, parseImdbId } from "../../src/lib/identity/imdb";
import { parseSeasonEpisode } from "../../src/lib/identity/seriesIdentity";

describe("ids", () => {
  it("isTmdbId y parseTmdbId", () => {
    expect(isTmdbId("tmdb:123")).toBe(true);
    expect(isTmdbId("tmdb:123:1:2")).toBe(true);
    expect(isTmdbId("tmdb:abc")).toBe(false);
    expect(isTmdbId("x:tmdb:1")).toBe(false);

    expect(parseTmdbId("tmdb:123")).toEqual({ id: 123, s: 0, e: 0 });
    expect(parseTmdbId("tmdb:123:2:5")).toEqual({ id: 123, s: 2, e: 5 });
    expect(parseTmdbId("tmdb:123:2")).toBeNull();
    expect(parseTmdbId("otro")).toBeNull();
  });

  it("isImdbId y parseImdbId", () => {
    expect(isImdbId("tt1234567")).toBe(true);
    expect(isImdbId("tt1234567:2:5")).toBe(true);
    expect(isImdbId("tt12345")).toBe(false);

    expect(parseImdbId("tt1234567")).toEqual({
      imdbId: "tt1234567",
      season: 1,
      episode: 1,
    });
    expect(parseImdbId("tt1234567:2:5")).toEqual({
      imdbId: "tt1234567",
      season: 2,
      episode: 5,
    });
    expect(parseImdbId("tt1234567:3")).toEqual({
      imdbId: "tt1234567",
      season: 3,
      episode: 1,
    });
    expect(parseImdbId("malo")).toBeNull();
  });

  it("parseSeasonEpisode cubre tmdb y slugs con -SxE", () => {
    expect(parseSeasonEpisode("tt1234567")).toEqual({ s: 1, e: 1 });
    expect(parseSeasonEpisode("tt1234567:1:5")).toEqual({ s: 1, e: 5 });
    expect(parseSeasonEpisode("tt1234567:2:5")).toEqual({ s: 2, e: 5 });
    expect(parseSeasonEpisode("tt1234567:3")).toEqual({ s: 3, e: 1 });
    expect(parseSeasonEpisode("tmdb:123:2:5")).toEqual({ s: 2, e: 5 });
    expect(parseSeasonEpisode("tmdb:123")).toEqual({ s: 1, e: 1 });
    expect(parseSeasonEpisode("tmdb:123:0:0")).toEqual({ s: 1, e: 1 });
    expect(parseSeasonEpisode("dflix:slug-1x2")).toEqual({ s: 1, e: 2 });
    expect(parseSeasonEpisode("dsub:serie-3x10")).toEqual({ s: 3, e: 10 });
    expect(parseSeasonEpisode("dyt:slug-sin-patron")).toEqual({ s: 1, e: 1 });
  });
});