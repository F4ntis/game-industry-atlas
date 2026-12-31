import assert from "node:assert/strict";
import test from "node:test";
import { trustedClientAddress } from "../lib/trusted-client-address.ts";

const endpoint = "https://gia.example/api/desktop/prices";

function makeRequest(headers = {}) {
  return new Request(endpoint, { headers });
}

test("does not trust client-supplied proxy headers by default", () => {
  assert.equal(trustedClientAddress(makeRequest({
    "cf-connecting-ip": "203.0.113.10",
    "x-real-ip": "198.51.100.20",
  }), undefined), "unknown");
});

test("uses only the explicitly configured proxy header", () => {
  assert.equal(trustedClientAddress(makeRequest({
    "cf-connecting-ip": "203.0.113.10",
    "x-real-ip": "198.51.100.20",
  }), "cf-connecting-ip"), "203.0.113.10");
  assert.equal(trustedClientAddress(makeRequest({
    "cf-connecting-ip": "203.0.113.10",
    "x-real-ip": "198.51.100.20",
  }), "x-real-ip"), "198.51.100.20");
});

test("rejects unsupported, invalid, oversized and comma-separated proxy values", () => {
  assert.equal(trustedClientAddress(makeRequest({ "x-forwarded-for": "203.0.113.10" }), "x-forwarded-for"), "unknown");
  assert.equal(trustedClientAddress(makeRequest({ "cf-connecting-ip": "not-an-ip" }), "cf-connecting-ip"), "unknown");
  assert.equal(trustedClientAddress(makeRequest({ "cf-connecting-ip": "203.0.113.10, 10.0.0.1" }), "cf-connecting-ip"), "unknown");
  assert.equal(trustedClientAddress(makeRequest({ "cf-connecting-ip": "a".repeat(65) }), "cf-connecting-ip"), "unknown");
  assert.equal(trustedClientAddress(makeRequest(), "cf-connecting-ip"), "unknown");
});
