import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { getDatabasePool } from "./index.ts";

type Queryable = Pick<Pool, "query">;
type CandidateStatus = "pending" | "accepted" | "rejected";
type EntityKind = "organization_unit" | "game";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

export class OfficialPageDiscoveryError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "OfficialPageDiscoveryError";
    this.code = code;
  }
}

export type OfficialPageObservationInput = {
  pageUrl: string;
  canonicalUrl: string | null;
  title: string | null;
  description: string | null;
  publishedAt: string | null;
  modifiedAt: string | null;
  contentSha256: string;
};

export type OfficialPageCandidate = {
  id: string;
  sourceId: string;
  sourceName: string;
  entityKind: EntityKind;
  entityId: string;
  entityName: string;
  pageUrl: string;
  canonicalUrl: string | null;
  title: string | null;
  description: string | null;
  publishedAt: string | null;
  modifiedAt: string | null;
  contentSha256: string;
  evidenceRecordId: string;
  evidenceRightsStatus: string;
  reviewStatus: CandidateStatus;
  reviewNote: string | null;
  reviewedByLabel: string | null;
  reviewedAt: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
};

export type OfficialPageCandidateEvent = {
  id: string;
  candidateId: string;
  action: "staged" | "refreshed" | "accepted" | "rejected";
  actorLabel: string;
  rationale: string;
  previousStatus: CandidateStatus | null;
  nextStatus: CandidateStatus;
  createdAt: string;
};

export type OfficialPageCandidateFilters = {
  status?: CandidateStatus | "all";
  entityKind?: EntityKind | "all";
  query?: string;
  page?: number;
  pageSize?: number;
};

function fail(code: string, message: string): never {
  throw new OfficialPageDiscoveryError(code, message);
}

function label(value: string, field: string): string {
  if (typeof value !== "string") fail("invalid_request", field + " must be a string.");
  const normalized = value.trim();
  if (!normalized || normalized.length > 120) fail("invalid_request", field + " must contain 1–120 characters.");
  return normalized;
}

function rationale(value: string): string {
  if (typeof value !== "string") fail("invalid_request", "rationale must be a string.");
  const normalized = value.trim();
  if (normalized.length < 8 || normalized.length > 2000) fail("invalid_request", "rationale must contain 8–2000 characters.");
  return normalized;
}

function isoDate(value: string | null, field: string): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.length > 80) fail("invalid_observation", field + " is invalid.");
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) fail("invalid_observation", field + " must be a valid ISO date.");
  return parsed.toISOString();
}

function safePageUrl(value: string, baseUrl: string, field: string): string {
  if (typeof value !== "string" || value.length > 2000) fail("invalid_observation", field + " must be a valid HTTPS URL.");
  try {
    const url = new URL(value);
    const base = new URL(baseUrl);
    if (
      url.protocol !== "https:" ||
      url.origin !== base.origin ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.port
    ) fail("invalid_observation", field + " must use the registered source origin without credentials, query parameters, fragments or custom ports.");
    return url.toString();
  } catch {
    fail("invalid_observation", field + " must be a valid same-origin HTTPS URL.");
  }
}

function normalizeObservation(input: OfficialPageObservationInput, baseUrl: string) {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("invalid_observation", "Page observation must be an object.");
  if (!SHA256_PATTERN.test(input.contentSha256)) fail("invalid_observation", "contentSha256 must be a lowercase SHA-256 hash.");
  const optionalText = (value: string | null, field: string, maximum: number): string | null => {
    if (value === null) return null;
    if (typeof value !== "string") fail("invalid_observation", field + " must be text.");
    const normalized = value.trim();
    if (!normalized) return null;
    if (normalized.length > maximum) fail("invalid_observation", field + " exceeds the configured length limit.");
    return normalized;
  };
  return {
    pageUrl: safePageUrl(input.pageUrl, baseUrl, "pageUrl"),
    canonicalUrl: input.canonicalUrl ? safePageUrl(input.canonicalUrl, baseUrl, "canonicalUrl") : null,
    title: optionalText(input.title, "title", 300),
    description: optionalText(input.description, "description", 1000),
    publishedAt: isoDate(input.publishedAt, "publishedAt"),
    modifiedAt: isoDate(input.modifiedAt, "modifiedAt"),
    contentSha256: input.contentSha256,
  };
}

