import { Pool, type PoolClient } from "pg";
import { getDatabasePool } from "./index.ts";

export type CandidateRole = "developer" | "publisher";

export type SourceImportCandidate = {
  sourceExternalId: string;
  sourceUrl: string;
  canonicalName: string;
  candidateRoles: CandidateRole[];
  candidateData: Record<string, string | string[] | null>;
  candidateSha256: string;
};

export type StageImportResult = {
  inserted: number;
  refreshed: number;
  preservedReviewed: number;
};

type CandidateInputRow = {
  inserted: boolean;
  review_status: "pending" | "approved" | "rejected" | "duplicate";
};

function validateCandidate(candidate: SourceImportCandidate): void {
  if (!/^Q[1-9][0-9]*$/.test(candidate.sourceExternalId)) {
    throw new Error("Candidate source identifier must be a Wikidata QID");
  }
  if (candidate.sourceUrl !== "https://www.wikidata.org/entity/" + candidate.sourceExternalId) {
    throw new Error("Candidate source URL must match its Wikidata QID");
  }
  if (!candidate.canonicalName.trim() || candidate.canonicalName.length > 300) {
    throw new Error("Candidate name must contain 1 to 300 characters");
  }
  if (
    !candidate.candidateRoles.length ||
    candidate.candidateRoles.length > 2 ||
    candidate.candidateRoles.some((role) => role !== "developer" && role !== "publisher")
  ) {
    throw new Error("Candidate roles must contain developer and/or publisher");
  }
  if (!/^[a-f0-9]{64}$/.test(candidate.candidateSha256)) {
    throw new Error("Candidate SHA-256 is invalid");
  }
  if (
    candidate.candidateData === null ||
    typeof candidate.candidateData !== "object" ||
    Array.isArray(candidate.candidateData)
  ) {
    throw new Error("Candidate data must be a JSON object");
  }
  if (Buffer.byteLength(JSON.stringify(candidate.candidateData), "utf8") > 8192) {
    throw new Error("Normalized candidate data exceeds the 8 KiB limit");
  }
}

