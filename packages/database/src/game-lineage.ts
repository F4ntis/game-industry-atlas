import type { Pool, PoolClient } from "pg";
import { getDatabasePool } from "./index.ts";

export const GAME_LINEAGE_KINDS = [
  "sequel",
  "prequel",
  "spin_off",
  "remake",
  "remaster",
  "expansion",
  "crossover",
  "spiritual_successor",
  "same_universe",
  "other",
] as const;

export type GameLineageKind = (typeof GAME_LINEAGE_KINDS)[number];
export type GameLineageReviewStatus = "pending" | "approved" | "rejected";

export type CreateGameLineageInput = {
  sourceGameId: string;
  targetGameId: string;
  relationKind: GameLineageKind;
  evidenceRecordId: string;
};

export type GameLineageReviewInput = {
  relationId: string;
  reviewStatus: "approved" | "rejected";
  reviewerLabel: string;
  reviewNote?: string | null;
};

export type GameLineageBulkRowInput = {
  sourceGameId: string;
  targetGameId: string;
  relationKind: string;
  evidenceRecordId: string;
};

export type GameLineageBulkPreviewRow = {
  rowNumber: number;
  sourceGameId: string | null;
  sourceGameTitle: string | null;
  targetGameId: string | null;
  targetGameTitle: string | null;
  relationKind: string | null;
  evidenceRecordId: string | null;
  status: "ready" | "duplicate" | "invalid";
  issueCode: string | null;
  issueMessage: string | null;
  approvalEligible: boolean;
  approvalWarning: string | null;
};

export type GameLineageBulkPreview = {
  total: number;
  ready: number;
  duplicates: number;
  invalid: number;
  approvalBlocked: number;
  rows: GameLineageBulkPreviewRow[];
};

export type GameLineageBulkImportInput = {
  batchLabel: string;
  submittedByLabel: string;
  rows: unknown;
};

export type GameLineageBulkImportResult = {
  batchId: string;
  batchLabel: string;
  submittedByLabel: string;
  total: number;
  created: number;
  duplicates: number;
  invalid: number;
  rows: GameLineageBulkPreviewRow[];
};

export type GameLineageReviewItem = {
  id: string;
  sourceGameId: string;
  sourceGameTitle: string;
  targetGameId: string;
  targetGameTitle: string;
  relationKind: GameLineageKind;
  reviewStatus: GameLineageReviewStatus;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  evidenceRecordId: string;
  evidenceUrl: string;
  evidenceRightsStatus: string;
  sourceName: string;
  sourceEnabled: boolean;
  sourceRedistributionStatus: string;
  sourcePolicyReviewed: boolean;
  reviewedByLabel: string | null;
};

export class GameLineageCurationError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "GameLineageCurationError";
    this.code = code;
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(value: string, field: string) {
  if (!UUID_PATTERN.test(value)) {
    throw new GameLineageCurationError("invalid_request", field + " must be a UUID.");
  }
}

function normalizeReviewNote(value: string | null | undefined) {
  const note = value?.trim() || null;
  if (note && note.length > 1000) {
    throw new GameLineageCurationError("invalid_request", "Review note must not exceed 1,000 characters.");
  }
  return note;
}

function normalizeReviewerLabel(value: string) {
  const label = value.trim();
  if (!label || label.length > 120) {
    throw new GameLineageCurationError("invalid_request", "Reviewer label must contain 1–120 characters.");
  }
  return label;
}

function normalizeBatchLabel(value: string, field: string) {
  const label = value.trim();
  if (!label || label.length > 120) {
    throw new GameLineageCurationError("invalid_request", field + " must contain 1–120 characters.");
  }
  return label;
}

const MAX_GAME_LINEAGE_IMPORT_ROWS = 250;
type GameLineageQueryTarget = Pool | PoolClient;

function importCell(value: unknown, maxLength = 64): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized ? normalized.slice(0, maxLength) : null;
}

