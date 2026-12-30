#!/usr/bin/env node
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { continents, getCountryDataList } from "countries-list";
import { seedCountryReferenceOnClient } from "../src/country-reference.ts";

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl?.trim()) {
  console.error("DATABASE_URL is required. No country data was imported.");
  process.exit(2);
}

function getInstalledDatasetVersion() {
  const require = createRequire(import.meta.url);
  let current = path.dirname(require.resolve("countries-list"));
  while (true) {
    const packageFile = path.join(current, "package.json");
    if (existsSync(packageFile)) {
      const metadata = JSON.parse(readFileSync(packageFile, "utf8"));
      if (
        (metadata.name === "countries-list" || metadata.name === "countries") &&
        typeof metadata.version === "string"
      ) return metadata.version;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error("Unable to resolve the installed countries-list package version.");
}

const datasetVersion = getInstalledDatasetVersion();
if (datasetVersion !== "3.4.1") {
  throw new Error("Expected countries-list 3.4.1; found " + datasetVersion + ".");
}

const records = getCountryDataList()
  .filter((country) => country.userAssigned !== true)
  .map((country) => {
    const continent = continents[country.continent];
    if (!continent) throw new Error("Unknown continent code for " + country.iso2 + ".");
    return {
      iso2: country.iso2,
      iso3: country.iso3,
      nameEn: country.name,
      regionName: continent,
    };
  })
  .sort((a, b) => a.iso2.localeCompare(b.iso2));

if (records.length < 190 || records.length > 300) {
  throw new Error("Unexpected country dataset size; refusing to import it.");
}
const payloadSha256 = createHash("sha256").update(JSON.stringify(records)).digest("hex");
const attribution =
  "countries-list 3.4.1, © 2014 Annexare Studio, MIT License. " +
  "Dataset repository: https://github.com/annexare/Countries";

const pool = new Pool({
  connectionString: databaseUrl,
  max: 1,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 5_000,
  application_name: "gia-country-reference-seed",
});
const client = await pool.connect();

try {
  // Register source as disabled/unknown. Never overwrite an existing human policy.
  await client.query(
    "INSERT INTO gia.data_sources " +
    "(source_key, display_name, source_category, base_url, terms_url, license_name, license_url, " +
    "access_model, redistribution_status, raw_retention_mode, attribution_required, attribution_text, enabled) " +
    "VALUES ('annexare-countries-list', 'Annexare Countries List (npm)', 'community', " +
    "'https://github.com/annexare/Countries', " +
    "'https://github.com/annexare/Countries/blob/main/README.md', 'MIT', " +
    "'https://github.com/annexare/Countries/blob/main/LICENSE', 'public_page', 'unknown', " +
    "'hash_only', true, $1, false) ON CONFLICT (source_key) DO NOTHING",
    [attribution],
  );

  await client.query("BEGIN");
  const sourceResult = await client.query(
    "SELECT id, enabled, redistribution_status, policy_reviewed_at, license_name, " +
    "attribution_required, attribution_text FROM gia.data_sources " +
    "WHERE source_key = 'annexare-countries-list' FOR UPDATE",
  );
  const source = sourceResult.rows[0];
  if (
    !source ||
    !source.enabled ||
    source.redistribution_status !== "allowed" ||
    source.policy_reviewed_at === null ||
    String(source.license_name ?? "").trim().toUpperCase() !== "MIT" ||
    (source.attribution_required && !String(source.attribution_text ?? "").trim())
  ) {
    await client.query("ROLLBACK");
    console.log("Country source registered, but import is disabled by the source policy.");
    console.log("Review the pinned dataset licence and DATA_LICENSES.md before enabling import.");
    console.log(
      "After approval, set enabled = true, redistribution_status = 'allowed' and " +
      "policy_reviewed_at = now() for source_key = 'annexare-countries-list', then rerun.",
    );
  } else {
    const result = await seedCountryReferenceOnClient(client, source.id, {
    sourceVersion: datasetVersion,
    evidenceUrl: "https://www.npmjs.com/package/countries-list/v/3.4.1",
    payloadSha256,
    records,
  });
  await client.query("COMMIT");
  console.log("Country reference import completed.");
  console.log("Countries seen: " + result.recordsSeen);
  console.log("Created: " + result.recordsCreated);
  console.log("Updated: " + result.recordsUpdated);
  console.log("Unchanged: " + result.recordsSkipped);
    console.log("Evidence links added: " + result.fieldEvidenceLinks);
    console.log("Ingestion run: " + result.ingestionRunId);
  }
} catch (error) {
  await client.query("ROLLBACK").catch(() => undefined);
  console.error(error instanceof Error ? error.message : "Country reference import failed.");
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
