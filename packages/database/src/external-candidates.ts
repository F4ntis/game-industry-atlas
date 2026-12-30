import type { Pool, PoolClient } from "pg";
import { getDatabasePool } from "./index.ts";

export type ExternalEntityCandidateInput = {
  entityKind: "game" | "organization_unit";
  sourceExternalId: string;
  sourceUrl: string;
  canonicalName: string;
  candidateData: Record<string, unknown>;
  candidateSha256: string;
};

export type ExternalEntityCandidateStageSummary = {
  inserted: number;
  refreshed: number;
  preservedReviewed: number;
  skipped: number;
};

export class ExternalEntityCandidateError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ExternalEntityCandidateError";
    this.code = code;
  }
}

const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const EXTERNAL_ID_PATTERN = /^[1-9][0-9]{0,15}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateCandidate(candidate: ExternalEntityCandidateInput) {
  if (!["game", "organization_unit"].includes(candidate.entityKind)) {
    throw new ExternalEntityCandidateError("invalid_entity_kind", "The external entity kind is not supported.");
  }
  if (!EXTERNAL_ID_PATTERN.test(candidate.sourceExternalId)) {
    throw new ExternalEntityCandidateError("invalid_external_id", "The provider ID must be a positive numeric identifier.");
  }
  if (typeof candidate.canonicalName !== "string" || !candidate.canonicalName.trim() || candidate.canonicalName.length > 300) {
    throw new ExternalEntityCandidateError("invalid_name", "The candidate name must contain 1–300 characters.");
  }
  if (!SHA256_PATTERN.test(candidate.candidateSha256)) {
    throw new ExternalEntityCandidateError("invalid_hash", "The candidate hash must be a lowercase SHA-256 digest.");
  }
  if (!candidate.candidateData || typeof candidate.candidateData !== "object" || Array.isArray(candidate.candidateData)) {
    throw new ExternalEntityCandidateError("invalid_candidate_data", "Candidate metadata must be a JSON object.");
  }

  let encoded: string | undefined;
  try {
    encoded = JSON.stringify(candidate.candidateData);
  } catch {
    throw new ExternalEntityCandidateError("invalid_candidate_data", "Candidate metadata must be JSON serializable.");
  }
  if (typeof encoded !== "string") {
    throw new ExternalEntityCandidateError("invalid_candidate_data", "Candidate metadata must serialize to a JSON object.");
  }
  if (Buffer.byteLength(encoded, "utf8") > 16_384) {
    throw new ExternalEntityCandidateError("candidate_data_too_large", "Candidate metadata must be 16 KiB or smaller.");
  }

  let url: URL;
  try {
    url = new URL(candidate.sourceUrl);
  } catch {
    throw new ExternalEntityCandidateError("invalid_source_url", "The provider URL is not valid.");
  }
  const expectedPath = candidate.entityKind === "game" ? "/games/" : "/companies/";
  if (
    url.protocol !== "https:" ||
    url.hostname !== "www.igdb.com" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.startsWith(expectedPath) ||
    !/^[a-z0-9-]+$/.test(url.pathname.slice(expectedPath.length))
  ) {
    throw new ExternalEntityCandidateError("invalid_source_url", "The provider URL must be a canonical IGDB game or company page.");
  }
}

