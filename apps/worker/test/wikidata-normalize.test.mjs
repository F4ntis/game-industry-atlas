import assert from "node:assert/strict";
import test from "node:test";
import { normalizeWikidataOrganizations } from "../src/connectors/wikidata/normalize.ts";

const binding = (qid, kind, extra = {}) => ({
  item: { value: "http://www.wikidata.org/entity/" + qid },
  itemLabel: { value: "Example Studio" },
  kind: { value: "http://www.wikidata.org/entity/" + kind },
  ...extra,
});

test("merges a QID classified as both developer and publisher", () => {
  const rows = [
    binding("Q12345", "Q210167", {
      countryCode: { value: "PL" },
      countryLabel: { value: "Poland" },
      inception: { value: "+2012-04-03T00:00:00Z", datatype: "http://www.w3.org/2001/XMLSchema#dateTime" },
    }),
    binding("Q12345", "Q1137109", {
      countryCode: { value: "PL" },
      countryLabel: { value: "Poland" },
    }),
  ];

  const [candidate] = normalizeWikidataOrganizations(rows);

  assert.equal(candidate.sourceExternalId, "Q12345");
  assert.deepEqual(candidate.candidateRoles, ["developer", "publisher"]);
  assert.equal(candidate.candidateData.countryIso2, "PL");
  assert.equal(candidate.candidateData.countryName, "Poland");
  assert.equal(candidate.candidateData.inceptionDate, "2012-04-03");
  assert.equal(candidate.candidateSha256.length, 64);
});

test("deduplicates countries deterministically and sorts the QID result", () => {
  const rows = [
    binding("Q20", "Q210167", { countryCode: { value: "US" } }),
    binding("Q10", "Q1137109", { countryCode: { value: "GB" } }),
    binding("Q20", "Q210167", { countryCode: { value: "CA" } }),
  ];

  const candidates = normalizeWikidataOrganizations(rows);

  assert.deepEqual(candidates.map((candidate) => candidate.sourceExternalId), ["Q10", "Q20"]);
  assert.equal(candidates[1].candidateData.countryIso2, "CA");
  assert.deepEqual(candidates[1].candidateData.alternateCountryCodes, ["US"]);
});

test("rejects malformed QIDs, unsupported classes, empty labels and invalid dates", () => {
  const rows = [
    {
      ...binding("not-a-qid", "Q210167"),
    },
    binding("Q30", "Q999999"),
    { ...binding("Q31", "Q210167"), itemLabel: { value: "   " } },
    binding("Q32", "Q210167", { inception: { value: "+2020-00-00T00:00:00Z" } }),
  ];

  const candidates = normalizeWikidataOrganizations(rows);
  assert.deepEqual(candidates.map((candidate) => candidate.sourceExternalId), ["Q32"]);
  assert.equal(candidates[0].candidateData.inceptionDate, null);
});

test("hash is deterministic for the same normalized source data", () => {
  const rows = [binding("Q777", "Q210167", { countryCode: { value: "PL" } })];
  const first = normalizeWikidataOrganizations(rows)[0];
  const second = normalizeWikidataOrganizations(rows)[0];

  assert.equal(first.candidateSha256, second.candidateSha256);
});
