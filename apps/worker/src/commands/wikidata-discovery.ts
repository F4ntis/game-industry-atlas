#!/usr/bin/env node
import { closeDatabasePool, getDatabasePool } from "@gia/database";
import type { PoolClient } from "pg";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stageImportCandidates } from "@gia/database/imports";
import {
  buildWikidataOrganizationQuery,
  fetchWikidataOrganizations,
  getLastWikidataQid,
  WikidataQueryError,
  type WikidataOrganizationBinding,
} from "../connectors/wikidata/query.ts";
import { normalizeWikidataOrganizations } from "../connectors/wikidata/normalize.ts";

const SOURCE_KEY = "wikidata-wdqs-v2";
const CONNECTOR_KEY = "wikidata.organizations";
const ADVISORY_LOCK_CLASS = 17011971;
const ADVISORY_LOCK_ID = 1;
const CONTACT_URL = process.env.GIA_WIKIDATA_CONTACT || "https://github.com/F4ntis/game-industry-atlas";

type Options = {
  mode: "preview" | "stage";
  pageSize: number;
  maxPages: number;
  afterQid?: string;
  help: boolean;
};

type CollectionSummary = {
  pagesRead: number;
  recordsSeen: number;
  candidatesFound: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsSkipped: number;
  afterQid: string | null;
  samples: ReturnType<typeof normalizeWikidataOrganizations>;
};

function parseOptions(args: string[]): Options {
  const mode = args.includes("--stage") ? "stage" : "preview";
  if (args.includes("--stage") && args.includes("--preview")) {
    throw new Error("Choose either --preview or --stage");
  }

  const valueAfter = (flag: string, fallback: number): number => {
    const index = args.indexOf(flag);
    if (index < 0) return fallback;
    const value = Number(args[index + 1]);
    if (!Number.isSafeInteger(value)) throw new Error(flag + " requires an integer");
    return value;
  };

  const pageSize = valueAfter("--limit", 100);
  const maxPages = valueAfter("--pages", mode === "stage" ? 2 : 1);
  if (pageSize < 1 || pageSize > 500) throw new Error("--limit must be between 1 and 500");
  if (maxPages < 1 || maxPages > 10) throw new Error("--pages must be between 1 and 10");

  const afterIndex = args.indexOf("--after");
  const afterValue = afterIndex >= 0 ? args[afterIndex + 1] : undefined;
  if (afterIndex >= 0 && (!afterValue || !/^Q[1-9][0-9]*$/.test(afterValue))) {
    throw new Error("--after requires a valid Wikidata QID");
  }

  const knownFlags = new Set(["--preview", "--stage", "--limit", "--pages", "--after", "--help"]);
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (!knownFlags.has(argument)) throw new Error("Unknown argument: " + argument);
    if (["--limit", "--pages", "--after"].includes(argument)) index += 1;
  }

  return {
    mode,
    pageSize,
    maxPages,
    afterQid: afterValue,
    help: args.includes("--help"),
  };
}