export async function stageExternalEntityCandidatesOnClient(
  client: PoolClient,
  sourceId: string,
  ingestionRunId: string,
  candidates: readonly ExternalEntityCandidateInput[],
): Promise<ExternalEntityCandidateStageSummary> {
  const summary: ExternalEntityCandidateStageSummary = {
    inserted: 0,
    refreshed: 0,
    preservedReviewed: 0,
    skipped: 0,
  };

  if (!candidates.length) return summary;
  if (candidates.length > 500) {
    throw new ExternalEntityCandidateError("batch_too_large", "A staging page cannot contain more than 500 candidates.");
  }

  const sourceResult = await client.query<{
    redistribution_status: "allowed" | "conditional" | "prohibited" | "unknown";
    enabled: boolean;
    policy_reviewed_at: Date | null;
  }>(
    "SELECT redistribution_status, enabled, policy_reviewed_at FROM gia.data_sources " +
    "WHERE id = $1::uuid FOR KEY SHARE",
    [sourceId],
  );
  const source = sourceResult.rows[0];
  if (!source || !source.enabled || source.policy_reviewed_at === null ||
      !["allowed", "conditional"].includes(source.redistribution_status)) {
    throw new ExternalEntityCandidateError(
      "source_policy_blocked",
      "IGDB staging requires an enabled source with a reviewed allowed or conditional redistribution policy.",
    );
  }

  const run = await client.query<{ id: string }>(
    "SELECT id FROM gia.data_ingestion_runs WHERE id = $1::uuid AND source_id = $2::uuid AND status = 'running' FOR KEY SHARE",
    [ingestionRunId, sourceId],
  );
  if (!run.rows[0]) {
    throw new ExternalEntityCandidateError("ingestion_run_not_found", "The active ingestion run was not found for this source.");
  }

  for (const candidate of candidates) {
    validateCandidate(candidate);
    const evidenceExternalId = candidate.entityKind + ":" + candidate.sourceExternalId;
    const sourceUrl = candidate.sourceUrl;
    const evidenceNote = "IGDB discovery candidate. Treat all fields as unverified research hints; confirm material facts with first-party sources.";
    const evidence = await client.query<{ id: string }>(
      "INSERT INTO gia.evidence_records " +
      "(source_id, evidence_url, source_external_id, evidence_kind, rights_status, payload_sha256, factual_note, observed_at) " +
      "VALUES ($1::uuid, $2, $3, 'reputable_secondary', $4, $5, $6, now()) " +
      "ON CONFLICT (source_id, source_external_id) WHERE source_external_id IS NOT NULL " +
      "DO UPDATE SET evidence_url = EXCLUDED.evidence_url, rights_status = EXCLUDED.rights_status, " +
      "payload_sha256 = EXCLUDED.payload_sha256, factual_note = EXCLUDED.factual_note, observed_at = now() " +
      "RETURNING id::text",
      [
        sourceId,
        sourceUrl,
        evidenceExternalId,
        source.redistribution_status,
        candidate.candidateSha256,
        evidenceNote,
      ],
    );
    const evidenceRecordId = evidence.rows[0]?.id;
    if (!evidenceRecordId) {
      throw new ExternalEntityCandidateError("evidence_write_failed", "The candidate evidence record could not be saved.");
    }

    const existing = await client.query<{ id: string; review_status: string }>(
      "SELECT id::text, review_status FROM gia.external_entity_candidates " +
      "WHERE source_id = $1::uuid AND entity_kind = $2 AND source_external_id = $3 FOR UPDATE",
      [sourceId, candidate.entityKind, candidate.sourceExternalId],
    );

    if (existing.rows[0]) {
      await client.query(
        "UPDATE gia.external_entity_candidates SET source_url = $2, canonical_name = $3, " +
        "candidate_data = $4::jsonb, candidate_sha256 = $5, evidence_record_id = $6::uuid, " +
        "last_seen_ingestion_run_id = $7::uuid, last_seen_at = now(), updated_at = now() WHERE id = $1::uuid",
        [
          existing.rows[0].id,
          sourceUrl,
          candidate.canonicalName.trim(),
          JSON.stringify(candidate.candidateData),
          candidate.candidateSha256,
          evidenceRecordId,
          ingestionRunId,
        ],
      );
      summary.refreshed += 1;
      if (existing.rows[0].review_status !== "pending") summary.preservedReviewed += 1;
      continue;
    }

    await client.query(
      "INSERT INTO gia.external_entity_candidates " +
      "(source_id, entity_kind, source_external_id, source_url, canonical_name, candidate_data, " +
      "candidate_sha256, evidence_record_id, first_seen_ingestion_run_id, last_seen_ingestion_run_id) " +
      "VALUES ($1::uuid, $2, $3, $4, $5, $6::jsonb, $7, $8::uuid, $9::uuid, $9::uuid)",
      [
        sourceId,
        candidate.entityKind,
        candidate.sourceExternalId,
        sourceUrl,
        candidate.canonicalName.trim(),
        JSON.stringify(candidate.candidateData),
        candidate.candidateSha256,
        evidenceRecordId,
        ingestionRunId,
      ],
    );
    summary.inserted += 1;
  }

  return summary;
}

export async function stageExternalEntityCandidates(
  sourceId: string,
  ingestionRunId: string,
  candidates: readonly ExternalEntityCandidateInput[],
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await stageExternalEntityCandidatesOnClient(client, sourceId, ingestionRunId, candidates);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}


export type ExternalEntityCandidateReviewStatus = "pending" | "approved" | "rejected" | "duplicate";
export type ExternalEntityCandidateKind = "game" | "organization_unit";
export type ExternalEntityCandidateDecision = Exclude<ExternalEntityCandidateReviewStatus, "pending">;

type ExternalEntityCandidateQueryable = Pick<Pool, "query">;

export type ExternalEntityCandidateReviewFilters = {
  reviewStatus?: ExternalEntityCandidateReviewStatus | "all";
  entityKind?: ExternalEntityCandidateKind | "all";
  query?: string;
  page?: number;
  pageSize?: number;
};

