import type { Pool, PoolClient } from "pg";
import { getDatabasePool } from "./index.ts";

export type ExternalCanonicalEntityKind = "game" | "organization_unit";
export type ExternalCanonicalDraftStatus = "pending_review" | "approved" | "rejected" | "published";
export type ExternalCanonicalDraftDecision = "approved" | "rejected";

export type ExternalCanonicalDraftInput = {
  candidateId: string;
  entityKind: ExternalCanonicalEntityKind;
  draftData: Record<string, unknown>;
  fieldEvidence: Record<string, string>;
  submittedByLabel: string;
};

type ExternalPublicationQueryable = Pick<Pool, "query">;
type ExternalPublicationExecutor = Pool | PoolClient;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EVIDENCE_KINDS = ["official_api", "official_page", "regulatory_filing", "manual_review"] as const;
const EVIDENCE_SOURCE_CATEGORIES = ["official_api", "official_website", "public_register", "manual"] as const;
const GAME_TYPES = ["video_game", "expansion", "dlc", "remake", "remaster", "demo", "other"] as const;
const GAME_STATUSES = ["rumoured", "announced", "in_development", "early_access", "released", "cancelled", "unknown"] as const;
const GAME_DATE_PRECISIONS = ["day", "month", "year", "approximate", "unknown"] as const;
const ORGANIZATION_TYPES = ["studio", "publisher_label", "division", "brand", "subsidiary", "team", "co_development_team", "other"] as const;
const ORGANIZATION_STATUSES = ["active", "inactive", "closed", "acquired", "merged", "unknown"] as const;
const ORGANIZATION_ROLES = ["developer", "publisher"] as const;

export class ExternalCanonicalPublicationError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ExternalCanonicalPublicationError";
    this.code = code;
  }
}

export type ExternalCanonicalCandidateItem = {
  id: string;
  entityKind: ExternalCanonicalEntityKind;
  sourceExternalId: string;
  sourceUrl: string;
  canonicalName: string;
  candidateData: Record<string, unknown>;
  candidateSha256: string;
  sourceName: string;
  sourceEnabled: boolean;
  sourceRedistributionStatus: string;
  sourcePolicyReviewed: boolean;
  evidenceRightsStatus: string;
  existingDraftStatus: "rejected" | null;
};

export type ExternalCanonicalDraftItem = {
  id: string;
  candidateId: string;
  entityKind: ExternalCanonicalEntityKind;
  canonicalName: string;
  sourceExternalId: string;
  sourceUrl: string;
  draftData: Record<string, unknown>;
  fieldEvidence: Array<{
    fieldPath: string;
    evidenceRecordId: string;
    evidenceUrl: string;
    evidenceKind: string;
    sourceName: string;
    factualNote: string | null;
  }>;
  status: ExternalCanonicalDraftStatus;
  submittedByLabel: string;
  submittedAt: string;
  reviewedByLabel: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  publishedByLabel: string | null;
  publishedEntityId: string | null;
  publishedAt: string | null;
};

type NormalizedDraft = {
  entityKind: ExternalCanonicalEntityKind;
  data: Record<string, unknown>;
  requiredEvidencePaths: string[];
  name: string;
};

function fail(code: string, message: string): never {
  throw new ExternalCanonicalPublicationError(code, message);
}

function normalizeLabel(value: string, field: string): string {
  const label = value.trim();
  if (!label || label.length > 120) fail("invalid_request", field + " must contain 1–120 characters.");
  return label;
}

function readString(
  input: Record<string, unknown>,
  key: string,
  maximum: number,
  required = false,
): string | undefined {
  const value = input[key];
  if (value === undefined || value === null || value === "") {
    if (required) fail("invalid_draft", key + " is required.");
    return undefined;
  }
  if (typeof value !== "string") fail("invalid_draft", key + " must be a string.");
  const normalized = value.trim();
  if (!normalized || normalized.length > maximum) {
    fail("invalid_draft", key + " must contain 1–" + maximum + " characters.");
  }
  return normalized;
}

function readEnum<T extends readonly string[]>(
  input: Record<string, unknown>,
  key: string,
  allowed: T,
): T[number] | undefined {
  const value = input[key];
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !allowed.includes(value)) {
    fail("invalid_draft", key + " contains an unsupported value.");
  }
  return value as T[number];
}

function readDate(input: Record<string, unknown>, key: string): string | undefined {
  const value = readString(input, key, 10);
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) fail("invalid_draft", key + " must use YYYY-MM-DD.");
  const date = new Date(value + "T00:00:00.000Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    fail("invalid_draft", key + " is not a valid calendar date.");
  }
  return value;
}

function readHttpsUrl(input: Record<string, unknown>, key: string): string | undefined {
  const value = readString(input, key, 2000);
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) fail("invalid_draft", key + " must be a public HTTPS URL.");
    return url.toString();
  } catch {
    fail("invalid_draft", key + " must be a valid public HTTPS URL.");
  }
}