export async function stageImportCandidatesOnClient(
  client: PoolClient,
  sourceId: string,
  ingestionRunId: string,
  candidates: SourceImportCandidate[],
): Promise<StageImportResult> {
  if (!sourceId || !ingestionRunId) {
    throw new Error("Source and ingestion run IDs are required");
  }
  if (candidates.length > 1000) {
    throw new Error("A single staging batch is limited to 1,000 candidates");
  }
  if (!candidates.length) {
    return { inserted: 0, refreshed: 0, preservedReviewed: 0 };
  }

  const seen = new Set<string>();
  for (const candidate of candidates) {
    validateCandidate(candidate);
    if (seen.has(candidate.sourceExternalId)) {
      throw new Error("A staging batch cannot contain duplicate Wikidata QIDs");
    }
    seen.add(candidate.sourceExternalId);
  }

  const payload = JSON.stringify(candidates.map((candidate) => ({
    source_external_id: candidate.sourceExternalId,
    source_url: candidate.sourceUrl,
    canonical_name: candidate.canonicalName,
    candidate_roles: [...new Set(candidate.candidateRoles)].sort(),
    candidate_data: candidate.candidateData,
    candidate_sha256: candidate.candidateSha256,
  })));

  const result = await client.query<CandidateInputRow>(
    "WITH candidate_input AS (" +
      "SELECT * FROM jsonb_to_recordset($3::jsonb) AS candidate(" +
      "source_external_id text, source_url text, canonical_name text, " +
      "candidate_roles text[], candidate_data jsonb, candidate_sha256 char(64))" +
    "), evidence_upsert AS (" +
      "INSERT INTO gia.evidence_records (" +
      "source_id, evidence_url, source_external_id, evidence_kind, rights_status, payload_sha256, factual_note" +
      ") " +
      "SELECT $1::uuid, candidate.source_url, candidate.source_external_id, " +
      "'other', 'allowed', candidate.candidate_sha256, " +
      "'Wikidata structured-data candidate; review required before canonical publication.' " +
      "FROM candidate_input AS candidate " +
      "ON CONFLICT (source_id, source_external_id) WHERE source_external_id IS NOT NULL " +
      "DO UPDATE SET evidence_url = EXCLUDED.evidence_url, " +
      "rights_status = EXCLUDED.rights_status, payload_sha256 = EXCLUDED.payload_sha256, " +
      "factual_note = EXCLUDED.factual_note, observed_at = now() " +
      "RETURNING id, source_external_id" +
    "), staged AS (" +
      "INSERT INTO gia.source_import_candidates (" +
      "source_id, entity_kind, source_external_id, source_url, canonical_name, candidate_roles, " +
      "candidate_data, candidate_sha256, evidence_record_id, " +
      "first_seen_ingestion_run_id, last_seen_ingestion_run_id" +
      ") " +
      "SELECT $1::uuid, 'organization', candidate.source_external_id, candidate.source_url, " +
      "candidate.canonical_name, candidate.candidate_roles, candidate.candidate_data, " +
      "candidate.candidate_sha256, evidence.id, $2::uuid, $2::uuid " +
      "FROM candidate_input AS candidate " +
      "JOIN evidence_upsert AS evidence USING (source_external_id) " +
      "ON CONFLICT (source_id, entity_kind, source_external_id) DO UPDATE SET " +
      "source_url = CASE WHEN source_import_candidates.review_status = 'pending' " +
      "THEN EXCLUDED.source_url ELSE source_import_candidates.source_url END, " +
      "canonical_name = CASE WHEN source_import_candidates.review_status = 'pending' " +
      "THEN EXCLUDED.canonical_name ELSE source_import_candidates.canonical_name END, " +
      "candidate_roles = CASE WHEN source_import_candidates.review_status = 'pending' " +
      "THEN EXCLUDED.candidate_roles ELSE source_import_candidates.candidate_roles END, " +
      "candidate_data = CASE WHEN source_import_candidates.review_status = 'pending' " +
      "THEN EXCLUDED.candidate_data ELSE source_import_candidates.candidate_data END, " +
      "candidate_sha256 = CASE WHEN source_import_candidates.review_status = 'pending' " +
      "THEN EXCLUDED.candidate_sha256 ELSE source_import_candidates.candidate_sha256 END, " +
      "evidence_record_id = EXCLUDED.evidence_record_id, " +
      "last_seen_ingestion_run_id = EXCLUDED.last_seen_ingestion_run_id, " +
      "last_seen_at = now(), updated_at = now() " +
      "RETURNING (xmax = 0) AS inserted, review_status" +
    ") " +
    "SELECT inserted, review_status FROM staged",
    [sourceId, ingestionRunId, payload],
  );

  const inserted = result.rows.filter((row) => row.inserted).length;
  const preservedReviewed = result.rows.filter(
    (row) => !row.inserted && row.review_status !== "pending",
  ).length;

  return {
    inserted,
    refreshed: result.rows.length - inserted - preservedReviewed,
    preservedReviewed,
  };
}

export async function stageImportCandidates(
  sourceId: string,
  ingestionRunId: string,
  candidates: SourceImportCandidate[],
  pool: Pool = getDatabasePool(),
): Promise<StageImportResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await stageImportCandidatesOnClient(client, sourceId, ingestionRunId, candidates);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}


export type CandidateReviewStatus = "pending" | "approved" | "rejected" | "duplicate";
export type CandidateReviewDecision = Exclude<CandidateReviewStatus, "pending">;

type CandidateQueryable = Pick<Pool, "query">;

export type ImportCandidateFilters = {
  reviewStatus?: CandidateReviewStatus | "all";
  query?: string;
  page?: number;
  pageSize?: number;
};

export type ImportCandidateReviewItem = {
  id: string;
  sourceExternalId: string;
  sourceUrl: string;
  canonicalName: string;
  candidateRoles: CandidateRole[];
  candidateData: Record<string, unknown>;
  candidateSha256: string;
  reviewStatus: CandidateReviewStatus;
  reviewNote: string | null;
  resolvedOrganizationUnitId: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  reviewedAt: string | null;
  reviewedByLabel: string | null;
  sourceDisplayName: string;
  licenseName: string | null;
  redistributionStatus: string;
  evidenceObservedAt: string;
  sourceEnabled: boolean;
  sourcePolicyReviewed: boolean;
  evidenceRightsStatus: string;
  publicationStatus: "not_published" | "published";
  publicationAction: "created" | "linked" | null;
  publishedOrganizationUnitId: string | null;
  publishedAt: string | null;
};