export type ExternalEntityCandidateReviewItem = {
  id: string;
  entityKind: ExternalEntityCandidateKind;
  sourceExternalId: string;
  sourceUrl: string;
  canonicalName: string;
  candidateData: Record<string, unknown>;
  candidateSha256: string;
  reviewStatus: ExternalEntityCandidateReviewStatus;
  reviewNote: string | null;
  reviewedByLabel: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  reviewedAt: string | null;
  firstSeenIngestionRunId: string;
  lastSeenIngestionRunId: string;
  sourceDisplayName: string;
  licenseName: string | null;
  redistributionStatus: string;
  sourceEnabled: boolean;
  sourcePolicyReviewed: boolean;
  evidenceRightsStatus: string;
  evidenceObservedAt: string;
  resolvedGameId: string | null;
  resolvedGameTitle: string | null;
  resolvedOrganizationUnitId: string | null;
  resolvedOrganizationName: string | null;
  canonicalLinkEvidenceRecordId: string | null;
  canonicalLinkedByLabel: string | null;
  canonicalLinkedAt: string | null;
};

type ExternalEntityCandidateReviewRow = {
  id: string;
  entity_kind: ExternalEntityCandidateKind;
  source_external_id: string;
  source_url: string;
  canonical_name: string;
  candidate_data: Record<string, unknown>;
  candidate_sha256: string;
  review_status: ExternalEntityCandidateReviewStatus;
  review_note: string | null;
  reviewed_by_label: string | null;
  first_seen_at: Date;
  last_seen_at: Date;
  reviewed_at: Date | null;
  first_seen_ingestion_run_id: string;
  last_seen_ingestion_run_id: string;
  source_display_name: string;
  license_name: string | null;
  redistribution_status: string;
  source_enabled: boolean;
  source_policy_reviewed_at: Date | null;
  evidence_rights_status: string;
  evidence_observed_at: Date;
  resolved_game_id: string | null;
  resolved_game_title: string | null;
  resolved_organization_unit_id: string | null;
  resolved_organization_name: string | null;
  canonical_link_evidence_record_id: string | null;
  canonical_linked_by_label: string | null;
  canonical_linked_at: Date | null;
};

function normalizeExternalCandidatePagination(page = 1, pageSize = 20) {
  const safePage = Number.isSafeInteger(page) ? Math.min(10_000, Math.max(1, page)) : 1;
  const safePageSize = Number.isSafeInteger(pageSize) ? Math.min(50, Math.max(1, pageSize)) : 20;
  return { page: safePage, pageSize: safePageSize, offset: (safePage - 1) * safePageSize };
}

function mapExternalCandidateReviewRow(row: ExternalEntityCandidateReviewRow): ExternalEntityCandidateReviewItem {
  return {
    id: row.id,
    entityKind: row.entity_kind,
    sourceExternalId: row.source_external_id,
    sourceUrl: row.source_url,
    canonicalName: row.canonical_name,
    candidateData: row.candidate_data,
    candidateSha256: row.candidate_sha256.trim(),
    reviewStatus: row.review_status,
    reviewNote: row.review_note,
    reviewedByLabel: row.reviewed_by_label,
    firstSeenAt: row.first_seen_at.toISOString(),
    lastSeenAt: row.last_seen_at.toISOString(),
    reviewedAt: row.reviewed_at?.toISOString() ?? null,
    firstSeenIngestionRunId: row.first_seen_ingestion_run_id,
    lastSeenIngestionRunId: row.last_seen_ingestion_run_id,
    sourceDisplayName: row.source_display_name,
    licenseName: row.license_name,
    redistributionStatus: row.redistribution_status,
    sourceEnabled: row.source_enabled,
    sourcePolicyReviewed: row.source_policy_reviewed_at !== null,
    evidenceRightsStatus: row.evidence_rights_status,
    evidenceObservedAt: row.evidence_observed_at.toISOString(),
    resolvedGameId: row.resolved_game_id,
    resolvedGameTitle: row.resolved_game_title,
    resolvedOrganizationUnitId: row.resolved_organization_unit_id,
    resolvedOrganizationName: row.resolved_organization_name,
    canonicalLinkEvidenceRecordId: row.canonical_link_evidence_record_id,
    canonicalLinkedByLabel: row.canonical_linked_by_label,
    canonicalLinkedAt: row.canonical_linked_at?.toISOString() ?? null,
  };
}