function normalizeDraftData(
  entityKind: ExternalCanonicalEntityKind,
  input: Record<string, unknown>,
): NormalizedDraft {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    fail("invalid_draft", "Draft data must be a JSON object.");
  }

  if (entityKind === "game") {
    const allowedKeys = new Set([
      "canonicalTitle", "gameType", "developmentStatus", "firstAnnouncedOn",
      "announcementDatePrecision", "description", "officialWebsiteUrl",
    ]);
    for (const key of Object.keys(input)) if (!allowedKeys.has(key)) fail("invalid_draft", "Unsupported game field: " + key + ".");
    const title = readString(input, "canonicalTitle", 300, true)!;
    const data: Record<string, unknown> = { canonicalTitle: title };
    const requiredEvidencePaths = ["canonical_title"];

    const gameType = readEnum(input, "gameType", GAME_TYPES);
    if (gameType !== undefined) {
      data.gameType = gameType;
      requiredEvidencePaths.push("game_type");
    }
    const developmentStatus = readEnum(input, "developmentStatus", GAME_STATUSES);
    if (developmentStatus !== undefined) {
      data.developmentStatus = developmentStatus;
      requiredEvidencePaths.push("development_status");
    }
    const firstAnnouncedOn = readDate(input, "firstAnnouncedOn");
    const datePrecision = readEnum(input, "announcementDatePrecision", GAME_DATE_PRECISIONS);
    if (firstAnnouncedOn !== undefined && datePrecision === undefined) {
      fail("invalid_draft", "announcementDatePrecision is required when firstAnnouncedOn is provided.");
    }
    if (datePrecision !== undefined && firstAnnouncedOn === undefined) {
      fail("invalid_draft", "firstAnnouncedOn is required when announcementDatePrecision is provided.");
    }
    if (firstAnnouncedOn !== undefined && datePrecision !== undefined) {
      data.firstAnnouncedOn = firstAnnouncedOn;
      data.announcementDatePrecision = datePrecision;
      requiredEvidencePaths.push("first_announced_on", "announcement_date_precision");
    }
    const description = readString(input, "description", 6000);
    if (description !== undefined) {
      data.description = description;
      requiredEvidencePaths.push("description");
    }
    const website = readHttpsUrl(input, "officialWebsiteUrl");
    if (website !== undefined) {
      data.officialWebsiteUrl = website;
      requiredEvidencePaths.push("official_website_url");
    }
    return { entityKind, data, requiredEvidencePaths, name: title };
  }

  const allowedKeys = new Set([
    "displayName", "unitType", "operatingStatus", "foundedOn",
    "closedOn", "websiteUrl", "description", "roles",
  ]);
  for (const key of Object.keys(input)) if (!allowedKeys.has(key)) fail("invalid_draft", "Unsupported organization field: " + key + ".");
  const displayName = readString(input, "displayName", 300, true)!;
  const data: Record<string, unknown> = { displayName };
  const requiredEvidencePaths = ["display_name"];

  const unitType = readEnum(input, "unitType", ORGANIZATION_TYPES);
  if (unitType !== undefined) {
    data.unitType = unitType;
    requiredEvidencePaths.push("unit_type");
  }
  const operatingStatus = readEnum(input, "operatingStatus", ORGANIZATION_STATUSES);
  if (operatingStatus !== undefined) {
    data.operatingStatus = operatingStatus;
    requiredEvidencePaths.push("operating_status");
  }
  const foundedOn = readDate(input, "foundedOn");
  const closedOn = readDate(input, "closedOn");
  if (foundedOn && closedOn && closedOn < foundedOn) {
    fail("invalid_draft", "closedOn cannot be earlier than foundedOn.");
  }
  if (foundedOn) {
    data.foundedOn = foundedOn;
    requiredEvidencePaths.push("founded_on");
  }
  if (closedOn) {
    data.closedOn = closedOn;
    requiredEvidencePaths.push("closed_on");
  }
  const website = readHttpsUrl(input, "websiteUrl");
  if (website !== undefined) {
    data.websiteUrl = website;
    requiredEvidencePaths.push("website_url");
  }
  const description = readString(input, "description", 4000);
  if (description !== undefined) {
    data.description = description;
    requiredEvidencePaths.push("description");
  }
  const rolesInput = input.roles;
  if (!Array.isArray(rolesInput) || rolesInput.length < 1 || rolesInput.length > 2 ||
      rolesInput.some((role) => typeof role !== "string" || !ORGANIZATION_ROLES.includes(role as typeof ORGANIZATION_ROLES[number]))) {
    fail("invalid_draft", "Select at least one supported organization role: developer or publisher.");
  }
  const roles = [...new Set(rolesInput as Array<typeof ORGANIZATION_ROLES[number]>)];
  if (roles.length !== rolesInput.length) fail("invalid_draft", "Organization roles must not contain duplicates.");
  data.roles = roles;
  for (const role of roles) requiredEvidencePaths.push("roles." + role);

  return { entityKind, data, requiredEvidencePaths, name: displayName };
}

function normalizeFieldEvidence(
  input: Record<string, string>,
  requiredPaths: string[],
): Record<string, string> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    fail("invalid_field_evidence", "Each populated field requires a separately selected evidence record.");
  }
  const keys = Object.keys(input);
  const expected = new Set(requiredPaths);
  for (const key of keys) if (!expected.has(key)) fail("invalid_field_evidence", "Unexpected evidence mapping: " + key + ".");
  for (const path of requiredPaths) {
    const id = input[path];
    if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
      fail("missing_field_evidence", "Select eligible evidence for: " + path + ".");
    }
  }
  return Object.fromEntries(requiredPaths.map((path) => [path, input[path]]));
}

