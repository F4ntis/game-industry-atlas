#!/usr/bin/env node
import { appendFile } from "node:fs/promises";
import pg from "pg";

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
const requiredMigrations = [
  "001_core.sql",
  "002_industry_intelligence.sql",
  "003_source_import_candidates.sql",
  "004_franchise_graph.sql",
  "005_candidate_publication.sql",
  "006_country_reference_evidence.sql",
  "007_game_lineage_relations.sql",
  "008_news_editorial_events.sql",
  "009_game_lineage_bulk_import.sql",
  "010_igdb_discovery_candidates.sql",
];

async function setOutput(name, value) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (outputPath) await appendFile(outputPath, name + "=" + value + "\n", "utf8");
}

async function skip(reason) {
  console.log("IGDB staging skipped: " + reason);
  await setOutput("eligible", "false");
}

async function main() {
  if (!databaseUrl?.trim()) {
    throw new Error("DATABASE_URL is required for IGDB source preflight.");
  }
  if (!process.env.IGDB_CLIENT_ID?.trim() || !process.env.IGDB_CLIENT_SECRET?.trim()) {
    await skip("IGDB client credentials are not configured.");
    return;
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    max: 1,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 5_000,
    application_name: "gia-igdb-source-preflight",
  });

  try {
    const schema = await pool.query(
      "SELECT to_regclass('gia.schema_migrations')::text AS migrations_table",
    );
    if (!schema.rows[0]?.migrations_table) {
      await skip("database migrations have not been initialized.");
      return;
    }

    const appliedRows = await pool.query(
      "SELECT migration_id FROM gia.schema_migrations WHERE migration_id = ANY($1::text[])",
      [requiredMigrations],
    );
    const applied = new Set(appliedRows.rows.map((row) => row.migration_id));
    const missing = requiredMigrations.filter((migration) => !applied.has(migration));
    if (missing.length) {
      await skip("required schema migrations are missing: " + missing.join(", ") + ".");
      return;
    }

    const sourceResult = await pool.query(
      "SELECT enabled, redistribution_status, policy_reviewed_at " +
      "FROM gia.data_sources WHERE source_key = $1 LIMIT 1",
      ["igdb-api-v4"],
    );
    const source = sourceResult.rows[0];
    if (!source) {
      await skip("the IGDB source is not registered.");
      return;
    }
    if (!source.enabled) {
      await skip("the IGDB source is disabled in the source registry.");
      return;
    }
    if (!["allowed", "conditional"].includes(source.redistribution_status) || source.policy_reviewed_at === null) {
      await skip("the IGDB source policy has not been reviewed and approved for research staging.");
      return;
    }

    console.log("IGDB source policy, database schema and server-side credentials are ready.");
    await setOutput("eligible", "true");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  // Do not log credentials, connection strings or provider response bodies.
  console.error(error instanceof Error ? error.message : "IGDB source preflight failed.");
  process.exitCode = 1;
});