type CandidateReviewRow = {
  id: string;
  source_external_id: string;
  source_url: string;
  canonical_name: string;
  candidate_roles: CandidateRole[];
  candidate_data: Record<string, unknown>;
  candidate_sha256: string;
  review_status: CandidateReviewStatus;
  review_note: string | null;
  resolved_organization_unit_id: string | null;
  first_seen_at: Date;
  last_seen_at: Date;
  reviewed_at: Date | null;
  reviewed_by_label: string | null;
  source_display_name: string;
  license_name: string | null;
  redistribution_status: string;
  source_enabled: boolean;
  source_policy_reviewed_at: Date | null;
  evidence_rights_status: string;
  evidence_observed_at: Date;
  publication_status: "not_published" | "published";
  publication_action: "created" | "linked" | null;
  published_organization_unit_id: string | null;
  published_at: Date | null;
};

function normalizeCandidatePage(page = 1, pageSize = 20) {
  const safePage = Number.isSafeInteger(page) ? Math.min(10_000, Math.max(1, page)) : 1;
  const safePageSize = Number.isSafeInteger(pageSize) ? Math.min(50, Math.max(1, pageSize)) : 20;
  return { page: safePage, pageSize: safePageSize, offset: (safePage - 1) * safePageSize };
}

function mapCandidateReviewRow(row: CandidateReviewRow): ImportCandidateReviewItem {
  return {
    id: row.id,
    sourceExternalId: row.source_external_id,
    sourceUrl: row.source_url,
    canonicalName: row.canonical_name,
    candidateRoles: row.candidate_roles,
    candidateData: row.candidate_data,
    candidateSha256: row.candidate_sha256.trim(),
    reviewStatus: row.review_status,
    reviewNote: row.review_note,
    resolvedOrganizationUnitId: row.resolved_organization_unit_id,
    firstSeenAt: row.first_seen_at.toISOString(),
    lastSeenAt: row.last_seen_at.toISOString(),
    reviewedAt: row.reviewed_at?.toISOString() ?? null,
    reviewedByLabel: row.reviewed_by_label,
    sourceDisplayName: row.source_display_name,
    licenseName: row.license_name,
    redistributionStatus: row.redistribution_status,
    evidenceObservedAt: row.evidence_observed_at.toISOString(),
    sourceEnabled: row.source_enabled,
    sourcePolicyReviewed: row.source_policy_reviewed_at !== null,
    evidenceRightsStatus: row.evidence_rights_status,
    publicationStatus: row.publication_status,
    publicationAction: row.publication_action,
    publishedOrganizationUnitId: row.published_organization_unit_id,
    publishedAt: row.published_at?.toISOString() ?? null,
  };
}

export async function listImportCandidates(
  filters: ImportCandidateFilters = {},
  executor: CandidateQueryable = getDatabasePool(),
): Promise<{
  items: ImportCandidateReviewItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const status = filters.reviewStatus ?? "pending";
  if (!["pending", "approved", "rejected", "duplicate", "all"].includes(status)) {
    throw new Error("Unsupported candidate review status");
  }

  const pagination = normalizeCandidatePage(filters.page, filters.pageSize);
  const query = filters.query?.trim().slice(0, 100) || null;
  const whereSql = [
    "($1::text = 'all' OR candidate.review_status = $1)",
    "AND ($2::text IS NULL OR position(lower($2) in lower(candidate.canonical_name)) > 0",
    "  OR position(lower($2) in lower(candidate.source_external_id)) > 0)",
  ].join("\n");
  const values = [status, query];

  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.source_import_candidates candidate WHERE " + whereSql,
    values,
  );
  const result = await executor.query<CandidateReviewRow>(
    "SELECT candidate.id, candidate.source_external_id, candidate.source_url, candidate.canonical_name, " +
    "candidate.candidate_roles, candidate.candidate_data, candidate.candidate_sha256, " +
    "candidate.review_status, candidate.review_note, candidate.resolved_organization_unit_id, " +
    "candidate.first_seen_at, candidate.last_seen_at, candidate.reviewed_at, " +
    "candidate.publication_status, candidate.publication_action, candidate.published_organization_unit_id, candidate.published_at, " +
    "source.display_name AS source_display_name, source.license_name, source.redistribution_status, " +
    "source.enabled AS source_enabled, source.policy_reviewed_at AS source_policy_reviewed_at, " +
    "evidence.rights_status AS evidence_rights_status, evidence.observed_at AS evidence_observed_at " +
    "FROM gia.source_import_candidates candidate " +
    "JOIN gia.data_sources source ON source.id = candidate.source_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = candidate.evidence_record_id " +
    "WHERE " + whereSql +
    " ORDER BY CASE candidate.review_status WHEN 'pending' THEN 0 ELSE 1 END, " +
    "candidate.last_seen_at DESC, lower(candidate.canonical_name), candidate.id " +
    "LIMIT $3 OFFSET $4",
    [...values, pagination.pageSize, pagination.offset],
  );

  const total = Number(count.rows[0]?.total ?? 0);
  return {
    items: result.rows.map(mapCandidateReviewRow),
    total,
    page: pagination.page,
    pageSize: pagination.pageSize,
    totalPages: Math.ceil(total / pagination.pageSize),
  };
}