async function assertCandidateAndSourceOnClient(
  client: PoolClient,
  candidateId: string,
  expectedKind?: ExternalCanonicalEntityKind,
) {
  if (!UUID_PATTERN.test(candidateId)) fail("invalid_request", "candidateId must be a UUID.");
  const result = await client.query<{
    id: string;
    entity_kind: ExternalCanonicalEntityKind;
    review_status: string;
    source_external_id: string;
    source_url: string;
    canonical_name: string;
    candidate_data: Record<string, unknown>;
    source_id: string;
    source_key: string;
    source_category: string;
    source_enabled: boolean;
    source_redistribution_status: string;
    source_policy_reviewed_at: Date | null;
    source_attribution_required: boolean;
    source_attribution_text: string | null;
    evidence_record_id: string;
    candidate_evidence_rights_status: string;
    resolved_game_id: string | null;
    resolved_organization_unit_id: string | null;
    canonical_linked_at: Date | null;
  }>(
    "SELECT candidate.id::text, candidate.entity_kind, candidate.review_status, candidate.source_external_id, " +
    "candidate.source_url, candidate.canonical_name, candidate.candidate_data, candidate.source_id::text, " +
    "source.source_key, source.source_category, source.enabled AS source_enabled, " +
    "source.redistribution_status AS source_redistribution_status, source.policy_reviewed_at AS source_policy_reviewed_at, " +
    "source.attribution_required AS source_attribution_required, source.attribution_text AS source_attribution_text, " +
    "candidate.evidence_record_id::text, evidence.rights_status AS candidate_evidence_rights_status, " +
    "candidate.resolved_game_id::text, candidate.resolved_organization_unit_id::text, candidate.canonical_linked_at " +
    "FROM gia.external_entity_candidates candidate " +
    "JOIN gia.data_sources source ON source.id = candidate.source_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = candidate.evidence_record_id " +
    "WHERE candidate.id = $1::uuid FOR UPDATE OF candidate, source, evidence",
    [candidateId],
  );
  const candidate = result.rows[0];
  if (!candidate) fail("candidate_not_found", "The external entity candidate does not exist.");
  if (expectedKind && candidate.entity_kind !== expectedKind) {
    fail("entity_kind_mismatch", "The draft entity kind does not match the selected candidate.");
  }
  if (candidate.review_status !== "approved") {
    fail("candidate_not_approved", "Only approved external research candidates can be submitted for canonical creation.");
  }
  if (candidate.resolved_game_id || candidate.resolved_organization_unit_id || candidate.canonical_linked_at) {
    fail("candidate_already_resolved", "This candidate is already linked to a canonical entity.");
  }
  if (
    candidate.source_category !== "community" ||
    !candidate.source_enabled ||
    candidate.source_redistribution_status !== "allowed" ||
    candidate.source_policy_reviewed_at === null ||
    (candidate.source_attribution_required && !candidate.source_attribution_text?.trim()) ||
    candidate.candidate_evidence_rights_status !== "allowed"
  ) {
    fail("candidate_source_blocked", "The IGDB source and candidate evidence must be enabled, reviewed and explicitly allowed before canonical creation.");
  }
  return candidate;
}

async function assertFieldEvidenceOnClient(
  client: PoolClient,
  mapping: Record<string, string>,
) {
  const ids = [...new Set(Object.values(mapping))];
  const result = await client.query<{
    id: string;
    evidence_kind: string;
    rights_status: string;
    source_category: string;
    source_enabled: boolean;
    source_redistribution_status: string;
    source_policy_reviewed_at: Date | null;
    attribution_required: boolean;
    attribution_text: string | null;
  }>(
    "SELECT evidence.id::text, evidence.evidence_kind, evidence.rights_status, source.source_category, " +
    "source.enabled AS source_enabled, source.redistribution_status AS source_redistribution_status, " +
    "source.policy_reviewed_at AS source_policy_reviewed_at, source.attribution_required, source.attribution_text " +
    "FROM gia.evidence_records evidence JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE evidence.id = ANY($1::uuid[]) FOR KEY SHARE OF evidence, source",
    [ids],
  );
  const found = new Map(result.rows.map((row) => [row.id, row]));
  if (found.size !== ids.length) fail("evidence_not_found", "One or more selected field-evidence records no longer exist.");
  for (const id of ids) {
    const evidence = found.get(id)!;
    if (
      !EVIDENCE_KINDS.includes(evidence.evidence_kind as typeof EVIDENCE_KINDS[number]) ||
      !EVIDENCE_SOURCE_CATEGORIES.includes(evidence.source_category as typeof EVIDENCE_SOURCE_CATEGORIES[number]) ||
      evidence.rights_status !== "allowed" ||
      !evidence.source_enabled ||
      evidence.source_redistribution_status !== "allowed" ||
      evidence.source_policy_reviewed_at === null ||
      (evidence.attribution_required && !evidence.attribution_text?.trim())
    ) {
      fail("field_evidence_blocked", "Every populated draft field needs allowed evidence from an enabled, reviewed official/manual source.");
    }
  }
}

async function loadDraftEvidenceOnClient(client: PoolClient, draftId: string) {
  const result = await client.query<{ field_path: string; evidence_record_id: string }>(
    "SELECT field_path, evidence_record_id::text FROM gia.external_entity_candidate_draft_field_evidence " +
    "WHERE draft_id = $1::uuid ORDER BY field_path, evidence_record_id",
    [draftId],
  );
  const mapping: Record<string, string> = {};
  for (const row of result.rows) {
    if (mapping[row.field_path]) fail("invalid_field_evidence", "Multiple records are not supported for one field in this publication version.");
    mapping[row.field_path] = row.evidence_record_id;
  }
  return mapping;
}

function slugify(name: string, externalId: string) {
  const base = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return (base || "entity") + "-" + externalId;
}

