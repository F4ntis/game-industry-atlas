#!/usr/bin/env node
import { appendFile } from "node:fs/promises";
import pg from "pg";

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
const requiredMigrations = [
  "001_core.sql",
  "002_industry_intelligence.sql",
  "003_source_import_candidates.sql",
];

async function setOutput(name, value) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (outputPath) await appendFile(outputPath, name + "=" + value + "\n", "utf8");
}

function skip(reason) {
  console.log("Wikidata staging skipped: " + reason);
  return setOutput("eligible", "false");
}

async function main() {
  if (!databaseUrl?.trim()) {
    throw new Error("DATABASE_URL is required for the source preflight.");
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    max: 1,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 5_000,
    application_name: "gia-wikidata-source-preflight",
  });

  try {
    const schema = await pool.query<{
      migrations_table: string | null;
    }>(
      "SELECT to_regclass('gia.schema_migrations')::text AS migrations_table",
    );
    if (!schema.rows[0]?.migrations_table) {
      await skip("database migrations have not been initialized.");
      return;
    }

    const appliedRows = await pool.query<{ migration_id: string }>(
      "SELECT migration_id FROM gia.schema_migrations WHERE migration_id = ANY($1::text[])",
      [requiredMigrations],
    );
    const applied = new Set(appliedRows.rows.map((row) => row.migration_id));
    const missing = requiredMigrations.filter((migration) => !applied.has(migration));
    if (missing.length) {
      await skip("required schema migrations are missing: " + missing.join(", ") + ".");
      return;
    }

    const sourceResult = await pool.query<{
      enabled: boolean;
      redistribution_status: string;
      policy_reviewed_at: Date | string | null;
    }>(
      "SELECT enabled, redistribution_status, policy_reviewed_at " +
      "FROM gia.data_sources WHERE source_key = $1 LIMIT 1",
      ["wikidata-wdqs-v2"],
    );
    const source = sourceResult.rows[0];
    if (!source) {
      await skip("the Wikidata source is not registered.");
      return;
    }
    if (!source.enabled) {
      await skip("the Wikidata source is disabled in the source registry.");
      return;
    }
    if (source.redistribution_status !== "allowed" || source.policy_reviewed_at === null) {
      await skip("the Wikidata source policy has not been reviewed and approved for redistribution.");
      return;
    }

    console.log("Wikidata source policy and candidate schema are ready.");
    await setOutput("eligible", "true");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  // Avoid printing driver connection strings or provider response contents.
  console.error(error instanceof Error ? error.message : "Wikidata source preflight failed.");
  process.exitCode = 1;
});