function relationKey(sourceGameId: string, targetGameId: string, relationKind: string) {
  return sourceGameId + "|" + targetGameId + "|" + relationKind;
}

export async function createPendingGameLineageOnClient(
  client: PoolClient,
  input: CreateGameLineageInput,
): Promise<{ id: string; reviewStatus: "pending" }> {
  assertUuid(input.sourceGameId, "sourceGameId");
  assertUuid(input.targetGameId, "targetGameId");
  assertUuid(input.evidenceRecordId, "evidenceRecordId");

  if (input.sourceGameId === input.targetGameId) {
    throw new GameLineageCurationError("self_relation", "A game cannot be related to itself.");
  }
  if (!GAME_LINEAGE_KINDS.includes(input.relationKind)) {
    throw new GameLineageCurationError("invalid_relation_kind", "The requested game relationship kind is not supported.");
  }

  const games = await client.query<{ id: string }>(
    "SELECT id FROM gia.games WHERE id = ANY($1::uuid[]) FOR KEY SHARE",
    [[input.sourceGameId, input.targetGameId]],
  );
  if (games.rows.length !== 2) {
    throw new GameLineageCurationError("game_not_found", "Both source and target games must exist.");
  }

  const evidence = await client.query<{ id: string }>(
    "SELECT id FROM gia.evidence_records WHERE id = $1::uuid FOR KEY SHARE",
    [input.evidenceRecordId],
  );
  if (!evidence.rows[0]) {
    throw new GameLineageCurationError("evidence_not_found", "The evidence record does not exist.");
  }

  const inserted = await client.query<{ id: string }>(
    "INSERT INTO gia.game_lineage_relations " +
    "(source_game_id, target_game_id, relation_kind, evidence_record_id, review_status) " +
    "VALUES ($1::uuid, $2::uuid, $3, $4::uuid, 'pending') RETURNING id",
    [input.sourceGameId, input.targetGameId, input.relationKind, input.evidenceRecordId],
  );

  return { id: inserted.rows[0].id, reviewStatus: "pending" };
}

