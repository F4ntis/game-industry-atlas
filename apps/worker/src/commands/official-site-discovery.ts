#!/usr/bin/env node
import { closeDatabasePool, getDatabasePool } from "@gia/database";
import { stageOfficialPageObservationsOnClient } from "@gia/database/official-pages";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { PoolClient } from "pg";
import { fetchOfficialPagesMetadata, OfficialSiteError, validateOfficialPageUrl } from "../connectors/official-sites/client.ts";
import { normalizeOfficialPage } from "../connectors/official-sites/normalize.ts";

type Options = {
  mode: "preview" | "stage";
  sourceKey: string;
  entityKind: "organization_unit" | "game";
  entityId: string;
  urls: string[];
  help: boolean;
};

const ADVISORY_LOCK_CLASS = 17011973;
const ENTITY_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseOptions(args: string[]): Options {
  const values = new Map<string, string[]>();
  const known = new Set(["--preview", "--stage", "--source-key", "--entity-kind", "--entity-id", "--url", "--help"]);
  for (let index = 0; index < args.length; index += 1) {
    const current = args[index];
    if (!known.has(current)) throw new Error("Unknown argument: " + current);
    if (current === "--preview" || current === "--stage" || current === "--help") {
      const entries = values.get(current) ?? [];
      entries.push("true");
      values.set(current, entries);
      continue;
    }
    const value = args[index + 1];
    if (!value || value.startsWith("--")) throw new Error(current + " requires a value.");
    const entries = values.get(current) ?? [];
    entries.push(value);
    values.set(current, entries);
    index += 1;
  }
  if (values.has("--preview") && values.has("--stage")) throw new Error("Choose either --preview or --stage.");
  if (values.has("--help")) return { mode: values.has("--stage") ? "stage" : "preview", sourceKey: "", entityKind: "game", entityId: "", urls: [], help: true };
  const one = (key: string) => {
    const entries = values.get(key) ?? [];
    if (entries.length !== 1) throw new Error(key + " must be supplied exactly once.");
    return entries[0];
  };
  const mode = values.has("--stage") ? "stage" : "preview";
  const sourceKey = one("--source-key").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{1,79}$/.test(sourceKey)) throw new Error("--source-key is invalid.");
  const entityKind = one("--entity-kind");
  if (entityKind !== "organization_unit" && entityKind !== "game") {
    throw new Error("--entity-kind must be organization_unit or game.");
  }
  const entityId = one("--entity-id");
  if (!ENTITY_ID_PATTERN.test(entityId)) throw new Error("--entity-id must be a UUID.");
  const urls = values.get("--url") ?? [];
  if (urls.length < 1 || urls.length > 10) throw new Error("Supply between 1 and 10 --url values.");
  if (new Set(urls).size !== urls.length) throw new Error("Duplicate --url values are not allowed.");
  return { mode, sourceKey, entityKind, entityId, urls, help: values.has("--help") };
}

