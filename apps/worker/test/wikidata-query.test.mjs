import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWikidataOrganizationQuery,
  getLastWikidataQid,
} from "../src/connectors/wikidata/query.ts";

test("builds the v2 SPARQL query for video game developers and publishers", () => {
  const query = buildWikidataOrganizationQuery(120);

  assert.match(query, /wd:Q210167/);
  assert.match(query, /wd:Q1137109/);
  assert.ok(query.includes('FILTER(LANG(?candidateLabel) = "en")'));
  assert.ok(query.includes("GROUP BY ?item"));
  assert.match(query, /ORDER BY STR\(\?item\)/);
  assert.match(query, /LIMIT 120/);
});

test("uses a QID cursor rather than OFFSET pagination", () => {
  const query = buildWikidataOrganizationQuery(100, "Q12345");

  assert.match(query, /FILTER\(STR\(\?item\) > "http:\/\/www\.wikidata\.org\/entity\/Q12345"\)/);
  assert.doesNotMatch(query, /OFFSET/);
});

test("rejects unsafe page sizes and malformed cursors", () => {
  assert.throws(() => buildWikidataOrganizationQuery(0), /between 1 and 500/);
  assert.throws(() => buildWikidataOrganizationQuery(501), /between 1 and 500/);
  assert.throws(() => buildWikidataOrganizationQuery(20, "Q1\" } UNION { ?s ?p ?o"), /valid QID/);
});

test("extracts the last valid QID from a page", () => {
  const last = getLastWikidataQid([
    { item: { value: "http://www.wikidata.org/entity/Q3" } },
    { item: { value: "http://www.wikidata.org/entity/Q8" } },
    { item: { value: "not a QID" } },
  ]);

  assert.equal(last, "Q8");
  assert.equal(getLastWikidataQid([]), null);
});
