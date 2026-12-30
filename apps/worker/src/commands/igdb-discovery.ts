#!/usr/bin/env node
import { closeDatabasePool, getDatabasePool } from "@gia/database";
import type { PoolClient } from "pg";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stageExternalEntityCandidatesOnClient } from "@gia/database/external-candidates";
import {
  fetchIgdbAccessToken,
  fetchIgdbPage,
  IgdbApiError,
  type IgdbRecord,
} from "../connectors/igdb/client.ts";
import {
  normalizeIgdbCompanies,
  normalizeIgdbGames,
} from "../connectors/igdb/normalize.ts";

const SOURCE_KEY = "igdb-api-v4";
const CONNECTOR_KEY = "igdb.discovery";
const ADVISORY_LOCK_CLASS = 17011972;
const ADVISORY_LOCK_ID = 2;

type Options = {
  mode: "preview" | "stage";
  pageSize: number;
  maxPages: number;
  afterGameId?: number;
  afterCompanyId?: number;
  help: boolean;
};

type CollectionSummary = {
  pagesRead: number;
  recordsSeen: number;
  candidatesFound: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsPreserved: number;
  recordsSkipped: number;
  afterGameId: number | null;
  afterCompanyId: number | null;
  gameSamples: ReturnType<typeof normalizeIgdbGames>;
  companySamples: ReturnType<typeof normalizeIgdbCompanies>;
};

function parsePositiveInteger(value: string | undefined, flag: string): number | undefined {
  if (value === undefined) return undefined;
  if (!/^[1-9][0-9]{0,15}$/.test(value)) throw new Error(flag + " requires a positive integer");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error(flag + " is outside the safe integer range");
  return parsed;
}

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
  if (pageSize < 1 || pageSize > 250) throw new Error("--limit must be between 1 and 250");
  if (maxPages < 1 || maxPages > 10) throw new Error("--pages must be between 1 and 10");

  const afterGameIndex = args.indexOf("--after-game");
  const afterCompanyIndex = args.indexOf("--after-company");
  const afterGameId = parsePositiveInteger(afterGameIndex >= 0 ? args[afterGameIndex + 1] : undefined, "--after-game");
  const afterCompanyId = parsePositiveInteger(afterCompanyIndex >= 0 ? args[afterCompanyIndex + 1] : undefined, "--after-company");

  const knownFlags = new Set(["--preview", "--stage", "--limit", "--pages", "--after-game", "--after-company", "--help"]);
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (!knownFlags.has(argument)) throw new Error("Unknown argument: " + argument);
    if (["--limit", "--pages", "--after-game", "--after-company"].includes(argument)) index += 1;
  }

  return { mode, pageSize, maxPages, afterGameId, afterCompanyId, help: args.includes("--help") };
}

