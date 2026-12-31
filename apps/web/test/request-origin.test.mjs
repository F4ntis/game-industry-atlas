import assert from "node:assert/strict";
import test from "node:test";
import { isSameOriginMutation } from "../lib/request-origin.ts";

const endpoint = "https://gia.example/api/review/approve";

function mutation(headers = {}) {
  return new Request(endpoint, { method: "POST", headers });
}

test("accepts an exact same-origin Origin header", () => {
  assert.equal(isSameOriginMutation(mutation({
    Origin: "https://gia.example",
    "Sec-Fetch-Site": "same-origin",
  })), true);
});

test("rejects a foreign, null or path-bearing Origin", () => {
  for (const origin of [
    "https://evil.example",
    "null",
    "https://gia.example/extra",
    "http://gia.example",
  ]) {
    assert.equal(isSameOriginMutation(mutation({ Origin: origin })), false, origin);
  }
});

test("rejects same-site sibling origins and cross-site Fetch Metadata", () => {
  assert.equal(isSameOriginMutation(mutation({
    Origin: "https://admin.gia.example",
    "Sec-Fetch-Site": "same-site",
  })), false);
  assert.equal(isSameOriginMutation(mutation({
    Origin: "https://gia.example",
    "Sec-Fetch-Site": "cross-site",
  })), false);
});

test("when Origin is absent, requires explicit same-origin Fetch Metadata", () => {
  assert.equal(isSameOriginMutation(mutation({ "Sec-Fetch-Site": "same-origin" })), true);
  assert.equal(isSameOriginMutation(mutation({ "Sec-Fetch-Site": "same-site" })), false);
  assert.equal(isSameOriginMutation(mutation({ "Sec-Fetch-Site": "cross-site" })), false);
  assert.equal(isSameOriginMutation(mutation()), false);
});