function printHelp(): void {
  console.log([
    "Wikidata discovery worker",
    "",
    "Usage:",
    "  npm run wikidata:preview -- [--limit 100] [--pages 1] [--after Q123]",
    "  npm run wikidata:stage -- [--limit 100] [--pages 2] [--after Q123]",
    "",
    "Preview fetches and normalizes candidates without connecting to PostgreSQL.",
    "Stage records candidate metadata and source evidence in gia.source_import_candidates.",
    "Staged records remain pending review; this command never creates public organizations.",
    "",
    "Options:",
    "  --limit N   Results per Wikidata page (1..500)",
    "  --pages N   Maximum pages per run (1..10)",
    "  --after Q   Resume after a specific Wikidata QID",
    "  --help      Show this help",
  ].join("\n"));
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function lastQidIsAfter(previous: string | undefined, current: string): boolean {
  return !previous || current.localeCompare(previous, "en") > 0;
}

async function collectCandidates(
  options: Options,
  onPage: (
    bindings: WikidataOrganizationBinding[],
    candidates: ReturnType<typeof normalizeWikidataOrganizations>,
    pageNumber: number,
    lastQid: string | null,
  ) => Promise<void>,
): Promise<CollectionSummary> {
  let afterQid = options.afterQid;
  let pagesRead = 0;
  let recordsSeen = 0;
  let candidatesFound = 0;
  let recordsCreated = 0;
  let recordsUpdated = 0;
  let recordsSkipped = 0;
  const samples: CollectionSummary["samples"] = [];

  for (let pageNumber = 1; pageNumber <= options.maxPages; pageNumber += 1) {
    const query = buildWikidataOrganizationQuery(options.pageSize, afterQid);
    const bindings = await fetchWikidataOrganizations(query, CONTACT_URL);
    const candidates = normalizeWikidataOrganizations(bindings);
    const lastQid = getLastWikidataQid(bindings);

    await onPage(bindings, candidates, pageNumber, lastQid);

    pagesRead += 1;
    recordsSeen += bindings.length;
    candidatesFound += candidates.length;
    recordsSkipped += Math.max(0, bindings.length - candidates.length);
    samples.push(...candidates.slice(0, Math.max(0, 20 - samples.length)));

    if (!bindings.length || !lastQid) break;
    if (!lastQidIsAfter(afterQid, lastQid)) {
      throw new WikidataQueryError("Wikidata cursor did not advance; stopping to avoid duplicate paging", "cursor_not_advanced");
    }
    afterQid = lastQid;

    if (bindings.length < options.pageSize || pageNumber === options.maxPages) break;
    await pause(12_000);
  }

  return {
    pagesRead,
    recordsSeen,
    candidatesFound,
    recordsCreated,
    recordsUpdated,
    recordsSkipped,
    afterQid: afterQid ?? null,
    samples,
  };
}

async function runPreview(options: Options): Promise<void> {
  const summary = await collectCandidates(options, async () => undefined);
  console.log(JSON.stringify({
    mode: "preview",
    endpoint: "https://query-next.wikidata.org/sparql",
    pagesRead: summary.pagesRead,
    bindingsSeen: summary.recordsSeen,
    uniqueCandidates: summary.candidatesFound,
    skippedOrMergedRows: summary.recordsSkipped,
    nextAfterQid: summary.afterQid,
    sample: summary.samples,
    writesPerformed: false,
  }, null, 2));
}

async function createIngestionRun(client: PoolClient, afterQid?: string) {
  const source = await client.query<{ id: string; enabled: boolean }>(
    "SELECT id, enabled FROM gia.data_sources WHERE source_key = $1 LIMIT 1",
    [SOURCE_KEY],
  );
  if (!source.rows[0] || !source.rows[0].enabled) {
    throw new Error("Wikidata source is missing or disabled; apply database migrations and review its source policy");
  }

  await client.query(
    "INSERT INTO gia.source_checkpoints (source_id, connector_key) VALUES ($1, $2) " +
    "ON CONFLICT (source_id, connector_key) DO NOTHING",
    [source.rows[0].id, CONNECTOR_KEY],
  );
  const checkpoint = await client.query<{ cursor_state: { afterQid?: string } | null }>(
    "SELECT cursor_state FROM gia.source_checkpoints WHERE source_id = $1 AND connector_key = $2 FOR UPDATE",
    [source.rows[0].id, CONNECTOR_KEY],
  );

  const storedCursor = checkpoint.rows[0]?.cursor_state?.afterQid;
  const initialCursor = afterQid ?? storedCursor;
  const run = await client.query<{ id: string }>(
    "INSERT INTO gia.data_ingestion_runs (" +
    "source_id, connector_key, run_kind, status, cursor_before, started_at" +
    ") VALUES ($1, $2, $3, 'running', $4::jsonb, now()) RETURNING id",
    [
      source.rows[0].id,
      CONNECTOR_KEY,
      initialCursor ? "incremental" : "initial",
      JSON.stringify(initialCursor ? { afterQid: initialCursor } : {}),
    ],
  );

  await client.query(
    "UPDATE gia.source_checkpoints SET last_attempted_at = now(), updated_at = now() " +
    "WHERE source_id = $1 AND connector_key = $2",
    [source.rows[0].id, CONNECTOR_KEY],
  );

  return { sourceId: source.rows[0].id, runId: run.rows[0].id, initialCursor };
}

async function finalizeRun(
  client: PoolClient,
  sourceId: string,
  runId: string,
  summary: CollectionSummary,
  failure?: { code: string; message: string },
): Promise<void> {
  const status = failure ? (summary.pagesRead > 0 ? "partial" : "failed") : "succeeded";
  const cursorState = JSON.stringify(summary.afterQid ? { afterQid: summary.afterQid } : {});
  await client.query(
    "UPDATE gia.data_ingestion_runs SET status = $2, cursor_after = $3::jsonb, " +
    "pages_read = $4, records_seen = $5, records_created = $6, records_updated = $7, " +
    "records_skipped = $8, safe_error_code = $9, safe_error_message = $10, finished_at = now() " +
    "WHERE id = $1",
    [
      runId,
      status,
      cursorState,
      summary.pagesRead,
      summary.recordsSeen,
      summary.recordsCreated,
      summary.recordsUpdated,
      summary.recordsSkipped,
      failure?.code ?? null,
      failure?.message.slice(0, 2000) ?? null,
    ],
  );

  await client.query(
    "UPDATE gia.source_checkpoints SET " +
    "cursor_state = CASE WHEN $3 = 'succeeded' OR $3 = 'partial' THEN $4::jsonb ELSE cursor_state END, " +
    "last_succeeded_at = CASE WHEN $3 = 'succeeded' THEN now() ELSE last_succeeded_at END, " +
    "next_scheduled_at = CASE WHEN $3 = 'succeeded' THEN now() + interval '1 day' ELSE NULL END, " +
    "consecutive_failures = CASE WHEN $3 = 'succeeded' THEN 0 ELSE consecutive_failures + 1 END, " +
    "pause_reason = CASE WHEN $5 = 'http_429' THEN $6 ELSE NULL END, updated_at = now() " +
    "WHERE source_id = $1 AND connector_key = $2",
    [
      sourceId,
      CONNECTOR_KEY,
      status,
      cursorState,
      failure?.code ?? null,
      failure?.message.slice(0, 500) ?? null,
    ],
  );
}

async function runStage(options: Options): Promise<void> {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL is required for --stage; use --preview to inspect candidates without a database");
  }

  const pool = getDatabasePool();
  const client = await pool.connect();
  let locked = false;
  let runContext: Awaited<ReturnType<typeof createIngestionRun>> | undefined;
  const summary: CollectionSummary = {
    pagesRead: 0,
    recordsSeen: 0,
    candidatesFound: 0,
    recordsCreated: 0,
    recordsUpdated: 0,
    recordsSkipped: 0,
    afterQid: options.afterQid ?? null,
    samples: [],
  };

  try {
    const lock = await client.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1, $2) AS locked",
      [ADVISORY_LOCK_CLASS, ADVISORY_LOCK_ID],
    );
    locked = lock.rows[0]?.locked === true;
    if (!locked) throw new Error("A Wikidata discovery run is already active");

    await client.query("BEGIN");
    try {
      runContext = await createIngestionRun(client, options.afterQid);
      summary.afterQid = runContext.initialCursor ?? null;
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
    if (!runContext) throw new Error("Could not initialize Wikidata ingestion run");
    const activeRun = runContext;

    let failure: { code: string; message: string } | undefined;
    try {
      await collectCandidates(
        { ...options, afterQid: activeRun.initialCursor },
        async (bindings, candidates, _pageNumber, lastQid) => {
          summary.pagesRead += 1;
          summary.recordsSeen += bindings.length;
          summary.candidatesFound += candidates.length;
          summary.recordsSkipped += Math.max(0, bindings.length - candidates.length);
          if (candidates.length) {
            const staged = await stageImportCandidates(
              activeRun.sourceId,
              activeRun.runId,
              candidates,
              pool,
            );
            summary.recordsCreated += staged.inserted;
            summary.recordsUpdated += staged.refreshed + staged.preservedReviewed;
          }
          if (lastQid) summary.afterQid = lastQid;
          summary.samples.push(...candidates.slice(0, Math.max(0, 20 - summary.samples.length)));
        },
      );
    } catch (error) {
      failure = error instanceof WikidataQueryError
        ? { code: error.safeCode, message: error.message }
        : { code: "discovery_failed", message: "Discovery stopped unexpectedly; no provider payload was logged." };
    }

    await finalizeRun(client, activeRun.sourceId, activeRun.runId, summary, failure);
    console.log(JSON.stringify({
      mode: "stage",
      status: failure ? (summary.pagesRead > 0 ? "partial" : "failed") : "succeeded",
      ingestionRunId: activeRun.runId,
      pagesRead: summary.pagesRead,
      bindingsSeen: summary.recordsSeen,
      uniqueCandidates: summary.candidatesFound,
      candidatesCreated: summary.recordsCreated,
      candidatesUpdatedOrPreserved: summary.recordsUpdated,
      skippedOrMergedRows: summary.recordsSkipped,
      nextAfterQid: summary.afterQid,
      failure,
      publishedOrganizationsCreated: 0,
      reviewRequired: true,
    }, null, 2));
    if (failure) process.exitCode = 1;
  } finally {
    if (locked) {
      await client.query("SELECT pg_advisory_unlock($1, $2)", [ADVISORY_LOCK_CLASS, ADVISORY_LOCK_ID]).catch(() => undefined);
    }
    client.release();
    await closeDatabasePool();
  }
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }
  if (options.mode === "preview") await runPreview(options);
  else await runStage(options);
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown worker error";
    console.error("Wikidata discovery failed: " + message);
    process.exitCode = 1;
  });
}
