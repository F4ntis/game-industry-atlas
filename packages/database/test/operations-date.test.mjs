import assert from "node:assert/strict";
import test from "node:test";
import {normalizeDateOnly} from "../src/operations.ts";

test("normalizes PostgreSQL DATE strings and ISO timestamp strings", () => {
  assert.equal(normalizeDateOnly("2025-03-08"), "2025-03-08");
  assert.equal(normalizeDateOnly("2024-02-29"), "2024-02-29");
  assert.equal(normalizeDateOnly("2025-03-08T23:59:59.000Z"), "2025-03-08");
  assert.equal(normalizeDateOnly(new Date("2025-03-08T23:59:59.000Z")), "2025-03-08");
});

test("rejects malformed or impossible calendar dates instead of silently publishing them", () => {
  for (const value of [
    "",
    "2025-3-08",
    "2025-03-8",
    "2025-02-29",
    "2025-13-01",
    "2025-00-10",
    "2025-04-31",
    "not-a-date",
    "2025-03-08 invalid",
  ]) {
    assert.equal(normalizeDateOnly(value), null, value);
  }
  assert.equal(normalizeDateOnly(null), null);
  assert.equal(normalizeDateOnly(new Date("invalid")), null);
});