export async function listExternalEntityCandidates(
  filters: ExternalEntityCandidateReviewFilters = {},
  executor: ExternalEntityCandidateQueryable = getDatabasePool(),
): Promise<{
  items: ExternalEntityCandidateReviewItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const status = filters.reviewStatus ?? "pending";
  if (!["pending", "approved", "rejected", "duplicate", "all"].includes(status)) {
    throw new ExternalEntityCandidateError("invalid_status", "Unsupported external candidate review status.");
  }

  const entityKind = filters.entityKind ?? "all";
  if (!["game", "organization_unit", "all"].includes(entityKind)) {
    throw new ExternalEntityCandidateError("invalid_entity_kind", "Entity kind must be game, organization_unit or all.");
  }

  const pagination = normalizeExternalCandidatePagination(filters.page, filters.pageSize);
  const query = filters.query?.trim().slice(0, 100) || null;
  const whereSql = [
    "($1::text = 'all' OR candidate.review_status = $1)",
    "AND ($2::text = 'all' OR candidate.entity_kind = $2)",
    "AND ($3::text IS NULL OR position(lower($3) in lower(candidate.canonical_name)) > 0",
    "  OR position(lower($3) in lower(candidate.source_external_id)) > 0)",
  ].join("\n");
  const values = [status, entityKind, query];

  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.external_entity_candidates candidate WHERE " + whereSql,
    values,
  );
  const result = await executor.query<ExternalEntityCandidateReviewRow>(
    "SELECT candidate.id::text, candidate.entity_kind, candidate.source_external_id, candidate.source_url, " +
    "candidate.canonical_name, candidate.candidate_data, candidate.candidate_sha256, " +
    "candidate.review_status, candidate.review_note, candidate.reviewed_by_label, " +
    "candidate.first_seen_at, candidate.last_seen_at, candidate.reviewed_at, " +
    "candidate.first_seen_ingestion_run_id::text, candidate.last_seen_ingestion_run_id::text, " +
    "source.display_name AS source_display_name, source.license_name, source.redistribution_status, " +
    "source.enabled AS source_enabled, source.policy_reviewed_at AS source_policy_reviewed_at, " +
    "evidence.rights_status AS evidence_rights_status, evidence.observed_at AS evidence_observed_at, " +
    "candidate.resolved_game_id::text, resolved_game.canonical_title AS resolved_game_title, " +
    "candidate.resolved_organization_unit_id::text, resolved_org.display_name AS resolved_organization_name, " +
    "candidate.canonical_link_evidence_record_id::text, candidate.canonical_linked_by_label, candidate.canonical_linked_at " +
    "FROM gia.external_entity_candidates candidate " +
    "JOIN gia.data_sources source ON source.id = candidate.source_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = candidate.evidence_record_id " +
    "LEFT JOIN gia.games resolved_game ON resolved_game.id = candidate.resolved_game_id " +
    "LEFT JOIN gia.organization_units resolved_org ON resolved_org.id = candidate.resolved_organization_unit_id " +
    "WHERE " + whereSql +
    " ORDER BY CASE candidate.review_status WHEN 'pending' THEN 0 ELSE 1 END, " +
    "candidate.last_seen_at DESC, lower(candidate.canonical_name), candidate.id " +
    "LIMIT $4 OFFSET $5",
    [...values, pagination.pageSize, pagination.offset],
  );

  const total = Number(count.rows[0]?.total ?? 0);
  return {
    items: result.rows.map(mapExternalCandidateReviewRow),
    total,
    page: pagination.page,
    pageSize: pagination.pageSize,
    totalPages: Math.ceil(total / pagination.pageSize),
  };
}

export type ExternalEntityCandidateReviewInput = {
  candidateId: string;
  reviewStatus: ExternalEntityCandidateDecision;
  reviewerLabel: string;
  reviewNote?: string | null;
};

function normalizeExternalCandidateReviewNote(value: string | null | undefined) {
  const note = value?.trim() || null;
  if (note && note.length > 1000) {
    throw new ExternalEntityCandidateError("invalid_request", "Review note must not exceed 1,000 characters.");
  }
  return note;
}

function normalizeExternalCandidateReviewer(value: string) {
  const label = value.trim();
  if (!label || label.length > 120) {
    throw new ExternalEntityCandidateError("invalid_request", "Reviewer label must contain 1–120 characters.");
  }
  return label;
}