async function assertEligibleSource(client: PoolClient, sourceId: string) {
  if (!UUID_PATTERN.test(sourceId)) fail("invalid_request", "sourceId must be a UUID.");
  const result = await client.query<{
    id: string;
    enabled: boolean;
    source_category: string;
    redistribution_status: string;
    policy_reviewed_at: Date | null;
    terms_url: string | null;
    base_url: string | null;
    attribution_required: boolean;
    attribution_text: string | null;
  }>(
    "SELECT id, enabled, source_category, redistribution_status, policy_reviewed_at, terms_url, " +
    "base_url, attribution_required, attribution_text FROM gia.data_sources " +
    "WHERE id = $1::uuid FOR UPDATE",
    [sourceId],
  );
  const source = result.rows[0];
  if (!source) fail("source_not_found", "The requested official website source is not registered.");
  if (
    !source.enabled ||
    source.source_category !== "official_website" ||
    source.redistribution_status !== "allowed" ||
    !source.policy_reviewed_at ||
    !source.terms_url ||
    !source.base_url ||
    (source.attribution_required && !source.attribution_text?.trim())
  ) {
    fail("source_policy_blocked", "Official-page staging requires an enabled, reviewed official-website source with allowed redistribution rights, terms URL and complete attribution.");
  }
  let base: URL;
  try {
    base = new URL(source.base_url);
  } catch {
    fail("source_policy_blocked", "The registered official website base URL is invalid.");
  }
  if (base.protocol !== "https:" || base.username || base.password || base.port || base.search || base.hash) {
    fail("source_policy_blocked", "The registered official website base URL must be a clean HTTPS origin.");
  }
  return source;
}

async function assertCanonicalEntity(client: PoolClient, entityKind: EntityKind, entityId: string) {
  if (!UUID_PATTERN.test(entityId)) fail("invalid_request", "entityId must be a UUID.");
  const table = entityKind === "game" ? "games" : "organization_units";
  const nameColumn = entityKind === "game" ? "canonical_title" : "display_name";
  const result = await client.query<{ name: string }>(
    "SELECT " + nameColumn + " AS name FROM gia." + table + " WHERE id = $1::uuid",
    [entityId],
  );
  if (!result.rows[0]) fail("entity_not_found", "The selected canonical entity does not exist.");
  return result.rows[0].name;
}

async function appendEvent(
  client: PoolClient,
  candidateId: string,
  action: OfficialPageCandidateEvent["action"],
  actorLabel: string,
  reason: string,
  previousStatus: CandidateStatus | null,
  nextStatus: CandidateStatus,
) {
  await client.query(
    "INSERT INTO gia.official_page_candidate_events " +
    "(candidate_id, action, actor_label, rationale, previous_status, next_status) " +
    "VALUES ($1::uuid, $2, $3, $4, $5, $6)",
    [candidateId, action, actorLabel, reason, previousStatus, nextStatus],
  );
}

