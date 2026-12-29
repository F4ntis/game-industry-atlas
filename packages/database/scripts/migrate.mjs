#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(SCRIPT_DIR, "../migrations");
const LOCK_KEY = "714720261229";
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("DATABASE_URL is required. Copy .env.example and start the local PostGIS service.");
  process.exit(2);
}

function checksum(content) {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

async function listMigrations() {
  const names = (await fs.readdir(MIGRATIONS_DIR))
    .filter((name) => /^\d{3}_[a-z0-9_]+\.sql$/.test(name))
    .sort();

  if (names.length === 0) throw new Error("No database migration files were found.");

  return Promise.all(names.map(async (name) => {
    const content = await fs.readFile(path.join(MIGRATIONS_DIR, name), "utf8");
    return { id: name, content, checksum: checksum(content) };
  }));
}

async function main() {
  const pool = new Pool({
    connectionString: DATABASE_URL,
    max: 1,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 5_000,
    application_name: "gia-migration-runner",
  });
  const client = await pool.connect();
  let lockAcquired = false;

  try {
    await client.query("SELECT pg_advisory_lock($1::bigint)", [LOCK_KEY]);
    lockAcquired = true;
    await client.query("CREATE SCHEMA IF NOT EXISTS gia");
    await client.query(
      "CREATE TABLE IF NOT EXISTS gia.schema_migrations (" +
      "migration_id text PRIMARY KEY, checksum_sha256 char(64) NOT NULL, " +
      "applied_at timestamptz NOT NULL DEFAULT now(), " +
      "execution_ms integer NOT NULL CHECK (execution_ms >= 0))",
    );

    const migrations = await listMigrations();
    const recorded = await client.query(
      "SELECT migration_id, checksum_sha256 FROM gia.schema_migrations ORDER BY migration_id",
    );
    const recordedById = new Map(recorded.rows.map((row) => [row.migration_id, row.checksum_sha256]));

    for (const migration of migrations) {
      const previousChecksum = recordedById.get(migration.id);
      if (previousChecksum && previousChecksum !== migration.checksum) {
        throw new Error(
          "Migration " + migration.id + " has changed after it was applied. " +
          "Create a new migration; never edit an applied migration.",
        );
      }
    }

    if (process.argv.includes("--status")) {
      for (const migration of migrations) {
        const applied = recordedById.get(migration.id) === migration.checksum;
        console.log((applied ? "APPLIED  " : "PENDING  ") + migration.id);
      }
      return;
    }

    for (const migration of migrations) {
      if (recordedById.has(migration.id)) continue;

      const startedAt = performance.now();
      await client.query("BEGIN");
      try {
        await client.query("SET LOCAL search_path TO gia, public");
        await client.query(migration.content);
        const executionMs = Math.max(0, Math.round(performance.now() - startedAt));
        await client.query(
          "INSERT INTO gia.schema_migrations (migration_id, checksum_sha256, execution_ms) VALUES ($1, $2, $3)",
          [migration.id, migration.checksum, executionMs],
        );
        await client.query("COMMIT");
        console.log("APPLIED  " + migration.id + "  (" + executionMs + " ms)");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }

    console.log("Database migrations are up to date.");
  } finally {
    if (lockAcquired) {
      await client.query("SELECT pg_advisory_unlock($1::bigint)", [LOCK_KEY]).catch(() => undefined);
    }
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Database migration failed:", error instanceof Error ? error.message : "unknown error");
  process.exitCode = 1;
});