export async function reviewExternalEntityCandidateOnClient(
  client: PoolClient,
  input: ExternalEntityCandidateReviewInput,
): Promise<{ id: string; entityKind: ExternalEntityCandidateKind; reviewStatus: ExternalEntityCandidateDecision; reviewedAt: string; reviewerLabel: string }> {
  if (!UUID_PATTERN.test(input.candidateId)) {
    throw new ExternalEntityCandidateError("invalid_request", "candidateId must be a UUID.");
  }
  if (!["approved", "rejected", "duplicate"].includes(input.reviewStatus)) {
    throw new ExternalEntityCandidateError("invalid_request", "A review decision must be approved, rejected or duplicate.");
  }
  const reviewerLabel = normalizeExternalCandidateReviewer(input.reviewerLabel);
  const reviewNote = normalizeExternalCandidateReviewNote(input.reviewNote);

  const selected = await client.query<{
    id: string;
    entity_kind: ExternalEntityCandidateKind;
    review_status: ExternalEntityCandidateReviewStatus;
  }>(
    "SELECT candidate.id::text, candidate.entity_kind, candidate.review_status " +
    "FROM gia.external_entity_candidates candidate " +
    "WHERE candidate.id = $1::uuid FOR UPDATE OF candidate",
    [input.candidateId],
  );
  const candidate = selected.rows[0];
  if (!candidate) {
    throw new ExternalEntityCandidateError("candidate_not_found", "The external entity candidate does not exist.");
  }
  if (candidate.review_status !== "pending") {
    throw new ExternalEntityCandidateError("already_reviewed", "Only pending external entity candidates can be reviewed.");
  }

  const updated = await client.query<{ reviewed_at: Date }>(
    "UPDATE gia.external_entity_candidates SET review_status = $2, review_note = $3, " +
    "reviewed_by_label = $4, reviewed_at = now(), updated_at = now() " +
    "WHERE id = $1::uuid AND review_status = 'pending' RETURNING reviewed_at",
    [input.candidateId, input.reviewStatus, reviewNote, reviewerLabel],
  );
  if (!updated.rows[0]) {
    throw new ExternalEntityCandidateError("already_reviewed", "The external entity candidate was reviewed by another request.");
  }

  await client.query(
    "INSERT INTO gia.external_entity_candidate_review_events " +
    "(candidate_id, from_status, to_status, reviewer_label, review_note) " +
    "VALUES ($1::uuid, 'pending', $2, $3, $4)",
    [input.candidateId, input.reviewStatus, reviewerLabel, reviewNote],
  );

  return {
    id: input.candidateId,
    entityKind: candidate.entity_kind,
    reviewStatus: input.reviewStatus,
    reviewedAt: updated.rows[0].reviewed_at.toISOString(),
    reviewerLabel,
  };
}

export async function reviewExternalEntityCandidate(
  input: ExternalEntityCandidateReviewInput,
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await reviewExternalEntityCandidateOnClient(client, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}


export type ExternalEntityLinkTarget = {
  id: string;
  entityKind: ExternalEntityCandidateKind;
  canonicalName: string;
  canonicalSlug: string | null;
  legalName: string | null;
};

export type ExternalEntityLinkEvidence = {
  id: string;
  evidenceUrl: string;
  evidenceKind: string;
  sourceExternalId: string | null;
  factualNote: string | null;
  rightsStatus: string;
  sourceName: string;
  sourceEnabled: boolean;
  redistributionStatus: string;
  sourcePolicyReviewed: boolean;
};

const ALLOWED_CANONICAL_LINK_EVIDENCE_KINDS = [
  "official_api",
  "official_page",
  "regulatory_filing",
  "manual_review",
] as const;

export async function searchExternalEntityLinkTargets(
  entityKind: ExternalEntityCandidateKind,
  query: string,
  executor: ExternalEntityCandidateQueryable = getDatabasePool(),
): Promise<ExternalEntityLinkTarget[]> {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 100) {
    throw new ExternalEntityCandidateError("invalid_request", "Canonical entity search requires 2–100 characters.");
  }
  if (entityKind === "game") {
    const result = await executor.query<{
      id: string;
      canonical_title: string;
      canonical_slug: string | null;
    }>(
      "SELECT id::text, canonical_title, canonical_slug FROM gia.games " +
      "WHERE position(lower($1) in lower(canonical_title)) > 0 " +
      "OR position(lower($1) in lower(COALESCE(canonical_slug, ''))) > 0 " +
      "ORDER BY (lower(canonical_title) = lower($1)) DESC, lower(canonical_title), id LIMIT 15",
      [normalized],
    );
    return result.rows.map((row) => ({
      id: row.id,
      entityKind: "game",
      canonicalName: row.canonical_title,
      canonicalSlug: row.canonical_slug,
      legalName: null,
    }));
  }

  const result = await executor.query<{
    id: string;
    display_name: string;
    canonical_slug: string | null;
    legal_name: string | null;
  }>(
    "SELECT organization.id::text, organization.display_name, organization.canonical_slug, legal_entity.legal_name " +
    "FROM gia.organization_units organization " +
    "LEFT JOIN gia.legal_entities legal_entity ON legal_entity.id = organization.legal_entity_id " +
    "WHERE position(lower($1) in lower(organization.display_name)) > 0 " +
    "OR position(lower($1) in lower(COALESCE(legal_entity.legal_name, ''))) > 0 " +
    "OR position(lower($1) in lower(COALESCE(organization.canonical_slug, ''))) > 0 " +
    "ORDER BY (lower(organization.display_name) = lower($1)) DESC, lower(organization.display_name), organization.id LIMIT 15",
    [normalized],
  );
  return result.rows.map((row) => ({
    id: row.id,
    entityKind: "organization_unit",
    canonicalName: row.display_name,
    canonicalSlug: row.canonical_slug,
    legalName: row.legal_name,
  }));
}