export async function stageOfficialPageObservationsOnClient(
  client: PoolClient,
  sourceId: string,
  ingestionRunId: string,
  entityKind: EntityKind,
  entityId: string,
  observations: OfficialPageObservationInput[],
): Promise<{ inserted: number; refreshed: number; preservedReviewed: number }> {
  if (entityKind !== "game" && entityKind !== "organization_unit") fail("invalid_entity_kind", "entityKind must be game or organization_unit.");
  if (!UUID_PATTERN.test(ingestionRunId)) fail("invalid_request", "ingestionRunId must be a UUID.");
  if (!Array.isArray(observations) || observations.length < 1 || observations.length > 10) {
    fail("invalid_request", "A single official-site run must contain between 1 and 10 pages.");
  }

  const source = await assertEligibleSource(client, sourceId);
  const entityName = await assertCanonicalEntity(client, entityKind, entityId);
  const run = await client.query<{ source_id: string; connector_key: string; status: string }>(
    "SELECT source_id, connector_key, status FROM gia.data_ingestion_runs WHERE id = $1::uuid FOR UPDATE",
    [ingestionRunId],
  );
  if (
    !run.rows[0] ||
    run.rows[0].source_id !== sourceId ||
    run.rows[0].connector_key !== "official.website-pages" ||
    run.rows[0].status !== "running"
  ) fail("invalid_ingestion_run", "The ingestion run is missing, belongs to another source or is not active.");

  const baseUrl = source.base_url as string;
  const normalized = observations.map((item) => normalizeObservation(item, baseUrl));
  if (new Set(normalized.map((item) => item.pageUrl)).size !== normalized.length) {
    fail("invalid_observation", "A staging batch cannot contain duplicate page URLs.");
  }

  let inserted = 0;
  let refreshed = 0;
  let preservedReviewed = 0;

  for (const item of normalized) {
    const urlHash = createHash("sha256").update(item.pageUrl).digest("hex");
    const externalId = "official-page:" + urlHash + ":" + item.contentSha256;
    const evidence = await client.query<{ id: string }>(
      "INSERT INTO gia.evidence_records " +
      "(source_id, evidence_url, source_external_id, evidence_kind, rights_status, payload_sha256, factual_note) " +
      "VALUES ($1::uuid, $2, $3, 'official_page', 'unknown', $4, $5) " +
      "ON CONFLICT (source_id, source_external_id) WHERE source_external_id IS NOT NULL DO NOTHING " +
      "RETURNING id",
      [
        sourceId,
        item.pageUrl,
        externalId,
        item.contentSha256,
        "Metadata-only observation for " + entityName + ". Human review is required before this page is eligible as field evidence.",
      ],
    );
    let evidenceId = evidence.rows[0]?.id;
    if (!evidenceId) {
      const existingEvidence = await client.query<{ id: string }>(
        "SELECT id FROM gia.evidence_records WHERE source_id = $1::uuid AND source_external_id = $2",
        [sourceId, externalId],
      );
      evidenceId = existingEvidence.rows[0]?.id;
    }
    if (!evidenceId) fail("evidence_write_failed", "The official page evidence record could not be stored.");

    const existingCandidate = await client.query<{
      entity_kind: EntityKind;
      entity_id: string;
    }>(
      "SELECT entity_kind, entity_id FROM gia.official_page_candidates " +
      "WHERE source_id = $1::uuid AND page_url = $2 AND content_sha256 = $3 FOR UPDATE",
      [sourceId, item.pageUrl, item.contentSha256],
    );
    if (
      existingCandidate.rows[0] &&
      (existingCandidate.rows[0].entity_kind !== entityKind || existingCandidate.rows[0].entity_id !== entityId)
    ) {
      fail("entity_conflict", "This exact page snapshot is already associated with a different canonical entity.");
    }

    const staged = await client.query<{
      id: string;
      inserted: boolean;
      review_status: CandidateStatus;
    }>(
      "INSERT INTO gia.official_page_candidates " +
      "(source_id, ingestion_run_id, entity_kind, entity_id, page_url, canonical_url, page_title, meta_description, " +
      "published_at, modified_at, content_sha256, evidence_record_id) " +
      "VALUES ($1::uuid, $2::uuid, $3, $4::uuid, $5, $6, $7, $8, $9::timestamptz, $10::timestamptz, $11, $12::uuid) " +
      "ON CONFLICT (source_id, page_url, content_sha256) DO UPDATE SET " +
      "ingestion_run_id = EXCLUDED.ingestion_run_id, " +
      "canonical_url = CASE WHEN official_page_candidates.review_status = 'pending' THEN EXCLUDED.canonical_url ELSE official_page_candidates.canonical_url END, " +
      "page_title = CASE WHEN official_page_candidates.review_status = 'pending' THEN EXCLUDED.page_title ELSE official_page_candidates.page_title END, " +
      "meta_description = CASE WHEN official_page_candidates.review_status = 'pending' THEN EXCLUDED.meta_description ELSE official_page_candidates.meta_description END, " +
      "published_at = CASE WHEN official_page_candidates.review_status = 'pending' THEN EXCLUDED.published_at ELSE official_page_candidates.published_at END, " +
      "modified_at = CASE WHEN official_page_candidates.review_status = 'pending' THEN EXCLUDED.modified_at ELSE official_page_candidates.modified_at END, " +
      "last_seen_at = now(), updated_at = now() " +
      "RETURNING id, (xmax = 0) AS inserted, review_status",
      [
        sourceId, ingestionRunId, entityKind, entityId, item.pageUrl, item.canonicalUrl,
        item.title, item.description, item.publishedAt, item.modifiedAt, item.contentSha256, evidenceId,
      ],
    );
    const candidate = staged.rows[0];
    if (!candidate) fail("candidate_write_failed", "The official page candidate could not be stored.");
    if (candidate.inserted) {
      inserted += 1;
      await appendEvent(
        client, candidate.id, "staged", "connector:official-site",
        "Stored bounded metadata from an allowed first-party website. No HTML body or media was retained.",
        null, "pending",
      );
    } else if (candidate.review_status === "pending") {
      refreshed += 1;
      await appendEvent(
        client, candidate.id, "refreshed", "connector:official-site",
        "The same page snapshot was observed again; the pending review state was preserved.",
        "pending", "pending",
      );
    } else {
      preservedReviewed += 1;
      await appendEvent(
        client, candidate.id, "refreshed", "connector:official-site",
        "The same page snapshot was observed again; the prior human review decision was preserved.",
        candidate.review_status, candidate.review_status,
      );
    }
    // A repeat observation must not upgrade evidence rights. Only the explicit
    // reviewer action below can change this record from unknown to allowed.
  }

  return { inserted, refreshed, preservedReviewed };
}