export async function listExternalPublicationCandidates(
  filters: { entityKind?: ExternalCanonicalEntityKind | "all"; query?: string; page?: number; pageSize?: number } = {},
  executor: ExternalPublicationQueryable = getDatabasePool(),
) {
  const kind = filters.entityKind ?? "all";
  if (!["game", "organization_unit", "all"].includes(kind)) fail("invalid_entity_kind", "Unsupported entity kind.");
  const query = filters.query?.trim().slice(0, 100) || null;
  const page = Number.isSafeInteger(filters.page) ? Math.min(10_000, Math.max(1, filters.page!)) : 1;
  const pageSize = Number.isSafeInteger(filters.pageSize) ? Math.min(50, Math.max(1, filters.pageSize!)) : 20;
  const offset = (page - 1) * pageSize;
  const whereSql =
    "candidate.review_status = 'approved' " +
    "AND candidate.resolved_game_id IS NULL AND candidate.resolved_organization_unit_id IS NULL " +
    "AND candidate.canonical_linked_at IS NULL " +
    "AND ($1::text = 'all' OR candidate.entity_kind = $1) " +
    "AND ($2::text IS NULL OR position(lower($2) in lower(candidate.canonical_name)) > 0 " +
    "OR position(lower($2) in lower(candidate.source_external_id)) > 0) " +
    "AND (draft.id IS NULL OR draft.status = 'rejected')";
  const values = [kind, query];
  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.external_entity_candidates candidate " +
    "LEFT JOIN gia.external_entity_candidate_drafts draft ON draft.candidate_id = candidate.id WHERE " + whereSql,
    values,
  );
  const result = await executor.query<{
    id: string;
    entity_kind: ExternalCanonicalEntityKind;
    source_external_id: string;
    source_url: string;
    canonical_name: string;
    candidate_data: Record<string, unknown>;
    candidate_sha256: string;
    source_display_name: string;
    source_enabled: boolean;
    source_redistribution_status: string;
    source_policy_reviewed_at: Date | null;
    evidence_rights_status: string;
    existing_draft_status: "rejected" | null;
  }>(
    "SELECT candidate.id::text, candidate.entity_kind, candidate.source_external_id, candidate.source_url, " +
    "candidate.canonical_name, candidate.candidate_data, candidate.candidate_sha256, source.display_name AS source_display_name, " +
    "source.enabled AS source_enabled, source.redistribution_status AS source_redistribution_status, " +
    "source.policy_reviewed_at AS source_policy_reviewed_at, evidence.rights_status AS evidence_rights_status, " +
    "draft.status AS existing_draft_status " +
    "FROM gia.external_entity_candidates candidate " +
    "JOIN gia.data_sources source ON source.id = candidate.source_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = candidate.evidence_record_id " +
    "LEFT JOIN gia.external_entity_candidate_drafts draft ON draft.candidate_id = candidate.id " +
    "WHERE " + whereSql +
    " ORDER BY candidate.last_seen_at DESC, lower(candidate.canonical_name), candidate.id LIMIT $3 OFFSET $4",
    [...values, pageSize, offset],
  );
  const total = Number(count.rows[0]?.total ?? 0);
  return {
    items: result.rows.map((row) => ({
      id: row.id,
      entityKind: row.entity_kind,
      sourceExternalId: row.source_external_id,
      sourceUrl: row.source_url,
      canonicalName: row.canonical_name,
      candidateData: row.candidate_data,
      candidateSha256: row.candidate_sha256.trim(),
      sourceName: row.source_display_name,
      sourceEnabled: row.source_enabled,
      sourceRedistributionStatus: row.source_redistribution_status,
      sourcePolicyReviewed: row.source_policy_reviewed_at !== null,
      evidenceRightsStatus: row.evidence_rights_status,
      existingDraftStatus: row.existing_draft_status,
    })),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function searchExternalPublicationEvidence(
  query: string,
  executor: ExternalPublicationQueryable = getDatabasePool(),
) {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 200) fail("invalid_request", "Evidence search requires 2–200 characters.");
  const result = await executor.query<{
    id: string;
    evidence_url: string;
    evidence_kind: string;
    factual_note: string | null;
    source_name: string;
    source_category: string;
    source_license: string | null;
  }>(
    "SELECT evidence.id::text, evidence.evidence_url, evidence.evidence_kind, evidence.factual_note, " +
    "source.display_name AS source_name, source.source_category, source.license_name AS source_license " +
    "FROM gia.evidence_records evidence JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE evidence.rights_status = 'allowed' " +
    "AND evidence.evidence_kind = ANY($2::text[]) " +
    "AND source.source_category = ANY($3::text[]) " +
    "AND source.enabled = true AND source.redistribution_status = 'allowed' " +
    "AND source.policy_reviewed_at IS NOT NULL " +
    "AND (source.attribution_required = false OR NULLIF(trim(source.attribution_text), '') IS NOT NULL) " +
    "AND (position(lower($1) in lower(evidence.evidence_url)) > 0 " +
    "OR position(lower($1) in lower(COALESCE(evidence.factual_note, ''))) > 0) " +
    "ORDER BY evidence.observed_at DESC, evidence.id LIMIT 15",
    [normalized, [...EVIDENCE_KINDS], [...EVIDENCE_SOURCE_CATEGORIES]],
  );
  return result.rows.map((row) => ({
    id: row.id,
    evidenceUrl: row.evidence_url,
    evidenceKind: row.evidence_kind,
    factualNote: row.factual_note,
    sourceName: row.source_name,
    sourceCategory: row.source_category,
    sourceLicense: row.source_license,
  }));
}