export async function searchExternalEntityLinkEvidence(
  query: string,
  executor: ExternalEntityCandidateQueryable = getDatabasePool(),
): Promise<ExternalEntityLinkEvidence[]> {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 200) {
    throw new ExternalEntityCandidateError("invalid_request", "Verification evidence search requires 2–200 characters.");
  }

  const result = await executor.query<{
    id: string;
    evidence_url: string;
    evidence_kind: string;
    source_external_id: string | null;
    factual_note: string | null;
    rights_status: string;
    source_name: string;
    source_category: string;
    source_enabled: boolean;
    redistribution_status: string;
    policy_reviewed_at: Date | null;
  }>(
    "SELECT evidence.id::text, evidence.evidence_url, evidence.evidence_kind, evidence.source_external_id, " +
    "evidence.factual_note, evidence.rights_status, source.display_name AS source_name, " +
    "source.source_category, source.enabled AS source_enabled, source.redistribution_status, source.policy_reviewed_at " +
    "FROM gia.evidence_records evidence " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE evidence.rights_status = 'allowed' " +
    "AND source.source_category = ANY(ARRAY['official_api','official_website','public_register','manual']::text[]) " +
    "AND source.enabled = true AND source.redistribution_status = 'allowed' " +
    "AND source.policy_reviewed_at IS NOT NULL " +
    "AND (source.attribution_required = false OR NULLIF(trim(source.attribution_text), '') IS NOT NULL) " +
    "AND evidence.evidence_kind = ANY($2::text[]) " +
    "AND (position(lower($1) in lower(evidence.evidence_url)) > 0 " +
    "OR position(lower($1) in lower(COALESCE(evidence.source_external_id, ''))) > 0 " +
    "OR position(lower($1) in lower(COALESCE(evidence.factual_note, ''))) > 0) " +
    "ORDER BY evidence.observed_at DESC, evidence.id LIMIT 15",
    [normalized, [...ALLOWED_CANONICAL_LINK_EVIDENCE_KINDS]],
  );

  return result.rows.map((row) => ({
    id: row.id,
    evidenceUrl: row.evidence_url,
    evidenceKind: row.evidence_kind,
    sourceExternalId: row.source_external_id,
    factualNote: row.factual_note,
    rightsStatus: row.rights_status,
    sourceName: row.source_name,
    sourceEnabled: row.source_enabled,
    redistributionStatus: row.redistribution_status,
    sourcePolicyReviewed: row.policy_reviewed_at !== null,
  }));
}

export type ExternalEntityCanonicalLinkInput = {
  candidateId: string;
  canonicalEntityId: string;
  evidenceRecordId: string;
  reviewerLabel: string;
  linkNote?: string | null;
};