export async function createPendingGameLineage(
  input: CreateGameLineageInput,
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await createPendingGameLineageOnClient(client, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if ((error as { code?: string })?.code === "23505") {
      throw new GameLineageCurationError(
        "relation_exists",
        "This game relationship already exists. Review the existing relation instead of creating a duplicate.",
      );
    }
    if ((error as { code?: string })?.code === "23514") {
      throw new GameLineageCurationError("invalid_relation", "The game relationship violates a database rule.");
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function reviewGameLineageOnClient(
  client: PoolClient,
  input: GameLineageReviewInput,
): Promise<{ id: string; reviewStatus: "approved" | "rejected"; reviewedAt: string }> {
  assertUuid(input.relationId, "relationId");
  const reviewNote = normalizeReviewNote(input.reviewNote);
  const reviewerLabel = normalizeReviewerLabel(input.reviewerLabel);

  const selected = await client.query<{
    id: string;
    review_status: GameLineageReviewStatus;
    evidence_rights_status: string;
    source_enabled: boolean;
    source_redistribution_status: string;
    source_policy_reviewed_at: Date | null;
  }>(
    "SELECT relation.id, relation.review_status, evidence.rights_status AS evidence_rights_status, " +
    "source.enabled AS source_enabled, source.redistribution_status AS source_redistribution_status, " +
    "source.policy_reviewed_at AS source_policy_reviewed_at " +
    "FROM gia.game_lineage_relations relation " +
    "JOIN gia.evidence_records evidence ON evidence.id = relation.evidence_record_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE relation.id = $1::uuid FOR UPDATE OF relation, evidence, source",
    [input.relationId],
  );
  const relation = selected.rows[0];
  if (!relation) {
    throw new GameLineageCurationError("relation_not_found", "The game relationship does not exist.");
  }
  if (relation.review_status !== "pending") {
    throw new GameLineageCurationError("already_reviewed", "Only pending game relationships can be reviewed.");
  }

  if (input.reviewStatus === "approved" && (
    relation.evidence_rights_status !== "allowed" ||
    !relation.source_enabled ||
    relation.source_redistribution_status !== "allowed" ||
    relation.source_policy_reviewed_at === null
  )) {
    throw new GameLineageCurationError(
      "source_policy_blocked",
      "Approval requires allowed evidence rights and an enabled, reviewed source that permits redistribution.",
    );
  }

  const updated = await client.query<{ reviewed_at: Date }>(
    "UPDATE gia.game_lineage_relations SET review_status = $2, review_note = $3, reviewed_by_label = $4, " +
    "reviewed_at = now(), updated_at = now() " +
    "WHERE id = $1::uuid AND review_status = 'pending' RETURNING reviewed_at",
    [input.relationId, input.reviewStatus, reviewNote, reviewerLabel],
  );
  if (!updated.rows[0]) {
    throw new GameLineageCurationError("already_reviewed", "The game relationship was reviewed by another request.");
  }

  return {
    id: input.relationId,
    reviewStatus: input.reviewStatus,
    reviewedAt: updated.rows[0].reviewed_at.toISOString(),
  };
}

export async function reviewGameLineage(
  input: GameLineageReviewInput,
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await reviewGameLineageOnClient(client, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export type GameLineageGameOption = {
  id: string;
  title: string;
  slug: string | null;
};

export type GameLineageEvidenceOption = {
  id: string;
  evidenceUrl: string;
  rightsStatus: string;
  sourceName: string;
  sourceEnabled: boolean;
  redistributionStatus: string;
  sourcePolicyReviewed: boolean;
};

export async function searchGameLineageGames(
  query: string,
  pool: Pool = getDatabasePool(),
): Promise<GameLineageGameOption[]> {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 100) {
    throw new GameLineageCurationError("invalid_request", "Game search requires 2–100 characters.");
  }
  const result = await pool.query<{
    id: string;
    canonical_title: string;
    canonical_slug: string | null;
  }>(
    "SELECT id, canonical_title, canonical_slug FROM gia.games " +
    "WHERE canonical_title ILIKE '%' || $1 || '%' " +
    "OR COALESCE(canonical_slug, '') ILIKE '%' || $1 || '%' " +
    "ORDER BY canonical_title, id LIMIT 15",
    [normalized],
  );
  return result.rows.map((row) => ({
    id: row.id,
    title: row.canonical_title,
    slug: row.canonical_slug,
  }));
}

export async function searchGameLineageEvidence(
  query: string,
  pool: Pool = getDatabasePool(),
): Promise<GameLineageEvidenceOption[]> {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 200) {
    throw new GameLineageCurationError("invalid_request", "Evidence search requires 2–200 characters.");
  }
  const result = await pool.query<{
    id: string;
    evidence_url: string;
    rights_status: string;
    source_name: string;
    source_enabled: boolean;
    redistribution_status: string;
    policy_reviewed_at: Date | null;
  }>(
    "SELECT evidence.id, evidence.evidence_url, evidence.rights_status, " +
    "source.display_name AS source_name, source.enabled AS source_enabled, " +
    "source.redistribution_status, source.policy_reviewed_at " +
    "FROM gia.evidence_records evidence " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE evidence.evidence_url ILIKE '%' || $1 || '%' " +
    "OR COALESCE(evidence.source_external_id, '') ILIKE '%' || $1 || '%' " +
    "OR COALESCE(evidence.factual_note, '') ILIKE '%' || $1 || '%' " +
    "ORDER BY evidence.observed_at DESC NULLS LAST, evidence.id LIMIT 15",
    [normalized],
  );
  return result.rows.map((row) => ({
    id: row.id,
    evidenceUrl: row.evidence_url,
    rightsStatus: row.rights_status,
    sourceName: row.source_name,
    sourceEnabled: row.source_enabled,
    redistributionStatus: row.redistribution_status,
    sourcePolicyReviewed: row.policy_reviewed_at !== null,
  }));
}


export async function previewGameLineageImport(
  rowsInput: unknown,
  queryTarget: GameLineageQueryTarget = getDatabasePool(),
): Promise<GameLineageBulkPreview> {
  if (!Array.isArray(rowsInput) || rowsInput.length < 1 || rowsInput.length > MAX_GAME_LINEAGE_IMPORT_ROWS) {
    throw new GameLineageCurationError(
      "invalid_request",
      "Bulk import must contain between 1 and 250 JSON rows.",
    );
  }

  type Candidate = {
    rowNumber: number;
    sourceGameId: string | null;
    targetGameId: string | null;
    relationKind: string | null;
    evidenceRecordId: string | null;
    localErrorCode: string | null;
    localErrorMessage: string | null;
  };

  const candidates: Candidate[] = rowsInput.map((raw, index) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return {
        rowNumber: index + 1,
        sourceGameId: null,
        targetGameId: null,
        relationKind: null,
        evidenceRecordId: null,
        localErrorCode: "invalid_row",
        localErrorMessage: "Each row must be a JSON object.",
      };
    }

    const record = raw as Record<string, unknown>;
    const sourceGameId = importCell(record.sourceGameId);
    const targetGameId = importCell(record.targetGameId);
    const relationKind = importCell(record.relationKind, 80);
    const evidenceRecordId = importCell(record.evidenceRecordId);

    if (!sourceGameId || !UUID_PATTERN.test(sourceGameId)) {
      return { rowNumber: index + 1, sourceGameId, targetGameId, relationKind, evidenceRecordId, localErrorCode: "invalid_source_game_id", localErrorMessage: "sourceGameId must be a game UUID." };
    }
    if (!targetGameId || !UUID_PATTERN.test(targetGameId)) {
      return { rowNumber: index + 1, sourceGameId, targetGameId, relationKind, evidenceRecordId, localErrorCode: "invalid_target_game_id", localErrorMessage: "targetGameId must be a game UUID." };
    }
    if (sourceGameId === targetGameId) {
      return { rowNumber: index + 1, sourceGameId, targetGameId, relationKind, evidenceRecordId, localErrorCode: "self_relation", localErrorMessage: "A game cannot be related to itself." };
    }
    if (!relationKind || !GAME_LINEAGE_KINDS.includes(relationKind as GameLineageKind)) {
      return { rowNumber: index + 1, sourceGameId, targetGameId, relationKind, evidenceRecordId, localErrorCode: "invalid_relation_kind", localErrorMessage: "relationKind is not supported." };
    }
    if (!evidenceRecordId || !UUID_PATTERN.test(evidenceRecordId)) {
      return { rowNumber: index + 1, sourceGameId, targetGameId, relationKind, evidenceRecordId, localErrorCode: "invalid_evidence_id", localErrorMessage: "evidenceRecordId must be an evidence UUID." };
    }
    return { rowNumber: index + 1, sourceGameId, targetGameId, relationKind, evidenceRecordId, localErrorCode: null, localErrorMessage: null };
  });

  const seen = new Set<string>();
  const duplicateRows = new Set<number>();
  for (const candidate of candidates) {
    if (candidate.localErrorCode || !candidate.sourceGameId || !candidate.targetGameId || !candidate.relationKind) continue;
    const key = relationKey(candidate.sourceGameId, candidate.targetGameId, candidate.relationKind);
    if (seen.has(key)) duplicateRows.add(candidate.rowNumber);
    else seen.add(key);
  }

  const locallyValid = candidates.filter((candidate) =>
    !candidate.localErrorCode && candidate.sourceGameId && candidate.targetGameId && candidate.relationKind && candidate.evidenceRecordId,
  );
  const gameIds = [...new Set(locallyValid.flatMap((candidate) => [candidate.sourceGameId!, candidate.targetGameId!]))];
  const evidenceIds = [...new Set(locallyValid.map((candidate) => candidate.evidenceRecordId!))];

  const [gamesResult, evidenceResult, existingResult] = await Promise.all([
    gameIds.length
      ? queryTarget.query<{ id: string; canonical_title: string }>(
        "SELECT id::text, canonical_title FROM gia.games WHERE id = ANY($1::uuid[])",
        [gameIds],
      )
      : Promise.resolve({ rows: [] as { id: string; canonical_title: string }[] }),
    evidenceIds.length
      ? queryTarget.query<{
        id: string;
        rights_status: string;
        source_enabled: boolean;
        redistribution_status: string;
        policy_reviewed_at: Date | null;
      }>(
        "SELECT evidence.id::text, evidence.rights_status, source.enabled AS source_enabled, " +
        "source.redistribution_status, source.policy_reviewed_at " +
        "FROM gia.evidence_records evidence JOIN gia.data_sources source ON source.id = evidence.source_id " +
        "WHERE evidence.id = ANY($1::uuid[])",
        [evidenceIds],
      )
      : Promise.resolve({ rows: [] as { id: string; rights_status: string; source_enabled: boolean; redistribution_status: string; policy_reviewed_at: Date | null }[] }),
    gameIds.length
      ? queryTarget.query<{ source_game_id: string; target_game_id: string; relation_kind: string; id: string }>(
        "SELECT id::text, source_game_id::text, target_game_id::text, relation_kind " +
        "FROM gia.game_lineage_relations WHERE source_game_id = ANY($1::uuid[]) AND target_game_id = ANY($2::uuid[])",
        [gameIds, gameIds],
      )
      : Promise.resolve({ rows: [] as { source_game_id: string; target_game_id: string; relation_kind: string; id: string }[] }),
  ]);

  const gamesById = new Map(gamesResult.rows.map((row) => [row.id, row.canonical_title]));
  const evidenceById = new Map(evidenceResult.rows.map((row) => [row.id, row]));
  const existingByKey = new Map(existingResult.rows.map((row) => [
    relationKey(row.source_game_id, row.target_game_id, row.relation_kind),
    row.id,
  ]));

  const previewRows: GameLineageBulkPreviewRow[] = candidates.map((candidate) => {
    const sourceGameTitle = candidate.sourceGameId ? gamesById.get(candidate.sourceGameId) ?? null : null;
    const targetGameTitle = candidate.targetGameId ? gamesById.get(candidate.targetGameId) ?? null : null;
    const evidence = candidate.evidenceRecordId ? evidenceById.get(candidate.evidenceRecordId) : undefined;

    let status: GameLineageBulkPreviewRow["status"] = "ready";
    let issueCode: string | null = candidate.localErrorCode;
    let issueMessage: string | null = candidate.localErrorMessage;

    if (!issueCode && duplicateRows.has(candidate.rowNumber)) {
      status = "duplicate";
      issueCode = "duplicate_in_batch";
      issueMessage = "The same relationship appears earlier in this import file.";
    } else if (!issueCode && candidate.sourceGameId && !sourceGameTitle) {
      status = "invalid";
      issueCode = "game_not_found";
      issueMessage = "The source game does not exist in the canonical game directory.";
    } else if (!issueCode && candidate.targetGameId && !targetGameTitle) {
      status = "invalid";
      issueCode = "game_not_found";
      issueMessage = "The target game does not exist in the canonical game directory.";
    } else if (!issueCode && candidate.evidenceRecordId && !evidence) {
      status = "invalid";
      issueCode = "evidence_not_found";
      issueMessage = "The evidence record does not exist.";
    } else if (!issueCode && candidate.sourceGameId && candidate.targetGameId && candidate.relationKind) {
      const existingId = existingByKey.get(relationKey(candidate.sourceGameId, candidate.targetGameId, candidate.relationKind));
      if (existingId) {
        status = "duplicate";
        issueCode = "relation_exists";
        issueMessage = "This relationship already exists and will not be overwritten.";
      }
    }

    if (issueCode && status === "ready") status = "invalid";

    const approvalEligible = Boolean(
      evidence &&
      evidence.rights_status === "allowed" &&
      evidence.source_enabled &&
      evidence.redistribution_status === "allowed" &&
      evidence.policy_reviewed_at !== null,
    );

    return {
      rowNumber: candidate.rowNumber,
      sourceGameId: candidate.sourceGameId,
      sourceGameTitle,
      targetGameId: candidate.targetGameId,
      targetGameTitle,
      relationKind: candidate.relationKind,
      evidenceRecordId: candidate.evidenceRecordId,
      status,
      issueCode,
      issueMessage,
      approvalEligible,
      approvalWarning: evidence && !approvalEligible
        ? "Will be staged as pending, but approval is blocked until evidence and source redistribution policy are cleared."
        : null,
    };
  });

  return {
    total: previewRows.length,
    ready: previewRows.filter((row) => row.status === "ready").length,
    duplicates: previewRows.filter((row) => row.status === "duplicate").length,
    invalid: previewRows.filter((row) => row.status === "invalid").length,
    approvalBlocked: previewRows.filter((row) => row.status === "ready" && !row.approvalEligible).length,
    rows: previewRows,
  };
}

export async function importGameLineageBatchOnClient(
  client: PoolClient,
  input: GameLineageBulkImportInput,
): Promise<GameLineageBulkImportResult> {
  const batchLabel = normalizeBatchLabel(input.batchLabel, "batchLabel");
  const submittedByLabel = normalizeBatchLabel(input.submittedByLabel, "submittedByLabel");
  const preview = await previewGameLineageImport(input.rows, client);

  const batch = await client.query<{ id: string }>(
    "INSERT INTO gia.game_lineage_import_batches (batch_label, submitted_by_label, row_count) " +
    "VALUES ($1, $2, $3) RETURNING id::text",
    [batchLabel, submittedByLabel, preview.total],
  );
  const batchId = batch.rows[0].id;
  let created = 0;
  let duplicates = 0;
  let invalid = 0;
  const committedRows: GameLineageBulkPreviewRow[] = [];

  for (const row of preview.rows) {
    let finalRow = row;
    let relationId: string | null = null;

    if (row.status === "ready" && row.sourceGameId && row.targetGameId && row.relationKind && row.evidenceRecordId) {
      const inserted = await client.query<{ id: string }>(
        "INSERT INTO gia.game_lineage_relations " +
        "(source_game_id, target_game_id, relation_kind, evidence_record_id, review_status, import_batch_id) " +
        "VALUES ($1::uuid, $2::uuid, $3, $4::uuid, 'pending', $5::uuid) " +
        "ON CONFLICT ON CONSTRAINT game_lineage_unique_relation DO NOTHING RETURNING id::text",
        [row.sourceGameId, row.targetGameId, row.relationKind, row.evidenceRecordId, batchId],
      );
      if (inserted.rows[0]) {
        relationId = inserted.rows[0].id;
        created += 1;
        finalRow = { ...row, status: "ready", issueCode: null, issueMessage: null };
      } else {
        const existing = await client.query<{ id: string }>(
          "SELECT id::text FROM gia.game_lineage_relations " +
          "WHERE source_game_id = $1::uuid AND target_game_id = $2::uuid AND relation_kind = $3",
          [row.sourceGameId, row.targetGameId, row.relationKind],
        );
        relationId = existing.rows[0]?.id ?? null;
        duplicates += 1;
        finalRow = { ...row, status: "duplicate", issueCode: "relation_exists", issueMessage: "The relationship was added by another request before this batch committed." };
      }
    } else if (row.status === "duplicate") {
      duplicates += 1;
    } else {
      invalid += 1;
    }

    await client.query(
      "INSERT INTO gia.game_lineage_import_rows " +
      "(batch_id, row_number, source_game_id, target_game_id, relation_kind, evidence_record_id, row_status, relation_id, issue_code, issue_message) " +
      "VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8::uuid, $9, $10)",
      [
        batchId,
        row.rowNumber,
        row.sourceGameId,
        row.targetGameId,
        row.relationKind,
        row.evidenceRecordId,
        finalRow.status === "ready" ? "created" : finalRow.status,
        relationId,
        finalRow.issueCode,
        finalRow.issueMessage,
      ],
    );
    committedRows.push(finalRow);
  }

  await client.query(
    "UPDATE gia.game_lineage_import_batches SET created_count = $2, duplicate_count = $3, invalid_count = $4 WHERE id = $1::uuid",
    [batchId, created, duplicates, invalid],
  );

  return {
    batchId,
    batchLabel,
    submittedByLabel,
    total: preview.total,
    created,
    duplicates,
    invalid,
    rows: committedRows,
  };
}

export async function importGameLineageBatch(
  input: GameLineageBulkImportInput,
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await importGameLineageBatchOnClient(client, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if ((error as { code?: string })?.code === "23514") {
      throw new GameLineageCurationError("invalid_import", "The import contains a row that violates a database rule.");
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function listGameLineageForCuration(
  status: GameLineageReviewStatus | "all" = "pending",
  pool: Pool = getDatabasePool(),
): Promise<GameLineageReviewItem[]> {
  const result = await pool.query<{
    id: string;
    source_game_id: string;
    source_game_title: string;
    target_game_id: string;
    target_game_title: string;
    relation_kind: GameLineageKind;
    review_status: GameLineageReviewStatus;
    review_note: string | null;
    created_at: Date;
    reviewed_at: Date | null;
    evidence_record_id: string;
    evidence_url: string;
    evidence_rights_status: string;
    source_name: string;
    source_enabled: boolean;
    source_redistribution_status: string;
    source_policy_reviewed_at: Date | null;
    reviewed_by_label: string | null;
  }>(
    "SELECT relation.id, relation.source_game_id, source_game.canonical_title AS source_game_title, " +
    "relation.target_game_id, target_game.canonical_title AS target_game_title, relation.relation_kind, " +
    "relation.review_status, relation.review_note, relation.created_at, relation.reviewed_at, relation.reviewed_by_label, " +
    "relation.evidence_record_id, evidence.evidence_url, evidence.rights_status AS evidence_rights_status, " +
    "source.display_name AS source_name, source.enabled AS source_enabled, " +
    "source.redistribution_status AS source_redistribution_status, source.policy_reviewed_at AS source_policy_reviewed_at " +
    "FROM gia.game_lineage_relations relation " +
    "JOIN gia.games source_game ON source_game.id = relation.source_game_id " +
    "JOIN gia.games target_game ON target_game.id = relation.target_game_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = relation.evidence_record_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE ($1 = 'all' OR relation.review_status = $1) " +
    "ORDER BY CASE relation.review_status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, relation.created_at DESC " +
    "LIMIT 200",
    [status],
  );

  return result.rows.map((row) => ({
    id: row.id,
    sourceGameId: row.source_game_id,
    sourceGameTitle: row.source_game_title,
    targetGameId: row.target_game_id,
    targetGameTitle: row.target_game_title,
    relationKind: row.relation_kind,
    reviewStatus: row.review_status,
    reviewNote: row.review_note,
    createdAt: row.created_at.toISOString(),
    reviewedAt: row.reviewed_at?.toISOString() ?? null,
    evidenceRecordId: row.evidence_record_id,
    evidenceUrl: row.evidence_url,
    evidenceRightsStatus: row.evidence_rights_status,
    sourceName: row.source_name,
    sourceEnabled: row.source_enabled,
    sourceRedistributionStatus: row.source_redistribution_status,
    sourcePolicyReviewed: row.source_policy_reviewed_at !== null,
    reviewedByLabel: row.reviewed_by_label,
  }));
}