export async function createExternalCanonicalDraftOnClient(
  client: PoolClient,
  input: ExternalCanonicalDraftInput,
) {
  const submittedByLabel = normalizeLabel(input.submittedByLabel, "submittedByLabel");
  const normalized = normalizeDraftData(input.entityKind, input.draftData);
  const fieldEvidence = normalizeFieldEvidence(input.fieldEvidence, normalized.requiredEvidencePaths);
  const candidate = await assertCandidateAndSourceOnClient(client, input.candidateId, input.entityKind);
  await assertFieldEvidenceOnClient(client, fieldEvidence);

  const existing = await client.query<{ id: string; status: ExternalCanonicalDraftStatus }>(
    "SELECT id::text, status FROM gia.external_entity_candidate_drafts WHERE candidate_id = $1::uuid FOR UPDATE",
    [input.candidateId],
  );
  let draftId: string;
  let fromStatus: string | null = null;
  let eventKind: "submitted" | "resubmitted" = "submitted";
  if (existing.rows[0]) {
    if (existing.rows[0].status !== "rejected") {
      fail("draft_already_exists", "This candidate already has an active or published canonical-creation submission.");
    }
    draftId = existing.rows[0].id;
    fromStatus = "rejected";
    eventKind = "resubmitted";
    await client.query(
      "UPDATE gia.external_entity_candidate_drafts SET entity_kind = $2, draft_data = $3::jsonb, status = 'pending_review', " +
      "submitted_by_label = $4, submitted_at = now(), reviewed_by_label = NULL, review_note = NULL, reviewed_at = NULL, " +
      "published_by_label = NULL, published_entity_id = NULL, published_at = NULL, updated_at = now() WHERE id = $1::uuid",
      [draftId, input.entityKind, JSON.stringify(normalized.data), submittedByLabel],
    );
    await client.query(
      "DELETE FROM gia.external_entity_candidate_draft_field_evidence WHERE draft_id = $1::uuid",
      [draftId],
    );
  } else {
    const inserted = await client.query<{ id: string }>(
      "INSERT INTO gia.external_entity_candidate_drafts (candidate_id, entity_kind, draft_data, status, submitted_by_label) " +
      "VALUES ($1::uuid, $2, $3::jsonb, 'pending_review', $4) RETURNING id::text",
      [input.candidateId, input.entityKind, JSON.stringify(normalized.data), submittedByLabel],
    );
    draftId = inserted.rows[0].id;
  }

  for (const [fieldPath, evidenceRecordId] of Object.entries(fieldEvidence)) {
    await client.query(
      "INSERT INTO gia.external_entity_candidate_draft_field_evidence (draft_id, field_path, evidence_record_id) " +
      "VALUES ($1::uuid, $2, $3::uuid)",
      [draftId, fieldPath, evidenceRecordId],
    );
  }
  await client.query(
    "INSERT INTO gia.external_entity_candidate_draft_events (draft_id, event_kind, actor_label, from_status, to_status) " +
    "VALUES ($1::uuid, $2, $3, $4, 'pending_review')",
    [draftId, eventKind, submittedByLabel, fromStatus],
  );
  return {
    id: draftId,
    candidateId: input.candidateId,
    entityKind: input.entityKind,
    canonicalName: normalized.name,
    status: "pending_review" as const,
    submittedByLabel,
    sourceName: candidate.source_key,
  };
}