export async function linkExternalEntityCandidateOnClient(
  client: PoolClient,
  input: ExternalEntityCanonicalLinkInput,
): Promise<{
  candidateId: string;
  entityKind: ExternalEntityCandidateKind;
  canonicalEntityId: string;
  canonicalName: string;
  externalIdentifierId: string;
  evidenceRecordId: string;
  fieldEvidenceId: string;
  reviewerLabel: string;
  linkedAt: string;
}> {
  if (!UUID_PATTERN.test(input.candidateId)) {
    throw new ExternalEntityCandidateError("invalid_request", "candidateId must be a UUID.");
  }
  if (!UUID_PATTERN.test(input.canonicalEntityId)) {
    throw new ExternalEntityCandidateError("invalid_request", "canonicalEntityId must be a UUID.");
  }
  if (!UUID_PATTERN.test(input.evidenceRecordId)) {
    throw new ExternalEntityCandidateError("invalid_request", "evidenceRecordId must be a UUID.");
  }
  const reviewerLabel = normalizeExternalCandidateReviewer(input.reviewerLabel);
  const linkNote = normalizeExternalCandidateReviewNote(input.linkNote);

  const selected = await client.query<{
    id: string;
    entity_kind: ExternalEntityCandidateKind;
    source_id: string;
    source_external_id: string;
    review_status: ExternalEntityCandidateReviewStatus;
    resolved_game_id: string | null;
    resolved_organization_unit_id: string | null;
    canonical_linked_at: Date | null;
  }>(
    "SELECT id::text, entity_kind, source_id::text, source_external_id, review_status, " +
    "resolved_game_id::text, resolved_organization_unit_id::text, canonical_linked_at " +
    "FROM gia.external_entity_candidates WHERE id = $1::uuid FOR UPDATE",
    [input.candidateId],
  );
  const candidate = selected.rows[0];
  if (!candidate) {
    throw new ExternalEntityCandidateError("candidate_not_found", "The external entity candidate does not exist.");
  }
  if (candidate.review_status !== "approved") {
    throw new ExternalEntityCandidateError("candidate_not_approved", "Only approved research candidates can be linked to canonical entities.");
  }
  if (candidate.canonical_linked_at !== null) {
    throw new ExternalEntityCandidateError("already_linked", "This external candidate is already linked to a canonical entity.");
  }
  if (candidate.resolved_game_id !== null || candidate.resolved_organization_unit_id !== null) {
    throw new ExternalEntityCandidateError("legacy_resolution_exists", "This candidate has a legacy resolution. Review it manually before creating a new canonical link.");
  }

  const candidateSourceResult = await client.query<{
    source_category: string;
    enabled: boolean;
    redistribution_status: string;
    policy_reviewed_at: Date | null;
    attribution_required: boolean;
    attribution_text: string | null;
  }>(
    "SELECT source_category, enabled, redistribution_status, policy_reviewed_at, " +
    "attribution_required, attribution_text " +
    "FROM gia.data_sources WHERE id = $1::uuid FOR KEY SHARE",
    [candidate.source_id],
  );
  const candidateSource = candidateSourceResult.rows[0];
  if (
    !candidateSource ||
    candidateSource.source_category !== "community" ||
    !candidateSource.enabled ||
    candidateSource.redistribution_status !== "allowed" ||
    candidateSource.policy_reviewed_at === null ||
    (candidateSource.attribution_required && !candidateSource.attribution_text?.trim())
  ) {
    throw new ExternalEntityCandidateError(
      "candidate_source_blocked",
      "The IGDB source must remain enabled with an explicitly reviewed allowed policy and any required attribution before canonical linking.",
    );
  }

  let canonicalName: string;
  if (candidate.entity_kind === "game") {
    const target = await client.query<{ canonical_title: string }>(
      "SELECT canonical_title FROM gia.games WHERE id = $1::uuid FOR KEY SHARE",
      [input.canonicalEntityId],
    );
    if (!target.rows[0]) {
      throw new ExternalEntityCandidateError("canonical_entity_not_found", "The selected canonical game does not exist.");
    }
    canonicalName = target.rows[0].canonical_title;
  } else {
    const target = await client.query<{ display_name: string }>(
      "SELECT display_name FROM gia.organization_units WHERE id = $1::uuid FOR KEY SHARE",
      [input.canonicalEntityId],
    );
    if (!target.rows[0]) {
      throw new ExternalEntityCandidateError("canonical_entity_not_found", "The selected canonical company does not exist.");
    }
    canonicalName = target.rows[0].display_name;
  }

  const evidenceResult = await client.query<{
    id: string;
    evidence_kind: string;
    rights_status: string;
    source_category: string;
    source_enabled: boolean;
    redistribution_status: string;
    policy_reviewed_at: Date | null;
    attribution_required: boolean;
    attribution_text: string | null;
  }>(
    "SELECT evidence.id::text, evidence.evidence_kind, evidence.rights_status, " +
    "source.source_category, source.enabled AS source_enabled, source.redistribution_status, source.policy_reviewed_at, " +
    "source.attribution_required, source.attribution_text " +
    "FROM gia.evidence_records evidence " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE evidence.id = $1::uuid FOR KEY SHARE OF evidence, source",
    [input.evidenceRecordId],
  );
  const evidence = evidenceResult.rows[0];
  if (!evidence) {
    throw new ExternalEntityCandidateError("evidence_not_found", "The first-party verification evidence does not exist.");
  }
  if (
    !ALLOWED_CANONICAL_LINK_EVIDENCE_KINDS.includes(evidence.evidence_kind as typeof ALLOWED_CANONICAL_LINK_EVIDENCE_KINDS[number]) ||
    evidence.rights_status !== "allowed" ||
    !["official_api", "official_website", "public_register", "manual"].includes(evidence.source_category) ||
    !evidence.source_enabled ||
    evidence.redistribution_status !== "allowed" ||
    evidence.policy_reviewed_at === null ||
    (evidence.attribution_required && !evidence.attribution_text?.trim())
  ) {
    throw new ExternalEntityCandidateError(
      "link_evidence_blocked",
      "Linking requires allowed official/manual evidence from an enabled, reviewed source with allowed redistribution rights.",
    );
  }

  const namespace = candidate.entity_kind === "game" ? "igdb.game" : "igdb.company";
  const existingIdentifier = await client.query<{ id: string; entity_id: string }>(
    "SELECT id::text, entity_id::text FROM gia.external_identifiers " +
    "WHERE namespace = $1 AND external_id = $2 FOR UPDATE",
    [namespace, candidate.source_external_id],
  );
  if (existingIdentifier.rows[0]) {
    if (existingIdentifier.rows[0].entity_id !== input.canonicalEntityId) {
      throw new ExternalEntityCandidateError("identifier_conflict", "This IGDB identifier is already linked to a different canonical entity.");
    }
    throw new ExternalEntityCandidateError("identifier_already_linked", "This IGDB identifier already exists on the selected canonical entity.");
  }

  const externalIdentifier = await client.query<{ id: string }>(
    "INSERT INTO gia.external_identifiers (entity_kind, entity_id, namespace, external_id, source_id) " +
    "VALUES ($1, $2::uuid, $3, $4, $5::uuid) RETURNING id::text",
    [
      candidate.entity_kind,
      input.canonicalEntityId,
      namespace,
      candidate.source_external_id,
      candidate.source_id,
    ],
  );
  const externalIdentifierId = externalIdentifier.rows[0].id;

  const fieldEvidence = await client.query<{ id: string }>(
    "INSERT INTO gia.field_evidence " +
    "(entity_kind, entity_id, field_path, evidence_record_id, confidence, review_status, reviewed_at, review_note) " +
    "VALUES ($1, $2::uuid, $3, $4::uuid, 1.000, 'approved', now(), $5) RETURNING id::text",
    [
      candidate.entity_kind,
      input.canonicalEntityId,
      "external_identifiers." + namespace,
      input.evidenceRecordId,
      linkNote ?? "The provider identifier was manually matched to this existing canonical entity using first-party/manual evidence. No candidate metadata was copied.",
    ],
  );
  const fieldEvidenceId = fieldEvidence.rows[0].id;

  const linked = await client.query<{ linked_at: Date }>(
    "UPDATE gia.external_entity_candidates SET " +
    "resolved_game_id = CASE WHEN entity_kind = 'game' THEN $2::uuid ELSE NULL END, " +
    "resolved_organization_unit_id = CASE WHEN entity_kind = 'organization_unit' THEN $2::uuid ELSE NULL END, " +
    "canonical_link_evidence_record_id = $3::uuid, canonical_linked_by_label = $4, canonical_linked_at = now(), " +
    "updated_at = now() WHERE id = $1::uuid AND canonical_linked_at IS NULL " +
    "RETURNING canonical_linked_at AS linked_at",
    [input.candidateId, input.canonicalEntityId, input.evidenceRecordId, reviewerLabel],
  );
  if (!linked.rows[0]) {
    throw new ExternalEntityCandidateError("already_linked", "This external candidate was linked by another request.");
  }

  await client.query(
    "INSERT INTO gia.external_entity_candidate_links " +
    "(candidate_id, entity_kind, canonical_entity_id, external_identifier_id, evidence_record_id, " +
    "field_evidence_id, reviewer_label, link_note) " +
    "VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7, $8)",
    [
      input.candidateId,
      candidate.entity_kind,
      input.canonicalEntityId,
      externalIdentifierId,
      input.evidenceRecordId,
      fieldEvidenceId,
      reviewerLabel,
      linkNote,
    ],
  );

  return {
    candidateId: input.candidateId,
    entityKind: candidate.entity_kind,
    canonicalEntityId: input.canonicalEntityId,
    canonicalName,
    externalIdentifierId,
    evidenceRecordId: input.evidenceRecordId,
    fieldEvidenceId,
    reviewerLabel,
    linkedAt: linked.rows[0].linked_at.toISOString(),
  };
}

export async function linkExternalEntityCandidate(
  input: ExternalEntityCanonicalLinkInput,
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await linkExternalEntityCandidateOnClient(client, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if ((error as { code?: string })?.code === "23505") {
      throw new ExternalEntityCandidateError("identifier_conflict", "The IGDB identifier or candidate link already exists.");
    }
    throw error;
  } finally {
    client.release();
  }
}