export async function reviewOfficialPageCandidateOnClient(
  client: PoolClient,
  candidateId: string,
  decision: "accepted" | "rejected",
  reviewerLabelInput: string,
  rationaleInput: string,
): Promise<{ id: string; reviewStatus: CandidateStatus }> {
  if (!UUID_PATTERN.test(candidateId)) fail("invalid_request", "candidateId must be a UUID.");
  if (decision !== "accepted" && decision !== "rejected") fail("invalid_request", "decision must be accepted or rejected.");
  const reviewerLabel = label(reviewerLabelInput, "reviewerLabel");
  const reviewRationale = rationale(rationaleInput);

  const result = await client.query<{
    id: string;
    source_id: string;
    evidence_record_id: string;
    review_status: CandidateStatus;
  }>(
    "SELECT candidate.id, candidate.source_id, candidate.evidence_record_id, candidate.review_status " +
    "FROM gia.official_page_candidates candidate WHERE candidate.id = $1::uuid FOR UPDATE",
    [candidateId],
  );
  const candidate = result.rows[0];
  if (!candidate) fail("candidate_not_found", "The official page candidate was not found.");
  if (candidate.review_status !== "pending") fail("already_reviewed", "The official page candidate already has a terminal review decision.");

  if (decision === "accepted") {
    const source = await assertEligibleSource(client, candidate.source_id);
    if (source.redistribution_status !== "allowed") {
      fail("source_policy_blocked", "An official page can be accepted as field evidence only while its source has explicitly allowed redistribution rights.");
    }
    await client.query(
      "UPDATE gia.evidence_records SET rights_status = 'allowed' WHERE id = $1::uuid AND rights_status = 'unknown'",
      [candidate.evidence_record_id],
    );
  }

  await client.query(
    "UPDATE gia.official_page_candidates SET review_status = $2, review_note = $3, " +
    "reviewed_by_label = $4, reviewed_at = now(), updated_at = now() WHERE id = $1::uuid",
    [candidateId, decision, reviewRationale, reviewerLabel],
  );
  await appendEvent(client, candidateId, decision, reviewerLabel, reviewRationale, "pending", decision);
  return { id: candidateId, reviewStatus: decision };
}

