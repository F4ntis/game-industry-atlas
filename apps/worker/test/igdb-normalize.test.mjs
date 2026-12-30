import assert from "node:assert/strict";
import test from "node:test";
import { normalizeIgdbCompanies, normalizeIgdbGames } from "../src/connectors/igdb/normalize.ts";

test("normalizes game metadata and keeps involved-company relationships as discovery hints", () => {
  const candidates = normalizeIgdbGames([{
    id: 501,
    name: "Synthetic Game",
    slug: "synthetic-game",
    url: "https://www.igdb.com/games/synthetic-game",
    first_release_date: 1735689600,
    game_type: { id: 0, name: "Main Game" },
    platforms: [{ id: 6, name: "PC (Microsoft Windows)" }],
    genres: [{ id: 12, name: "Role-playing (RPG)" }],
    involved_companies: [
      { company: { id: 81, name: "Synthetic Studio" }, developer: true, publisher: false },
      { company: { id: 82, name: "Synthetic Publisher" }, developer: false, publisher: true },
    ],
    cover: { url: "https://images.example.invalid/cover.jpg" },
    summary: "This long description must not be copied into research candidate metadata.",
  }]);

  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].entityKind, "game");
  assert.equal(candidates[0].sourceExternalId, "501");
  assert.equal(candidates[0].canonicalName, "Synthetic Game");
  assert.equal(candidates[0].sourceUrl, "https://www.igdb.com/games/synthetic-game");
  assert.equal(candidates[0].candidateData.firstReleaseDate, "2025-01-01");
  assert.deepEqual(candidates[0].candidateData.platforms, [{ id: 6, name: "PC (Microsoft Windows)" }]);
  assert.equal(candidates[0].candidateData.involvedCompanies.length, 2);
  assert.equal("cover" in candidates[0].candidateData, false);
  assert.equal("summary" in candidates[0].candidateData, false);
  assert.equal(candidates[0].candidateSha256.length, 64);
});

test("normalizes company candidates and strips website query strings and fragments", () => {
  const candidates = normalizeIgdbCompanies([{
    id: 900,
    name: "Synthetic Games Ltd",
    slug: "synthetic-games-ltd",
    url: "https://www.igdb.com/companies/synthetic-games-ltd",
    websites: [
      { id: 1, url: "https://studio.example.com/about?utm_source=igdb#team" },
      { id: 2, url: "javascript:alert(1)" },
      { id: 3, url: "https://user:pass@studio.example.com/private" },
    ],
    logo: { url: "https://images.example.invalid/logo.png" },
  }]);

  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].entityKind, "organization_unit");
  assert.equal(candidates[0].sourceUrl, "https://www.igdb.com/companies/synthetic-games-ltd");
  assert.deepEqual(candidates[0].candidateData.websiteCandidates, ["https://studio.example.com/about"]);
  assert.equal("logo" in candidates[0].candidateData, false);
});

test("skips malformed IDs, names and non-canonical provider URLs", () => {
  const games = normalizeIgdbGames([
    { id: -1, name: "Negative ID", slug: "negative-id" },
    { id: 2, name: "   ", slug: "empty-name" },
    { id: 3, name: "Wrong Host", slug: "wrong-host", url: "https://not-igdb.example/games/wrong-host" },
    { id: 4, name: "Invalid Slug", slug: "../bad" },
  ]);
  assert.deepEqual(games, []);
});

test("deduplicates and sorts candidate IDs deterministically", () => {
  const rows = [
    { id: 30, name: "Game 30", slug: "game-30" },
    { id: 10, name: "Game 10", slug: "game-10" },
    { id: 30, name: "Game 30", slug: "game-30" },
  ];
  const first = normalizeIgdbGames(rows);
  const second = normalizeIgdbGames(rows);
  assert.deepEqual(first.map((candidate) => candidate.sourceExternalId), ["10", "30"]);
  assert.equal(first[1].candidateSha256, second[1].candidateSha256);
});
