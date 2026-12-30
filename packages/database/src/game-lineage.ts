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
  reviewNote?: string | null;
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
    "UPDATE gia.game_lineage_relations SET review_status = $2, review_note = $3, " +
    "reviewed_at = now(), updated_at = now() " +
    "WHERE id = $1::uuid AND review_status = 'pending' RETURNING reviewed_at",
    [input.relationId, input.reviewStatus, reviewNote],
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
  const result = await pool.query<{ id: string; canonical_title: string; canonical_slug: string | null }>(
    "SELECT id, canonical_title, canonical_slug FROM gia.games " +
    "WHERE canonical_title ILIKE $1 OR COALESCE(canonical_slug, '') ILIKE $1 " +
    "ORDER BY canonical_title, id LIMIT 15",
    ["%" + normalized.replace(/[\\%_]/g, "\\\\export async function listGameLineageForCuration(
  status: GameLineageReviewStatus | "all" = "pending",") + "%"],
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
    "WHERE evidence.evidence_url ILIKE $1 " +
    "OR COALESCE(evidence.source_external_id, '') ILIKE $1 " +
    "OR COALESCE(evidence.factual_note, '') ILIKE $1 " +
    "ORDER BY evidence.observed_at DESC NULLS LAST, evidence.id LIMIT 15",
    ["%" + normalized.replace(/[\\%_]/g, "\\\\export async function listGameLineageForCuration(
  status: GameLineageReviewStatus | "all" = "pending",") + "%"],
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
  }>(
    "SELECT relation.id, relation.source_game_id, source_game.canonical_title AS source_game_title, " +
    "relation.target_game_id, target_game.canonical_title AS target_game_title, relation.relation_kind, " +
    "relation.review_status, relation.review_note, relation.created_at, relation.reviewed_at, " +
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
  }));
}