export async function listOfficialPageCandidates(
  filters: OfficialPageCandidateFilters = {},
  executor: Queryable = getDatabasePool(),
): Promise<{ items: OfficialPageCandidate[]; total: number; page: number; pageSize: number; totalPages: number }> {
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 20;
  const status = filters.status ?? "pending";
  const entityKind = filters.entityKind ?? "all";
  const query = filters.query?.trim() ?? "";
  if (!Number.isSafeInteger(page) || page < 1 || page > 10_000 ||
      !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    fail("invalid_request", "Page must be 1–10000 and page size must be 1–50.");
  }
  if (!["pending", "accepted", "rejected", "all"].includes(status)) fail("invalid_request", "Unsupported review status.");
  if (!["organization_unit", "game", "all"].includes(entityKind)) fail("invalid_request", "Unsupported entity kind.");
  if (query.length > 200) fail("invalid_request", "Search query must not exceed 200 characters.");

  const values: unknown[] = [];
  const where: string[] = [];
  if (status !== "all") { values.push(status); where.push("candidate.review_status = $" + values.length); }
  if (entityKind !== "all") { values.push(entityKind); where.push("candidate.entity_kind = $" + values.length); }
  if (query) {
    values.push("%" + query.replace(/[\\%_]/g, "\\$&") + "%");
    where.push("(candidate.page_title ILIKE $" + values.length + " ESCAPE E'\\\\' OR candidate.page_url ILIKE $" + values.length + " ESCAPE E'\\\\' OR source.display_name ILIKE $" + values.length + " ESCAPE E'\\\\' OR entity_name.name ILIKE $" + values.length + " ESCAPE E'\\\\')");
  }
  const clause = where.length ? " WHERE " + where.join(" AND ") : "";
  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.official_page_candidates candidate " +
    "JOIN gia.data_sources source ON source.id = candidate.source_id " +
    "LEFT JOIN LATERAL (SELECT CASE WHEN candidate.entity_kind = 'game' THEN (SELECT canonical_title FROM gia.games WHERE id = candidate.entity_id) ELSE (SELECT display_name FROM gia.organization_units WHERE id = candidate.entity_id) END AS name) entity_name ON true" +
    clause,
    values,
  );
  const total = Number(count.rows[0]?.total ?? 0);
  const offset = (page - 1) * pageSize;
  const rows = await executor.query<{
    id: string; source_id: string; source_name: string; entity_kind: EntityKind; entity_id: string;
    entity_name: string; page_url: string; canonical_url: string | null; page_title: string | null;
    meta_description: string | null; published_at: Date | null; modified_at: Date | null;
    content_sha256: string; evidence_record_id: string; evidence_rights_status: string;
    review_status: CandidateStatus; review_note: string | null; reviewed_by_label: string | null;
    reviewed_at: Date | null; first_seen_at: Date; last_seen_at: Date;
  }>(
    "SELECT candidate.id, candidate.source_id, source.display_name AS source_name, " +
    "candidate.entity_kind, candidate.entity_id, entity_name.name AS entity_name, candidate.page_url, " +
    "candidate.canonical_url, candidate.page_title, candidate.meta_description, candidate.published_at, " +
    "candidate.modified_at, candidate.content_sha256, candidate.evidence_record_id, evidence.rights_status AS evidence_rights_status, " +
    "candidate.review_status, candidate.review_note, candidate.reviewed_by_label, candidate.reviewed_at, " +
    "candidate.first_seen_at, candidate.last_seen_at " +
    "FROM gia.official_page_candidates candidate " +
    "JOIN gia.data_sources source ON source.id = candidate.source_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = candidate.evidence_record_id " +
    "LEFT JOIN LATERAL (SELECT CASE WHEN candidate.entity_kind = 'game' THEN (SELECT canonical_title FROM gia.games WHERE id = candidate.entity_id) ELSE (SELECT display_name FROM gia.organization_units WHERE id = candidate.entity_id) END AS name) entity_name ON true" +
    clause + " ORDER BY candidate.last_seen_at DESC, candidate.id LIMIT $" + (values.length + 1) +
    " OFFSET $" + (values.length + 2),
    [...values, pageSize, offset],
  );
  const iso = (value: Date | null) => value ? value.toISOString() : null;
  return {
    items: rows.rows.map((row) => ({
      id: row.id,
      sourceId: row.source_id,
      sourceName: row.source_name,
      entityKind: row.entity_kind,
      entityId: row.entity_id,
      entityName: row.entity_name,
      pageUrl: row.page_url,
      canonicalUrl: row.canonical_url,
      title: row.page_title,
      description: row.meta_description,
      publishedAt: iso(row.published_at),
      modifiedAt: iso(row.modified_at),
      contentSha256: row.content_sha256,
      evidenceRecordId: row.evidence_record_id,
      evidenceRightsStatus: row.evidence_rights_status,
      reviewStatus: row.review_status,
      reviewNote: row.review_note,
      reviewedByLabel: row.reviewed_by_label,
      reviewedAt: iso(row.reviewed_at),
      firstSeenAt: row.first_seen_at.toISOString(),
      lastSeenAt: row.last_seen_at.toISOString(),
    })),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function listOfficialPageCandidateEvents(
  candidateId: string,
  executor: Queryable = getDatabasePool(),
  limit = 50,
): Promise<OfficialPageCandidateEvent[]> {
  if (!UUID_PATTERN.test(candidateId)) fail("invalid_request", "candidateId must be a UUID.");
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) fail("invalid_request", "Event limit must be 1–100.");
  const rows = await executor.query<{
    id: string; candidate_id: string; action: OfficialPageCandidateEvent["action"];
    actor_label: string; rationale: string; previous_status: CandidateStatus | null;
    next_status: CandidateStatus; created_at: Date;
  }>(
    "SELECT id, candidate_id, action, actor_label, rationale, previous_status, next_status, created_at " +
    "FROM gia.official_page_candidate_events WHERE candidate_id = $1::uuid " +
    "ORDER BY created_at DESC, id DESC LIMIT $2",
    [candidateId, limit],
  );
  return rows.rows.map((row) => ({
    id: row.id,
    candidateId: row.candidate_id,
    action: row.action,
    actorLabel: row.actor_label,
    rationale: row.rationale,
    previousStatus: row.previous_status,
    nextStatus: row.next_status,
    createdAt: row.created_at.toISOString(),
  }));
}

async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const value = await work(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export function reviewOfficialPageCandidate(
  candidateId: string,
  decision: "accepted" | "rejected",
  reviewerLabel: string,
  reviewRationale: string,
) {
  return withTransaction((client) =>
    reviewOfficialPageCandidateOnClient(client, candidateId, decision, reviewerLabel, reviewRationale)
  );
}