export async function reviewImportCandidate(
  candidateId: string,
  decision: {
    reviewStatus: CandidateReviewDecision;
    reviewerLabel: string;
    reviewNote?: string | null;
    resolvedOrganizationUnitId?: string | null;
  },
  executor: CandidateQueryable = getDatabasePool(),
): Promise<ImportCandidateReviewItem | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidateId)) {
    throw new Error("Candidate ID must be a UUID");
  }
  if (!["approved", "rejected", "duplicate"].includes(decision.reviewStatus)) {
    throw new Error("A review decision must be approved, rejected or duplicate");
  }

  const reviewerLabel = decision.reviewerLabel.trim();
  if (reviewerLabel.length < 1 || reviewerLabel.length > 120) {
    throw new Error("Reviewer identity must contain 1–120 characters");
  }
  const reviewNote = decision.reviewNote?.trim() || null;
  if (reviewNote && reviewNote.length > 1000) {
    throw new Error("Review notes must be 1,000 characters or fewer");
  }

  const resolvedId = decision.resolvedOrganizationUnitId?.trim() || null;
  if (
    resolvedId &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(resolvedId)
  ) {
    throw new Error("Resolved organization ID must be a UUID");
  }

  if (resolvedId) {
    const organization = await executor.query<{ id: string }>(
      "SELECT id FROM gia.organization_units WHERE id = $1::uuid LIMIT 1",
      [resolvedId],
    );
    if (!organization.rows[0]) {
      throw new Error("Resolved organization does not exist");
    }
  }

  const result = await executor.query<CandidateReviewRow>(
    "WITH updated AS (" +
    "UPDATE gia.source_import_candidates candidate SET " +
    "review_status = $2, review_note = $3, resolved_organization_unit_id = $4::uuid, " +
    "reviewed_by_label = $5, reviewed_at = now(), updated_at = now() " +
    "FROM gia.data_sources source, gia.evidence_records evidence " +
    "WHERE candidate.id = $1::uuid AND candidate.review_status = 'pending' " +
    "AND source.id = candidate.source_id AND evidence.id = candidate.evidence_record_id " +
    "RETURNING candidate.id, candidate.source_external_id, candidate.source_url, candidate.canonical_name, " +
    "candidate.candidate_roles, candidate.candidate_data, candidate.candidate_sha256, " +
    "candidate.review_status, candidate.review_note, candidate.resolved_organization_unit_id, " +
    "candidate.first_seen_at, candidate.last_seen_at, candidate.reviewed_at, candidate.reviewed_by_label, " +
    "candidate.publication_status, candidate.publication_action, candidate.published_organization_unit_id, candidate.published_at, " +
    "source.display_name AS source_display_name, source.license_name, source.redistribution_status, " +
    "source.enabled AS source_enabled, source.policy_reviewed_at AS source_policy_reviewed_at, " +
    "evidence.rights_status AS evidence_rights_status, evidence.observed_at AS evidence_observed_at" +
    "), audit AS (" +
    "INSERT INTO gia.source_import_candidate_review_events " +
    "(candidate_id, from_status, to_status, reviewer_label, review_note) " +
    "SELECT id, 'pending', review_status, reviewed_by_label, review_note FROM updated " +
    "RETURNING candidate_id" +
    ") SELECT * FROM updated",
    [candidateId, decision.reviewStatus, reviewNote, resolvedId, reviewerLabel],
  );
  return result.rows[0] ? mapCandidateReviewRow(result.rows[0]) : null;
}


export type CandidatePublicationAction = "created" | "linked";

export type CandidatePublicationResult = {
  candidateId: string;
  organizationUnitId: string;
  displayName: string;
  action: CandidatePublicationAction;
  publicationStatus: "published";
  publishedAt: string;
};

export class CandidatePublicationError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "CandidatePublicationError";
    this.code = code;
  }
}