function printHelp() {
  console.log([
    "Official website metadata discovery",
    "",
    "Usage:",
    "  npm run official-sites:preview -- --source-key studio-site --entity-kind organization_unit --entity-id UUID --url https://studio.example/about",
    "  npm run official-sites:stage -- --source-key studio-site --entity-kind organization_unit --entity-id UUID --url https://studio.example/about",
    "",
    "The selected source must be a reviewed, enabled official_website source with explicitly allowed redistribution rights.",
    "Every URL must be HTTPS and share the exact registered source origin. robots.txt must be accessible and permit the path.",
    "Only page metadata (title, description, canonical URL and published/modified dates) plus a SHA-256 body hash is staged.",
    "The HTML body, images, scripts, stylesheets, logos, videos, cookies and other media are never retained or fetched.",
    "Each page is fetched serially with a minimum 10-second host delay. A run is limited to 10 pages.",
    "Staged observations remain pending and their evidence rights remain unknown until a human accepts them.",
    "",
    "Options:",
    "  --preview           Fetch and inspect pages without database writes (default)",
    "  --stage             Store pending candidates and metadata-only evidence",
    "  --source-key KEY    Registered source key (required)",
    "  --entity-kind KIND  organization_unit or game (required)",
    "  --entity-id UUID    Existing canonical entity ID (required)",
    "  --url URL           Page URL on the registered source origin (repeat 1..10 times)",
    "  --help              Show this help",
  ].join("\n"));
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL is required to verify the registered source policy.");
  }

  const pool = getDatabasePool();
  const sourceResult = await pool.query<{
    id: string;
    base_url: string | null;
    enabled: boolean;
    source_category: string;
    redistribution_status: string;
    policy_reviewed_at: Date | null;
    terms_url: string | null;
    attribution_required: boolean;
    attribution_text: string | null;
  }>(
    "SELECT id, base_url, enabled, source_category, redistribution_status, policy_reviewed_at, " +
    "terms_url, attribution_required, attribution_text FROM gia.data_sources WHERE source_key = $1",
    [options.sourceKey],
  );
  const source = sourceResult.rows[0];
  if (!source) throw new Error("The requested source key is not registered.");
  if (
    !source.enabled ||
    source.source_category !== "official_website" ||
    source.redistribution_status !== "allowed" ||
    !source.policy_reviewed_at ||
    !source.terms_url ||
    !source.base_url ||
    (source.attribution_required && !source.attribution_text?.trim())
  ) {
    throw new Error("The official website source is not enabled with a reviewed allowed policy and complete terms/attribution metadata.");
  }
  const entityTable = options.entityKind === "game" ? "games" : "organization_units";
  const entityColumn = options.entityKind === "game" ? "canonical_title" : "display_name";
  const entityResult = await pool.query<{ name: string }>(
    "SELECT " + entityColumn + " AS name FROM gia." + entityTable + " WHERE id = $1::uuid",
    [options.entityId],
  );
  if (!entityResult.rows[0]) throw new Error("The canonical entity does not exist.");
  const pageUrls = options.urls.map((url) => validateOfficialPageUrl(url, source.base_url as string));

  let client: PoolClient | null = null;
  let runId: string | null = null;
  let lockAcquired = false;
  try {
    if (options.mode === "stage") {
      client = await pool.connect();
      const lock = await client.query<{ acquired: boolean }>(
        "SELECT pg_try_advisory_lock($1::integer, hashtext($2)) AS acquired",
        [ADVISORY_LOCK_CLASS, options.sourceKey],
      );
      lockAcquired = Boolean(lock.rows[0]?.acquired);
      if (!lockAcquired) throw new Error("Another official-site run is already active for this source.");
      const run = await client.query<{ id: string }>(
        "INSERT INTO gia.data_ingestion_runs (source_id, connector_key, run_kind, status, started_at) " +
        "VALUES ($1::uuid, 'official.website-pages', 'manual', 'running', now()) RETURNING id",
        [source.id],
      );
      runId = run.rows[0].id;
    }

    const fetchedPages = await fetchOfficialPagesMetadata(pageUrls, source.base_url);
    const observations = fetchedPages.map(normalizeOfficialPage);

    if (options.mode === "preview") {
      console.log(JSON.stringify({
        mode: "preview",
        sourceKey: options.sourceKey,
        sourceCategory: source.source_category,
        entityKind: options.entityKind,
        entityName: entityResult.rows[0].name,
        pagesRead: observations.length,
        metadata: observations,
        writesPerformed: false,
      }, null, 2));
      return;
    }

    if (!client || !runId) throw new Error("The official-site staging run was not initialized.");
    await client.query("BEGIN");
    try {
      const staged = await stageOfficialPageObservationsOnClient(
        client, source.id, runId, options.entityKind, options.entityId, observations,
      );
      await client.query(
        "UPDATE gia.data_ingestion_runs SET status = 'succeeded', pages_read = $2, " +
        "records_seen = $2, records_created = $3, records_updated = $4, records_skipped = $5, " +
        "records_failed = 0, finished_at = now(), cursor_after = $6::jsonb " +
        "WHERE id = $1::uuid",
        [
          runId,
          observations.length,
          staged.inserted,
          staged.refreshed,
          staged.preservedReviewed,
          JSON.stringify({ entityKind: options.entityKind, entityId: options.entityId, lastPageUrl: observations.at(-1)?.pageUrl ?? null }),
        ],
      );
      await client.query("COMMIT");
      console.log(JSON.stringify({
        mode: "stage",
        sourceKey: options.sourceKey,
        entityKind: options.entityKind,
        entityName: entityResult.rows[0].name,
        pagesRead: observations.length,
        ...staged,
        publicEntitiesCreated: 0,
        published: 0,
      }, null, 2));
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
  } catch (error) {
    if (client && runId) {
      const safeCode = error instanceof OfficialSiteError ? error.code : "official_site_run_failed";
      await client.query(
        "UPDATE gia.data_ingestion_runs SET status = 'failed', records_failed = 1, " +
        "safe_error_code = $2, safe_error_message = 'Official-site metadata run failed; inspect the source policy and page configuration.', " +
        "finished_at = now() WHERE id = $1::uuid AND status = 'running'",
        [runId, safeCode],
      ).catch(() => undefined);
    }
    throw error;
  } finally {
    if (client) {
      if (lockAcquired) {
        await client.query("SELECT pg_advisory_unlock($1::integer, hashtext($2))", [
          ADVISORY_LOCK_CLASS, options.sourceKey,
        ]).catch(() => undefined);
      }
      client.release();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main()
    .catch((error) => {
      const message = error instanceof Error ? error.message : "Official website discovery failed.";
      console.error(message.slice(0, 500));
      process.exitCode = 1;
    })
    .finally(() => closeDatabasePool().catch(() => undefined));
}
