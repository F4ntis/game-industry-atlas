import assert from "node:assert/strict";
import test from "node:test";
import {
  listAwardResults,
  listGameReleaseCalendar,
  listPublishedNews,
} from "../src/operations.ts";

function executorWithRows(rows) {
  let dataRead = false;
  return {
    async query(sql) {
      if (sql.includes("SELECT count(")) {
        return { rows: [{ total: String(rows.length) }] };
      }
      assert.equal(dataRead, false, "each read model should execute one page query");
      dataRead = true;
      return { rows };
    },
  };
}

test("award source URLs are omitted when their scheme is not public HTTP(S)", async () => {
  const result = await listAwardResults({}, executorWithRows([{
    id: "award-1",
    program_name: "Example Awards",
    edition_label: "2025",
    award_year: 2025,
    category_name: "Best game",
    nominee_name: "Example Game",
    nominee_kind: "game",
    outcome: "winner",
    source_name: "Example Source",
    source_url: "javascript:alert(1)",
  }]));

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].sourceUrl, null);
});

test("news canonical and evidence URLs are both omitted when invalid", async () => {
  const result = await listPublishedNews({}, executorWithRows([{
    id: "news-1",
    headline: "Example headline",
    summary: null,
    canonical_url: "data:text/html,<script>alert(1)</script>",
    source_name: "Example Source",
    source_url: "file:///private/evidence.pdf",
    source_published_at: null,
    event_date: null,
    detected_at: new Date("2026-12-31T12:00:00.000Z"),
    related_game: null,
  }]));

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].canonicalUrl, null);
  assert.equal(result.items[0].sourceUrl, null);
});

test("release evidence URLs do not fall back to an unsanitized source value", async () => {
  const result = await listGameReleaseCalendar({}, executorWithRows([{
    id: "release-1",
    game_title: "Example Game",
    platform_name: "PC",
    country_name: null,
    release_date: "2026-12-31",
    date_precision: "day",
    release_status: "confirmed",
    edition_name: null,
    source_name: "Example Source",
    source_url: "javascript:alert(1)",
  }]));

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].sourceUrl, null);
});

test("valid public evidence URLs lose credentials, query strings and fragments", async () => {
  const result = await listAwardResults({}, executorWithRows([{
    id: "award-2",
    program_name: "Example Awards",
    edition_label: "2025",
    award_year: 2025,
    category_name: "Best game",
    nominee_name: "Example Game",
    nominee_kind: "game",
    outcome: "winner",
    source_name: "Example Source",
    source_url: "https://user:password@example.org/evidence?token=secret#private",
  }]));

  assert.equal(result.items[0].sourceUrl, "https://example.org/evidence");
});
