import assert from "node:assert/strict";
import test from "node:test";
import {listMarketSecurities} from "../src/operations.ts";

test("market security results keep listing evidence separate from quote attribution", async () => {
  const calls = [];
  const executor = {
    async query(sql, params) {
      calls.push({sql, params});
      if (sql.startsWith("SELECT count(*)::text AS total")) {
        return {rows: [{total: "1"}]};
      }
      return {
        rows: [{
          id: "security-001",
          legal_name: "Example Interactive plc",
          ticker: "EXI",
          exchange_name: "London Stock Exchange",
          mic_code: "XLON",
          currency_code: "GBP",
          listing_status: "active",
          observed_value: "123.4500",
          observation_kind: "delayed_quote",
          observation_currency: "GBP",
          feed_timing: "delayed",
          observed_at: new Date("2026-12-31T16:30:00.000Z"),
          listing_source_name: "Issuer annual report",
          listing_source_url: "https://example.org/listing?private=ignored",
          source_name: "Exchange data feed",
          source_url: "https://example.org/quote?private=ignored"
        }]
      };
    }
  };

  const result = await listMarketSecurities({page: 1, pageSize: 25}, executor);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].listingSourceName, "Issuer annual report");
  assert.equal(result.items[0].listingSourceUrl, "https://example.org/listing");
  assert.equal(result.items[0].sourceName, "Exchange data feed");
  assert.equal(result.items[0].sourceUrl, "https://example.org/quote");
  assert.equal(result.items[0].observedValue, "123.4500");
  assert.match(calls[1].sql, /listing_source\.display_name AS listing_source_name/);
  assert.match(calls[1].sql, /listing_evidence\.evidence_url AS listing_source_url/);
  assert.match(calls[1].sql, /source\.display_name AS source_name/);
  assert.deepEqual(calls[1].params, [null, null, 25, 0]);
});