type CandidatePublicationRow = {
  id: string;
  source_id: string;
  source_external_id: string;
  canonical_name: string;
  candidate_roles: CandidateRole[];
  review_status: CandidateReviewStatus;
  resolved_organization_unit_id: string | null;
  publication_status: "not_published" | "published";
  publication_action: CandidatePublicationAction | null;
  published_organization_unit_id: string | null;
  published_at: Date | null;
  evidence_record_id: string;
  source_enabled: boolean;
  source_redistribution_status: string;
  source_policy_reviewed_at: Date | null;
  evidence_rights_status: string;
};

function candidateOrganizationSlug(name: string, sourceExternalId: string): string {
  const readable = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
  return (readable || "organization") + "-" + sourceExternalId.toLowerCase();
}

/**
 * Publishes one previously approved candidate. Call inside an existing transaction.
 * Only the reviewed source label and source-backed roles are copied; unverified
 * country, inception, website and location claims are deliberately excluded.
 */
export async function publishApprovedImportCandidateOnClient(
  client: PoolClient,
  candidateId: string,
): Promise<CandidatePublicationResult> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidateId)) {
    throw new CandidatePublicationError("invalid_candidate_id", "Candidate ID must be a UUID");
  }

  const selected = await client.query<CandidatePublicationRow>(
    "SELECT candidate.id, candidate.source_id, candidate.source_external_id, candidate.canonical_name, " +
    "candidate.candidate_roles, candidate.review_status, candidate.resolved_organization_unit_id, " +
    "candidate.publication_status, candidate.publication_action, candidate.published_organization_unit_id, " +
    "candidate.published_at, candidate.evidence_record_id, source.enabled AS source_enabled, " +
    "source.redistribution_status AS source_redistribution_status, " +
    "source.policy_reviewed_at AS source_policy_reviewed_at, evidence.rights_status AS evidence_rights_status " +
    "FROM gia.source_import_candidates candidate " +
    "JOIN gia.data_sources source ON source.id = candidate.source_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = candidate.evidence_record_id " +
    "WHERE candidate.id = $1::uuid FOR UPDATE OF candidate, source, evidence",
    [candidateId],
  );
  const candidate = selected.rows[0];
  if (!candidate) {
    throw new CandidatePublicationError("candidate_not_found", "The source candidate does not exist.");
  }

  if (candidate.publication_status === "published") {
    return {
      candidateId: candidate.id,
      organizationUnitId: candidate.published_organization_unit_id!,
      displayName: candidate.canonical_name,
      action: candidate.publication_action!,
      publicationStatus: "published",
      publishedAt: candidate.published_at!.toISOString(),
    };
  }

  if (candidate.review_status !== "approved") {
    throw new CandidatePublicationError(
      "candidate_not_approved",
      "Only a human-approved candidate can be published.",
    );
  }
  if (
    !candidate.source_enabled ||
    candidate.source_redistribution_status !== "allowed" ||
    candidate.source_policy_reviewed_at === null ||
    candidate.evidence_rights_status !== "allowed"
  ) {
    throw new CandidatePublicationError(
      "source_policy_blocked",
      "The source and evidence must have a reviewed, enabled policy that allows redistribution.",
    );
  }

  let organizationUnitId: string;
  let action: CandidatePublicationAction;
  const existingIdentifier = await client.query<{ entity_kind: string; entity_id: string }>(
    "SELECT entity_kind, entity_id FROM gia.external_identifiers " +
    "WHERE namespace = 'wikidata' AND external_id = $1 FOR UPDATE",
    [candidate.source_external_id],
  );

  if (existingIdentifier.rows[0]) {
    const existing = existingIdentifier.rows[0];
    if (existing.entity_kind !== "organization_unit") {
      throw new CandidatePublicationError(
        "external_id_conflict",
        "This Wikidata identifier is already linked to a different entity type.",
      );
    }
    if (
      candidate.resolved_organization_unit_id &&
      candidate.resolved_organization_unit_id !== existing.entity_id
    ) {
      throw new CandidatePublicationError(
        "external_id_conflict",
        "This Wikidata identifier is already linked to another organization.",
      );
    }
    organizationUnitId = existing.entity_id;
    action = "linked";
  } else if (candidate.resolved_organization_unit_id) {
    const existingOrganization = await client.query<{ id: string }>(
      "SELECT id FROM gia.organization_units WHERE id = $1::uuid FOR UPDATE",
      [candidate.resolved_organization_unit_id],
    );
    if (!existingOrganization.rows[0]) {
      throw new CandidatePublicationError(
        "resolved_org_not_found",
        "The organization selected during review no longer exists.",
      );
    }
    organizationUnitId = existingOrganization.rows[0].id;
    action = "linked";
  } else {
    const slug = candidateOrganizationSlug(candidate.canonical_name, candidate.source_external_id);
    const created = await client.query<{ id: string }>(
      "INSERT INTO gia.organization_units (display_name, canonical_slug, unit_type, operating_status) " +
      "VALUES ($1, $2, 'other', 'unknown') " +
      "ON CONFLICT (canonical_slug) DO NOTHING RETURNING id",
      [candidate.canonical_name, slug],
    );
    if (!created.rows[0]) {
      throw new CandidatePublicationError(
        "slug_conflict",
        "An organization already uses the generated slug; link this candidate to the existing organization after review.",
      );
    }
    organizationUnitId = created.rows[0].id;
    action = "created";

    await client.query(
      "INSERT INTO gia.field_evidence " +
      "(entity_kind, entity_id, field_path, evidence_record_id, confidence, review_status, reviewed_at, review_note) " +
      "VALUES ('organization_unit', $1::uuid, 'display_name', $2::uuid, 1.0, 'approved', now(), $3)",
      [
        organizationUnitId,
        candidate.evidence_record_id,
        "Human-approved candidate label; Wikidata country, date, website and location claims were not promoted.",
      ],
    );
  }

  for (const role of [...new Set(candidate.candidate_roles)]) {
    await client.query(
      "INSERT INTO gia.organization_roles (organization_unit_id, role, is_primary) " +
      "VALUES ($1::uuid, $2, false) ON CONFLICT (organization_unit_id, role) DO NOTHING",
      [organizationUnitId, role],
    );
    await client.query(
      "INSERT INTO gia.field_evidence " +
      "(entity_kind, entity_id, field_path, evidence_record_id, confidence, review_status, reviewed_at, review_note) " +
      "SELECT 'organization_unit', $1::uuid, $2, $3::uuid, 1.0, 'approved', now(), $4 " +
      "WHERE NOT EXISTS (" +
      "SELECT 1 FROM gia.field_evidence WHERE entity_kind = 'organization_unit' " +
      "AND entity_id = $1::uuid AND field_path = $2 AND evidence_record_id = $3::uuid AND review_status = 'approved')",
      [
        organizationUnitId,
        "roles." + role,
        candidate.evidence_record_id,
        "Human-approved source class match; no unverified company attributes were inferred.",
      ],
    );
  }

  await client.query(
    "INSERT INTO gia.external_identifiers (entity_kind, entity_id, namespace, external_id, source_id) " +
    "VALUES ('organization_unit', $1::uuid, 'wikidata', $2, $3::uuid)",
    [organizationUnitId, candidate.source_external_id, candidate.source_id],
  );

  await client.query(
    "INSERT INTO gia.candidate_publication_events " +
    "(candidate_id, organization_unit_id, publication_action, evidence_record_id) " +
    "VALUES ($1::uuid, $2::uuid, $3, $4::uuid)",
    [candidate.id, organizationUnitId, action, candidate.evidence_record_id],
  );

  await client.query(
    "INSERT INTO gia.entity_change_events " +
    "(entity_kind, entity_id, change_kind, field_path, new_value, source_evidence_id, actor_kind) " +
    "VALUES ('organization_unit', $1::uuid, $2, $3, " +
    "jsonb_build_object('candidateId', $4::uuid, 'sourceExternalId', $5::text, 'action', $6::text), $7::uuid, 'human')",
    [
      organizationUnitId,
      action === "created" ? "created" : "relationship_added",
      action === "created" ? null : "external_identifiers.wikidata",
      candidate.id,
      candidate.source_external_id,
      action,
      candidate.evidence_record_id,
    ],
  );

  const published = await client.query<{ published_at: Date }>(
    "UPDATE gia.source_import_candidates SET publication_status = 'published', " +
    "publication_action = $2, published_organization_unit_id = $3::uuid, " +
    "published_at = now(), resolved_organization_unit_id = COALESCE(resolved_organization_unit_id, $3::uuid), " +
    "updated_at = now() WHERE id = $1::uuid RETURNING published_at",
    [candidate.id, action, organizationUnitId],
  );

  return {
    candidateId: candidate.id,
    organizationUnitId,
    displayName: candidate.canonical_name,
    action,
    publicationStatus: "published",
    publishedAt: published.rows[0].published_at.toISOString(),
  };
}

export async function publishApprovedImportCandidate(
  candidateId: string,
  pool: Pool = getDatabasePool(),
): Promise<CandidatePublicationResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await publishApprovedImportCandidateOnClient(client, candidateId);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