export async function createExternalCanonicalDraft(
  input: ExternalCanonicalDraftInput,
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await createExternalCanonicalDraftOnClient(client, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function listExternalCanonicalDrafts(
  filters: { status?: ExternalCanonicalDraftStatus | "all"; entityKind?: ExternalCanonicalEntityKind | "all"; query?: string } = {},
  executor: ExternalPublicationQueryable = getDatabasePool(),
): Promise<ExternalCanonicalDraftItem[]> {
  const status = filters.status ?? "pending_review";
  const kind = filters.entityKind ?? "all";
  if (!["pending_review", "approved", "rejected", "published", "all"].includes(status)) fail("invalid_status", "Unsupported canonical publication status.");
  if (!["game", "organization_unit", "all"].includes(kind)) fail("invalid_entity_kind", "Unsupported entity kind.");
  const query = filters.query?.trim().slice(0, 100) || null;

  const drafts = await executor.query<{
    id: string;
    candidate_id: string;
    entity_kind: ExternalCanonicalEntityKind;
    draft_data: Record<string, unknown>;
    status: ExternalCanonicalDraftStatus;
    submitted_by_label: string;
    submitted_at: Date;
    reviewed_by_label: string | null;
    review_note: string | null;
    reviewed_at: Date | null;
    published_by_label: string | null;
    published_entity_id: string | null;
    published_at: Date | null;
    canonical_name: string;
    source_external_id: string;
    source_url: string;
  }>(
    "SELECT draft.id::text, draft.candidate_id::text, draft.entity_kind, draft.draft_data, draft.status, " +
    "draft.submitted_by_label, draft.submitted_at, draft.reviewed_by_label, draft.review_note, draft.reviewed_at, " +
    "draft.published_by_label, draft.published_entity_id::text, draft.published_at, " +
    "candidate.canonical_name, candidate.source_external_id, candidate.source_url " +
    "FROM gia.external_entity_candidate_drafts draft " +
    "JOIN gia.external_entity_candidates candidate ON candidate.id = draft.candidate_id " +
    "WHERE ($1::text = 'all' OR draft.status = $1) AND ($2::text = 'all' OR draft.entity_kind = $2) " +
    "AND ($3::text IS NULL OR position(lower($3) in lower(candidate.canonical_name)) > 0 " +
    "OR position(lower($3) in lower(COALESCE(draft.draft_data->>'canonicalTitle', draft.draft_data->>'displayName', ''))) > 0) " +
    "ORDER BY CASE draft.status WHEN 'pending_review' THEN 0 WHEN 'approved' THEN 1 WHEN 'rejected' THEN 2 ELSE 3 END, " +
    "draft.submitted_at DESC, draft.id LIMIT 100",
    [status, kind, query],
  );
  if (!drafts.rows.length) return [];

  const evidence = await executor.query<{
    draft_id: string;
    field_path: string;
    evidence_record_id: string;
    evidence_url: string;
    evidence_kind: string;
    source_name: string;
    factual_note: string | null;
  }>(
    "SELECT mapping.draft_id::text, mapping.field_path, mapping.evidence_record_id::text, evidence.evidence_url, " +
    "evidence.evidence_kind, source.display_name AS source_name, evidence.factual_note " +
    "FROM gia.external_entity_candidate_draft_field_evidence mapping " +
    "JOIN gia.evidence_records evidence ON evidence.id = mapping.evidence_record_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE mapping.draft_id = ANY($1::uuid[]) ORDER BY mapping.draft_id, mapping.field_path",
    [drafts.rows.map((row) => row.id)],
  );
  const grouped = new Map<string, ExternalCanonicalDraftItem["fieldEvidence"]>();
  for (const row of evidence.rows) {
    const list = grouped.get(row.draft_id) ?? [];
    list.push({
      fieldPath: row.field_path,
      evidenceRecordId: row.evidence_record_id,
      evidenceUrl: row.evidence_url,
      evidenceKind: row.evidence_kind,
      sourceName: row.source_name,
      factualNote: row.factual_note,
    });
    grouped.set(row.draft_id, list);
  }
  return drafts.rows.map((row) => ({
    id: row.id,
    candidateId: row.candidate_id,
    entityKind: row.entity_kind,
    canonicalName: row.canonical_name,
    sourceExternalId: row.source_external_id,
    sourceUrl: row.source_url,
    draftData: row.draft_data,
    fieldEvidence: grouped.get(row.id) ?? [],
    status: row.status,
    submittedByLabel: row.submitted_by_label,
    submittedAt: row.submitted_at.toISOString(),
    reviewedByLabel: row.reviewed_by_label,
    reviewNote: row.review_note,
    reviewedAt: row.reviewed_at?.toISOString() ?? null,
    publishedByLabel: row.published_by_label,
    publishedEntityId: row.published_entity_id,
    publishedAt: row.published_at?.toISOString() ?? null,
  }));
}

export async function reviewExternalCanonicalDraftOnClient(
  client: PoolClient,
  input: { draftId: string; decision: ExternalCanonicalDraftDecision; reviewerLabel: string; reviewNote?: string | null },
) {
  if (!UUID_PATTERN.test(input.draftId)) fail("invalid_request", "draftId must be a UUID.");
  if (!["approved", "rejected"].includes(input.decision)) fail("invalid_request", "A draft decision must be approved or rejected.");
  const reviewerLabel = normalizeLabel(input.reviewerLabel, "reviewerLabel");
  const reviewNote = input.reviewNote?.trim() || null;
  if (reviewNote && reviewNote.length > 1000) fail("invalid_request", "Review note must not exceed 1,000 characters.");

  const selected = await client.query<{
    id: string;
    candidate_id: string;
    entity_kind: ExternalCanonicalEntityKind;
    draft_data: Record<string, unknown>;
    status: ExternalCanonicalDraftStatus;
    submitted_by_label: string;
  }>(
    "SELECT draft.id::text, draft.candidate_id::text, draft.entity_kind, draft.draft_data, draft.status, draft.submitted_by_label " +
    "FROM gia.external_entity_candidate_drafts draft WHERE draft.id = $1::uuid FOR UPDATE",
    [input.draftId],
  );
  const draft = selected.rows[0];
  if (!draft) fail("draft_not_found", "The canonical-creation draft does not exist.");
  if (draft.status !== "pending_review") fail("draft_already_reviewed", "Only pending canonical-creation drafts can be reviewed.");
  if (reviewerLabel.toLowerCase() === draft.submitted_by_label.trim().toLowerCase()) {
    fail("independent_review_required", "A different reviewer label is required for the publication decision. Labels remain self-declared, not authenticated identities.");
  }

  if (input.decision === "approved") {
    const candidate = await assertCandidateAndSourceOnClient(client, draft.candidate_id, draft.entity_kind);
    const normalized = normalizeDraftData(draft.entity_kind, draft.draft_data);
    const mapping = await loadDraftEvidenceOnClient(client, input.draftId);
    const normalizedMapping = normalizeFieldEvidence(mapping, normalized.requiredEvidencePaths);
    await assertFieldEvidenceOnClient(client, normalizedMapping);
    const externalIdentifier = await client.query<{ id: string }>(
      "SELECT id::text FROM gia.external_identifiers WHERE namespace = $1 AND external_id = $2 FOR UPDATE",
      [draft.entity_kind === "game" ? "igdb.game" : "igdb.company", candidate.source_external_id],
    );
    if (externalIdentifier.rows[0]) fail("identifier_already_linked", "The IGDB identifier is already linked to a canonical entity.");
    const duplicate = await client.query<{ id: string }>(
      draft.entity_kind === "game"
        ? "SELECT id::text FROM gia.games WHERE lower(canonical_title) = lower($1) LIMIT 1"
        : "SELECT id::text FROM gia.organization_units WHERE lower(display_name) = lower($1) LIMIT 1",
      [normalized.name],
    );
    if (duplicate.rows[0]) fail("canonical_entity_exists", "A canonical entity with this exact name already exists. Link the candidate to it instead of creating a duplicate.");
  }

  const updated = await client.query<{ reviewed_at: Date }>(
    "UPDATE gia.external_entity_candidate_drafts SET status = $2, reviewed_by_label = $3, " +
    "review_note = $4, reviewed_at = now(), updated_at = now() " +
    "WHERE id = $1::uuid AND status = 'pending_review' RETURNING reviewed_at",
    [input.draftId, input.decision, reviewerLabel, reviewNote],
  );
  if (!updated.rows[0]) fail("draft_already_reviewed", "The draft was reviewed by another request.");
  await client.query(
    "INSERT INTO gia.external_entity_candidate_draft_events (draft_id, event_kind, actor_label, from_status, to_status, event_note) " +
    "VALUES ($1::uuid, $2, $3, 'pending_review', $4, $5)",
    [input.draftId, input.decision, reviewerLabel, input.decision, reviewNote],
  );
  return {
    draftId: input.draftId,
    decision: input.decision,
    reviewerLabel,
    reviewedAt: updated.rows[0].reviewed_at.toISOString(),
  };
}

export async function reviewExternalCanonicalDraft(
  input: { draftId: string; decision: ExternalCanonicalDraftDecision; reviewerLabel: string; reviewNote?: string | null },
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await reviewExternalCanonicalDraftOnClient(client, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function publishExternalCanonicalDraftOnClient(
  client: PoolClient,
  input: { draftId: string; publisherLabel: string },
) {
  if (!UUID_PATTERN.test(input.draftId)) fail("invalid_request", "draftId must be a UUID.");
  const publisherLabel = normalizeLabel(input.publisherLabel, "publisherLabel");
  const selected = await client.query<{
    id: string;
    candidate_id: string;
    entity_kind: ExternalCanonicalEntityKind;
    draft_data: Record<string, unknown>;
    status: ExternalCanonicalDraftStatus;
    reviewed_by_label: string | null;
    submitted_by_label: string;
  }>(
    "SELECT id::text, candidate_id::text, entity_kind, draft_data, status, reviewed_by_label, submitted_by_label " +
    "FROM gia.external_entity_candidate_drafts WHERE id = $1::uuid FOR UPDATE",
    [input.draftId],
  );
  const draft = selected.rows[0];
  if (!draft) fail("draft_not_found", "The canonical-creation draft does not exist.");
  if (draft.status === "published") {
    const existing = await client.query<{ canonical_entity_id: string; entity_kind: ExternalCanonicalEntityKind }>(
      "SELECT canonical_entity_id::text, entity_kind FROM gia.external_entity_candidate_publications WHERE draft_id = $1::uuid",
      [input.draftId],
    );
    if (!existing.rows[0]) fail("publication_audit_missing", "The publication audit record is missing.");
    return { draftId: input.draftId, entityKind: existing.rows[0].entity_kind, canonicalEntityId: existing.rows[0].canonical_entity_id, publicationStatus: "published" as const };
  }
  if (draft.status !== "approved") fail("draft_not_approved", "Only an independently approved draft can be published.");
  if (
    publisherLabel.toLowerCase() === draft.reviewed_by_label?.trim().toLowerCase() ||
    publisherLabel.toLowerCase() === draft.submitted_by_label.trim().toLowerCase()
  ) {
    fail("independent_publication_required", "The publisher label must be different from the submitter and reviewer labels. Labels remain self-declared, not authenticated identities.");
  }

  const candidate = await assertCandidateAndSourceOnClient(client, draft.candidate_id, draft.entity_kind);
  const normalized = normalizeDraftData(draft.entity_kind, draft.draft_data);
  const mapping = await loadDraftEvidenceOnClient(client, input.draftId);
  const fieldEvidence = normalizeFieldEvidence(mapping, normalized.requiredEvidencePaths);
  await assertFieldEvidenceOnClient(client, fieldEvidence);

  const namespace = draft.entity_kind === "game" ? "igdb.game" : "igdb.company";
  const identifier = await client.query<{ id: string; entity_kind: string; entity_id: string }>(
    "SELECT id::text, entity_kind, entity_id::text FROM gia.external_identifiers WHERE namespace = $1 AND external_id = $2 FOR UPDATE",
    [namespace, candidate.source_external_id],
  );
  if (identifier.rows[0]) fail("identifier_already_linked", "This IGDB identifier is already linked to a canonical entity.");

  const duplicate = await client.query<{ id: string }>(
    draft.entity_kind === "game"
      ? "SELECT id::text FROM gia.games WHERE lower(canonical_title) = lower($1) LIMIT 1"
      : "SELECT id::text FROM gia.organization_units WHERE lower(display_name) = lower($1) LIMIT 1",
    [normalized.name],
  );
  if (duplicate.rows[0]) fail("canonical_entity_exists", "A canonical entity with this exact name already exists. Link the candidate instead of publishing a duplicate.");

  const slug = slugify(normalized.name, candidate.source_external_id);
  const nameEvidenceId = fieldEvidence["canonical_title"] ?? fieldEvidence["display_name"];
  if (!nameEvidenceId) fail("missing_field_evidence", "The canonical name field has no verification evidence.");

  let canonicalEntityId: string;
  if (draft.entity_kind === "game") {
    const data = normalized.data;
    const created = await client.query<{ id: string }>(
      "INSERT INTO gia.games (canonical_title, canonical_slug, game_type, development_status, first_announced_on, " +
      "announcement_date_precision, description, official_website_url) " +
      "VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8) RETURNING id::text",
      [
        data.canonicalTitle,
        slug,
        data.gameType ?? "other",
        data.developmentStatus ?? "unknown",
        data.firstAnnouncedOn ?? null,
        data.announcementDatePrecision ?? "unknown",
        data.description ?? null,
        data.officialWebsiteUrl ?? null,
      ],
    );
    canonicalEntityId = created.rows[0].id;
  } else {
    const data = normalized.data;
    const created = await client.query<{ id: string }>(
      "INSERT INTO gia.organization_units (display_name, canonical_slug, unit_type, operating_status, founded_on, closed_on, website_url, description) " +
      "VALUES ($1, $2, $3, $4, $5::date, $6::date, $7, $8) RETURNING id::text",
      [
        data.displayName,
        slug,
        data.unitType ?? "other",
        data.operatingStatus ?? "unknown",
        data.foundedOn ?? null,
        data.closedOn ?? null,
        data.websiteUrl ?? null,
        data.description ?? null,
      ],
    );
    canonicalEntityId = created.rows[0].id;
  }

  let nameFieldEvidenceId: string | null = null;
  for (const [fieldPath, evidenceRecordId] of Object.entries(fieldEvidence)) {
    const entityFieldPath = fieldPath.startsWith("roles.") ? fieldPath : fieldPath;
    const inserted = await client.query<{ id: string }>(
      "INSERT INTO gia.field_evidence (entity_kind, entity_id, field_path, evidence_record_id, confidence, review_status, reviewed_at, review_note) " +
      "VALUES ($1, $2::uuid, $3, $4::uuid, 1.000, 'approved', now(), $5) RETURNING id::text",
      [
        draft.entity_kind,
        canonicalEntityId,
        entityFieldPath,
        evidenceRecordId,
        "Independent human review before canonical publication; field value was not copied from IGDB candidate data.",
      ],
    );
    if (fieldPath === "canonical_title" || fieldPath === "display_name") nameFieldEvidenceId = inserted.rows[0].id;
    if (fieldPath.startsWith("roles.")) {
      const role = fieldPath.slice("roles.".length);
      await client.query(
        "INSERT INTO gia.organization_roles (organization_unit_id, role, is_primary) VALUES ($1::uuid, $2, $3)",
        [canonicalEntityId, role, role === (normalized.data.roles as string[])[0]],
      );
    }
    const newValue =
      fieldPath === "roles.developer" ? true :
      fieldPath === "roles.publisher" ? true :
      (() => {
        switch (fieldPath) {
          case "canonical_title": return normalized.data.canonicalTitle;
          case "display_name": return normalized.data.displayName;
          case "game_type": return normalized.data.gameType;
          case "development_status": return normalized.data.developmentStatus;
          case "first_announced_on": return normalized.data.firstAnnouncedOn;
          case "announcement_date_precision": return normalized.data.announcementDatePrecision;
          case "official_website_url": return normalized.data.officialWebsiteUrl;
          case "website_url": return normalized.data.websiteUrl;
          case "description": return normalized.data.description;
          case "unit_type": return normalized.data.unitType;
          case "operating_status": return normalized.data.operatingStatus;
          case "founded_on": return normalized.data.foundedOn;
          case "closed_on": return normalized.data.closedOn;
          default: return null;
        }
      })();
    await client.query(
      "INSERT INTO gia.entity_change_events (entity_kind, entity_id, change_kind, field_path, new_value, source_evidence_id, actor_kind, actor_reference) " +
      "VALUES ($1, $2::uuid, 'field_updated', $3, $4::jsonb, $5::uuid, 'human', $6)",
      [draft.entity_kind, canonicalEntityId, fieldPath, JSON.stringify(newValue), evidenceRecordId, publisherLabel],
    );
  }
  if (!nameFieldEvidenceId) fail("missing_field_evidence", "The canonical name field has no approved field-evidence record.");

  await client.query(
    "INSERT INTO gia.external_identifiers (entity_kind, entity_id, namespace, external_id, source_id) " +
    "VALUES ($1, $2::uuid, $3, $4, $5::uuid)",
    [draft.entity_kind, canonicalEntityId, namespace, candidate.source_external_id, candidate.source_id],
  );
  const linkedIdentifier = await client.query<{ id: string }>(
    "SELECT id::text FROM gia.external_identifiers WHERE namespace = $1 AND external_id = $2",
    [namespace, candidate.source_external_id],
  );
  const nameField = await client.query<{ id: string }>(
    "SELECT id::text FROM gia.field_evidence WHERE entity_kind = $1 AND entity_id = $2::uuid " +
    "AND field_path = $3 AND evidence_record_id = $4::uuid AND review_status = 'approved' ORDER BY created_at DESC LIMIT 1",
    [draft.entity_kind, canonicalEntityId, draft.entity_kind === "game" ? "canonical_title" : "display_name", nameEvidenceId],
  );

  await client.query(
    "UPDATE gia.external_entity_candidates SET " +
    "resolved_game_id = CASE WHEN entity_kind = 'game' THEN $2::uuid ELSE NULL END, " +
    "resolved_organization_unit_id = CASE WHEN entity_kind = 'organization_unit' THEN $2::uuid ELSE NULL END, " +
    "canonical_link_evidence_record_id = $3::uuid, canonical_linked_by_label = $4, canonical_linked_at = now(), updated_at = now() " +
    "WHERE id = $1::uuid",
    [candidate.id, canonicalEntityId, nameEvidenceId, publisherLabel],
  );
  await client.query(
    "INSERT INTO gia.external_entity_candidate_links " +
    "(candidate_id, entity_kind, canonical_entity_id, external_identifier_id, evidence_record_id, field_evidence_id, reviewer_label, link_note) " +
    "VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7, $8)",
    [
      candidate.id, draft.entity_kind, canonicalEntityId, linkedIdentifier.rows[0].id,
      nameEvidenceId, nameField.rows[0].id, publisherLabel,
      "New canonical entity created from separately verified first-party/manual field evidence.",
    ],
  );
  await client.query(
    "INSERT INTO gia.external_entity_candidate_publications " +
    "(candidate_id, draft_id, entity_kind, canonical_entity_id, external_identifier_id, name_evidence_record_id, name_field_evidence_id, published_by_label) " +
    "VALUES ($1::uuid, $2::uuid, $3, $4::uuid, $5::uuid, $6::uuid, $7::uuid, $8)",
    [candidate.id, draft.id, draft.entity_kind, canonicalEntityId, linkedIdentifier.rows[0].id, nameEvidenceId, nameField.rows[0].id, publisherLabel],
  );
  await client.query(
    "INSERT INTO gia.entity_change_events (entity_kind, entity_id, change_kind, new_value, source_evidence_id, actor_kind, actor_reference) " +
    "VALUES ($1, $2::uuid, 'created', jsonb_build_object('externalCandidateId', $3::uuid, 'sourceExternalId', $4::text), $5::uuid, 'human', $6)",
    [draft.entity_kind, canonicalEntityId, candidate.id, candidate.source_external_id, nameEvidenceId, publisherLabel],
  );

  const published = await client.query<{ published_at: Date }>(
    "UPDATE gia.external_entity_candidate_drafts SET status = 'published', published_by_label = $2, " +
    "published_entity_id = $3::uuid, published_at = now(), updated_at = now() " +
    "WHERE id = $1::uuid AND status = 'approved' RETURNING published_at",
    [draft.id, publisherLabel, canonicalEntityId],
  );
  if (!published.rows[0]) fail("draft_not_approved", "The publication draft changed while it was being published.");
  await client.query(
    "INSERT INTO gia.external_entity_candidate_draft_events (draft_id, event_kind, actor_label, from_status, to_status) " +
    "VALUES ($1::uuid, 'published', $2, 'approved', 'published')",
    [draft.id, publisherLabel],
  );

  return {
    draftId: draft.id,
    entityKind: draft.entity_kind,
    canonicalEntityId,
    canonicalName: normalized.name,
    publicationStatus: "published" as const,
    publishedAt: published.rows[0].published_at.toISOString(),
  };
}

export async function publishExternalCanonicalDraft(
  input: { draftId: string; publisherLabel: string },
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await publishExternalCanonicalDraftOnClient(client, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