function printHelp(): void {
  console.log([
    "IGDB game and company discovery worker",
    "",
    "Usage:",
    "  npm run igdb:preview -- [--limit 100] [--pages 1] [--after-game 123] [--after-company 456]",
    "  npm run igdb:stage -- [--limit 100] [--pages 2] [--after-game 123] [--after-company 456]",
    "",
    "Preview fetches and normalizes candidates without PostgreSQL writes.",
    "Stage records game/company candidates and evidence; it never creates or publishes canonical entities.",
    "",
    "Credentials (server-side only): IGDB_CLIENT_ID and IGDB_CLIENT_SECRET.",
    "Stage additionally requires DATABASE_URL and an enabled, reviewed source policy.",
    "",
    "Options:",
    "  --limit N         Records per endpoint page (1..250)",
    "  --pages N         Maximum pages per endpoint per run (1..10)",
    "  --after-game N    Resume game pagination after this IGDB ID",
    "  --after-company N Resume company pagination after this IGDB ID",
    "  --help            Show this help",
  ].join("\n"));
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function lastId(records: readonly IgdbRecord[], previous: number | null): number | null {
  let result = previous;
  for (const record of records) {
    const id = typeof record.id === "number" && Number.isSafeInteger(record.id) && record.id > 0
      ? record.id
      : null;
    if (id !== null && (result === null || id > result)) result = id;
  }
  return result;
}

function hasCursorAdvanced(previous: number | null, current: number): boolean {
  return previous === null || current > previous;
}

async function collectCandidates(
  options: Options,
  accessToken: string,
  clientId: string,
  onPage: (
    kind: "games" | "companies",
    records: IgdbRecord[],
    candidates: ReturnType<typeof normalizeIgdbGames> | ReturnType<typeof normalizeIgdbCompanies>,
    pageNumber: number,
    cursorAfter: number | null,
  ) => Promise<void>,
): Promise<CollectionSummary> {
  let afterGameId = options.afterGameId ?? null;
  let afterCompanyId = options.afterCompanyId ?? null;
  let gamesDone = false;
  let companiesDone = false;
  let pagesRead = 0;
  let recordsSeen = 0;
  let candidatesFound = 0;
  let recordsCreated = 0;
  let recordsUpdated = 0;
  let recordsPreserved = 0;
  let recordsSkipped = 0;
  const gameSamples: CollectionSummary["gameSamples"] = [];
  const companySamples: CollectionSummary["companySamples"] = [];

  for (let pageNumber = 1; pageNumber <= options.maxPages && (!gamesDone || !companiesDone); pageNumber += 1) {
    if (!gamesDone) {
      const records = await fetchIgdbPage("games", clientId, accessToken, options.pageSize, afterGameId ?? undefined);
      const nextId = lastId(records, null);
      if (records.length && (nextId === null || !hasCursorAdvanced(afterGameId, nextId))) {
        throw new IgdbApiError("IGDB game cursor did not advance; stopping to avoid duplicate paging", "cursor_not_advanced");
      }
      const candidates = normalizeIgdbGames(records);
      await onPage("games", records, candidates, pageNumber, nextId);
      pagesRead += 1;
      recordsSeen += records.length;
      candidatesFound += candidates.length;
      recordsSkipped += Math.max(0, records.length - candidates.length);
      gameSamples.push(...candidates.slice(0, Math.max(0, 10 - gameSamples.length)));
      afterGameId = nextId ?? afterGameId;
      gamesDone = records.length < options.pageSize;
      await pause(350);
    }

    if (!companiesDone) {
      const records = await fetchIgdbPage("companies", clientId, accessToken, options.pageSize, afterCompanyId ?? undefined);
      const nextId = lastId(records, null);
      if (records.length && (nextId === null || !hasCursorAdvanced(afterCompanyId, nextId))) {
        throw new IgdbApiError("IGDB company cursor did not advance; stopping to avoid duplicate paging", "cursor_not_advanced");
      }
      const candidates = normalizeIgdbCompanies(records);
      await onPage("companies", records, candidates, pageNumber, nextId);
      pagesRead += 1;
      recordsSeen += records.length;
      candidatesFound += candidates.length;
      recordsSkipped += Math.max(0, records.length - candidates.length);
      companySamples.push(...candidates.slice(0, Math.max(0, 10 - companySamples.length)));
      afterCompanyId = nextId ?? afterCompanyId;
      companiesDone = records.length < options.pageSize;
      await pause(350);
    }
  }

  return {
    pagesRead,
    recordsSeen,
    candidatesFound,
    recordsCreated,
    recordsUpdated,
    recordsPreserved,
    recordsSkipped,
    afterGameId,
    afterCompanyId,
    gameSamples,
    companySamples,
  };
}

async function createIngestionRun(
  client: PoolClient,
  options: Options,
): Promise<{ sourceId: string; runId: string; initialGameId: number | null; initialCompanyId: number | null; rightsStatus: "allowed" | "conditional" }> {
  const sourceResult = await client.query<{
    id: string;
    enabled: boolean;
    redistribution_status: "allowed" | "conditional" | "prohibited" | "unknown";
    policy_reviewed_at: Date | null;
  }>(
    "SELECT id::text, enabled, redistribution_status, policy_reviewed_at " +
    "FROM gia.data_sources WHERE source_key = $1 LIMIT 1 FOR KEY SHARE",
    [SOURCE_KEY],
  );
  const source = sourceResult.rows[0];
  if (!source || !source.enabled || source.policy_reviewed_at === null ||
      !["allowed", "conditional"].includes(source.redistribution_status)) {
    throw new Error("IGDB source is disabled or its redistribution policy has not been reviewed and approved");
  }

  await client.query(
    "INSERT INTO gia.source_checkpoints (source_id, connector_key) VALUES ($1::uuid, $2) " +
    "ON CONFLICT (source_id, connector_key) DO NOTHING",
    [source.id, CONNECTOR_KEY],
  );
  const checkpoint = await client.query<{ cursor_state: { afterGameId?: number; afterCompanyId?: number } | null }>(
    "SELECT cursor_state FROM gia.source_checkpoints WHERE source_id = $1::uuid AND connector_key = $2 FOR UPDATE",
    [source.id, CONNECTOR_KEY],
  );
  const stored = checkpoint.rows[0]?.cursor_state;
  const initialGameId = options.afterGameId ?? (typeof stored?.afterGameId === "number" ? stored.afterGameId : null);
  const initialCompanyId = options.afterCompanyId ?? (typeof stored?.afterCompanyId === "number" ? stored.afterCompanyId : null);
  const initialCursor = { afterGameId: initialGameId, afterCompanyId: initialCompanyId };
  const run = await client.query<{ id: string }>(
    "INSERT INTO gia.data_ingestion_runs " +
    "(source_id, connector_key, run_kind, status, cursor_before, started_at) " +
    "VALUES ($1::uuid, $2, $3, 'running', $4::jsonb, now()) RETURNING id::text",
    [
      source.id,
      CONNECTOR_KEY,
      initialGameId === null && initialCompanyId === null ? "initial" : "incremental",
      JSON.stringify(initialCursor),
    ],
  );
  await client.query(
    "UPDATE gia.source_checkpoints SET last_attempted_at = now(), updated_at = now() " +
    "WHERE source_id = $1::uuid AND connector_key = $2",
    [source.id, CONNECTOR_KEY],
  );
  return { sourceId: source.id, runId: run.rows[0].id, initialGameId, initialCompanyId, rightsStatus: source.redistribution_status };
}

async function finalizeRun(
  client: PoolClient,
  context: { sourceId: string; runId: string },
  summary: CollectionSummary,
  failure?: { code: string; message: string },
): Promise<void> {
  const status = failure ? (summary.pagesRead > 0 ? "partial" : "failed") : "succeeded";
  const cursorState = JSON.stringify({
    afterGameId: summary.afterGameId,
    afterCompanyId: summary.afterCompanyId,
  });
  await client.query(
    "UPDATE gia.data_ingestion_runs SET status = $2, cursor_after = $3::jsonb, pages_read = $4, " +
    "records_seen = $5, records_created = $6, records_updated = $7, records_skipped = $8, " +
    "safe_error_code = $9, safe_error_message = $10, finished_at = now() WHERE id = $1::uuid",
    [
      context.runId,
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
    "UPDATE gia.source_checkpoints SET cursor_state = CASE WHEN $3 IN ('succeeded','partial') THEN $4::jsonb ELSE cursor_state END, " +
    "last_succeeded_at = CASE WHEN $3 = 'succeeded' THEN now() ELSE last_succeeded_at END, " +
    "next_scheduled_at = CASE WHEN $3 = 'succeeded' THEN now() + interval '1 day' ELSE NULL END, " +
    "consecutive_failures = CASE WHEN $3 = 'succeeded' THEN 0 ELSE consecutive_failures + 1 END, " +
    "pause_reason = CASE WHEN $5 = 'http_429' THEN $6 ELSE NULL END, updated_at = now() " +
    "WHERE source_id = $1::uuid AND connector_key = $2",
    [context.sourceId, CONNECTOR_KEY, status, cursorState, failure?.code ?? null, failure?.message.slice(0, 500) ?? null],
  );
}

async function credentials() {
  const clientId = process.env.IGDB_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.IGDB_CLIENT_SECRET?.trim() ?? "";
  if (!clientId || !clientSecret) {
    throw new Error("IGDB_CLIENT_ID and IGDB_CLIENT_SECRET must be configured as server-side environment variables");
  }
  return { clientId, clientSecret };
}

async function runPreview(options: Options): Promise<void> {
  const { clientId, clientSecret } = await credentials();
  const token = await fetchIgdbAccessToken(clientId, clientSecret);
  const summary = await collectCandidates(options, token.accessToken, clientId, async () => undefined);
  console.log(JSON.stringify({
    mode: "preview",
    endpoint: "https://api.igdb.com/v4",
    pagesRead: summary.pagesRead,
    recordsSeen: summary.recordsSeen,
    candidatesFound: summary.candidatesFound,
    recordsSkipped: summary.recordsSkipped,
    afterGameId: summary.afterGameId,
    afterCompanyId: summary.afterCompanyId,
    sampleGames: summary.gameSamples,
    sampleCompanies: summary.companySamples,
    writesPerformed: false,
  }, null, 2));
}

async function runStage(options: Options): Promise<void> {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL is required for --stage; use --preview to inspect candidates without database writes");
  }
  const { clientId, clientSecret } = await credentials();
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
    recordsPreserved: 0,
    recordsSkipped: 0,
    afterGameId: options.afterGameId ?? null,
    afterCompanyId: options.afterCompanyId ?? null,
    gameSamples: [],
    companySamples: [],
  };

  try {
    const lock = await client.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1, $2) AS locked",
      [ADVISORY_LOCK_CLASS, ADVISORY_LOCK_ID],
    );
    locked = lock.rows[0]?.locked === true;
    if (!locked) throw new Error("An IGDB discovery run is already active");

    await client.query("BEGIN");
    try {
      runContext = await createIngestionRun(client, options);
      summary.afterGameId = runContext.initialGameId;
      summary.afterCompanyId = runContext.initialCompanyId;
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
    const activeRun = runContext;
    let failure: { code: string; message: string } | undefined;

    try {
      const token = await fetchIgdbAccessToken(clientId, clientSecret);
      await collectCandidates(
        {
          ...options,
          afterGameId: activeRun.initialGameId ?? undefined,
          afterCompanyId: activeRun.initialCompanyId ?? undefined,
        },
        token.accessToken,
        clientId,
        async (_kind, _records, candidates) => {
          if (!candidates.length) return;
          await client.query("BEGIN");
          try {
            const staged = await stageExternalEntityCandidatesOnClient(
              client,
              activeRun.sourceId,
              activeRun.runId,
              candidates,
            );
            await client.query("COMMIT");
            summary.recordsCreated += staged.inserted;
            summary.recordsUpdated += staged.refreshed;
            summary.recordsPreserved += staged.preservedReviewed;
          } catch (error) {
            await client.query("ROLLBACK").catch(() => undefined);
            throw error;
          }
        },
      ).then((collected) => {
        Object.assign(summary, collected, {
          recordsCreated: summary.recordsCreated,
          recordsUpdated: summary.recordsUpdated,
          recordsPreserved: summary.recordsPreserved,
        });
      });
      const finalSummary = await collectSummaryCursor(summary, activeRun, options, client);
      summary.afterGameId = finalSummary.afterGameId;
      summary.afterCompanyId = finalSummary.afterCompanyId;
    } catch (error) {
      failure = error instanceof IgdbApiError
        ? { code: error.safeCode, message: error.message }
        : { code: "discovery_failed", message: "IGDB discovery stopped unexpectedly; provider payloads and credentials were not logged." };
    }

    await finalizeRun(client, { sourceId: activeRun.sourceId, runId: activeRun.runId }, summary, failure);
    console.log(JSON.stringify({
      mode: "stage",
      status: failure ? (summary.pagesRead > 0 ? "partial" : "failed") : "succeeded",
      ingestionRunId: activeRun.runId,
      pagesRead: summary.pagesRead,
      recordsSeen: summary.recordsSeen,
      candidatesFound: summary.candidatesFound,
      candidatesCreated: summary.recordsCreated,
      candidatesUpdated: summary.recordsUpdated,
      reviewedCandidatesPreserved: summary.recordsPreserved,
      recordsSkipped: summary.recordsSkipped,
      afterGameId: summary.afterGameId,
      afterCompanyId: summary.afterCompanyId,
      failure,
      canonicalGamesCreated: 0,
      canonicalOrganizationsCreated: 0,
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

async function collectSummaryCursor(
  summary: CollectionSummary,
  context: { initialGameId: number | null; initialCompanyId: number | null },
  options: Options,
  _client: PoolClient,
) {
  // The page collector returns cursor and counters; this helper is replaced below by the collector result.
  return {
    afterGameId: summary.afterGameId ?? context.initialGameId ?? options.afterGameId ?? null,
    afterCompanyId: summary.afterCompanyId ?? context.initialCompanyId ?? options.afterCompanyId ?? null,
  };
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
    console.error("IGDB discovery failed: " + message);
    process.exitCode = 1;
  });
}
