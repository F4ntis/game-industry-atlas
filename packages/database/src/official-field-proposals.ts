import type { Pool, PoolClient } from "pg";
import { getDatabasePool } from "./index.ts";

export type OfficialFieldProposalStatus =
  | "pending_review" | "approved" | "rejected" | "applied" | "stale";
export type OfficialFieldProposalEntityKind = "game" | "organization_unit";
export type OfficialFieldProposalDecision = "approved" | "rejected";

type Queryable = Pick<Pool, "query">;
type FieldSpec = { table: "games" | "organization_units"; column: string; fieldPath: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FIELD_SPECS: Record<OfficialFieldProposalEntityKind, Record<string, FieldSpec>> = {
  game: {
    canonical_title: { table: "games", column: "canonical_title", fieldPath: "canonical_title" },
    description: { table: "games", column: "description", fieldPath: "description" },
    official_website_url: { table: "games", column: "official_website_url", fieldPath: "official_website_url" },
  },
  organization_unit: {
    display_name: { table: "organization_units", column: "display_name", fieldPath: "display_name" },
    description: { table: "organization_units", column: "description", fieldPath: "description" },
    website_url: { table: "organization_units", column: "website_url", fieldPath: "website_url" },
  },
};

export class OfficialFieldProposalError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "OfficialFieldProposalError";
    this.code = code;
  }
}

export type OfficialFieldProposal = {
  id: string;
  candidateId: string;
  entityKind: OfficialFieldProposalEntityKind;
  entityId: string;
  entityName: string;
  fieldPath: string;
  proposedValue: string;
  currentValue: string | null;
  evidenceRecordId: string;
  evidenceUrl: string;
  sourceName: string;
  status: OfficialFieldProposalStatus;
  submittedByLabel: string;
  submittedRationale: string;
  submittedAt: string;
  reviewedByLabel: string | null;
  reviewRationale: string | null;
  reviewedAt: string | null;
  appliedByLabel: string | null;
  applyRationale: string | null;
  appliedAt: string | null;
};

export type OfficialFieldProposalEvent = {
  id: string;
  proposalId: string;
  action: "staged" | "approved" | "rejected" | "applied" | "stale";
  actorLabel: string;
  rationale: string;
  previousStatus: OfficialFieldProposalStatus | null;
  nextStatus: OfficialFieldProposalStatus;
  createdAt: string;
};

function fail(code: string, message: string): never {
  throw new OfficialFieldProposalError(code, message);
}

function readUuid(value: string, field: string): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) fail("invalid_request", field + " must be a UUID.");
  return value;
}

function readLabel(value: string, field: string): string {
  if (typeof value !== "string") fail("invalid_request", field + " must be text.");
  const normalized = value.trim();
  if (!normalized || normalized.length > 120) fail("invalid_request", field + " must contain 1–120 characters.");
  return normalized;
}

function readRationale(value: string, field = "rationale"): string {
  if (typeof value !== "string") fail("invalid_request", field + " must be text.");
  const normalized = value.trim();
  if (normalized.length < 8 || normalized.length > 2000) {
    fail("invalid_request", field + " must contain 8–2000 characters.");
  }
  return normalized;
}

function differentActors(first: string, second: string) {
  if (first.trim().toLocaleLowerCase("en-US") === second.trim().toLocaleLowerCase("en-US")) {
    fail("independent_actor_required", "Submission, review and application must use different self-declared actor labels.");
  }
}

function normalizeValue(fieldPath: string, value: string | null): string {
  if (typeof value !== "string") fail("field_not_available", "The accepted page snapshot does not contain a value for this field.");
  const normalized = value.trim();
  const maximum = fieldPath === "description" ? 6000 : fieldPath === "canonical_title" || fieldPath === "display_name" ? 300 : 2000;
  if (!normalized || normalized.length > maximum) fail("field_not_available", "The official-page value is empty or exceeds the canonical field limit.");
  if (fieldPath === "official_website_url" || fieldPath === "website_url") {
    try {
      const url = new URL(normalized);
      if (url.protocol !== "https:" || url.username || url.password) fail("field_not_available", "Official website values must be public HTTPS URLs.");
      return url.toString();
    } catch {
      fail("field_not_available", "Official website value is not a valid HTTPS URL.");
    }
  }
  return normalized;
}

function valueForField(candidate: {
  entity_kind: OfficialFieldProposalEntityKind;
  page_title: string | null;
  meta_description: string | null;
  page_url: string;
  canonical_url: string | null;
}, fieldPath: string): string {
  const values: Record<string, string | null> = candidate.entity_kind === "game"
    ? {
        canonical_title: candidate.page_title,
        description: candidate.meta_description,
        official_website_url: candidate.canonical_url ?? candidate.page_url,
      }
    : {
        display_name: candidate.page_title,
        description: candidate.meta_description,
        website_url: candidate.canonical_url ?? candidate.page_url,
      };
  if (!(fieldPath in values)) fail("unsupported_field", "The selected field is not supported for this entity type.");
  return normalizeValue(fieldPath, values[fieldPath]);
}

async function withTransaction<T>(work: (client: PoolClient) => Promise<T>, executor?: PoolClient): Promise<T> {
  if (executor) return work(executor);
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function eligibleCandidate(client: Queryable, candidateId: string, lock = false) {
  const suffix = lock ? " FOR UPDATE OF candidate, evidence, source" : "";
  const result = await client.query<{
    id: string;
    entity_kind: OfficialFieldProposalEntityKind;
    entity_id: string;
    entity_name: string;
    page_title: string | null;
    meta_description: string | null;
    page_url: string;
    canonical_url: string | null;
    evidence_record_id: string;
    evidence_url: string;
    evidence_rights_status: string;
    review_status: string;
    source_name: string;
    source_category: string;
    source_enabled: boolean;
    redistribution_status: string;
    policy_reviewed_at: Date | null;
    terms_url: string | null;
    attribution_required: boolean;
    attribution_text: string | null;
  }>(
    "SELECT candidate.id, candidate.entity_kind, candidate.entity_id, " +
    "CASE WHEN candidate.entity_kind = 'game' THEN game.canonical_title ELSE org.display_name END AS entity_name, " +
    "candidate.page_title, candidate.meta_description, candidate.page_url, candidate.canonical_url, " +
    "candidate.evidence_record_id, evidence.evidence_url, evidence.rights_status AS evidence_rights_status, " +
    "candidate.review_status, source.display_name AS source_name, source.source_category, source.enabled AS source_enabled, " +
    "source.redistribution_status, source.policy_reviewed_at, source.terms_url, source.attribution_required, source.attribution_text " +
    "FROM gia.official_page_candidates candidate " +
    "JOIN gia.evidence_records evidence ON evidence.id = candidate.evidence_record_id " +
    "JOIN gia.data_sources source ON source.id = candidate.source_id " +
    "LEFT JOIN gia.games game ON candidate.entity_kind = 'game' AND game.id = candidate.entity_id " +
    "LEFT JOIN gia.organization_units org ON candidate.entity_kind = 'organization_unit' AND org.id = candidate.entity_id " +
    "WHERE candidate.id = $1::uuid" + suffix,
    [candidateId],
  );
  const candidate = result.rows[0];
  if (!candidate) fail("candidate_not_found", "The official page candidate was not found.");
  if (candidate.review_status !== "accepted" || candidate.evidence_rights_status !== "allowed") {
    fail("evidence_not_accepted", "Only an accepted official page with allowed evidence rights can support a field proposal.");
  }
  if (
    !candidate.entity_name ||
    !candidate.source_enabled ||
    candidate.source_category !== "official_website" ||
    candidate.redistribution_status !== "allowed" ||
    !candidate.policy_reviewed_at ||
    !candidate.terms_url ||
    (candidate.attribution_required && !candidate.attribution_text?.trim())
  ) {
    fail("source_policy_blocked", "The official source must remain enabled, reviewed and explicitly allowed with complete attribution.");
  }
  return candidate;
}

async function currentFieldValue(
  executor: Queryable,
  entityKind: OfficialFieldProposalEntityKind,
  entityId: string,
  fieldPath: string,
  lock = false,
): Promise<string | null> {
  const spec = FIELD_SPECS[entityKind]?.[fieldPath];
  if (!spec) fail("unsupported_field", "The selected field is not supported for this entity type.");
  const result = await executor.query<{ value: string | null }>(
    "SELECT " + spec.column + " AS value FROM gia." + spec.table + " WHERE id = $1::uuid" + (lock ? " FOR UPDATE" : ""),
    [entityId],
  );
  if (!result.rows[0]) fail("entity_not_found", "The canonical target no longer exists.");
  return result.rows[0].value;
}

async function appendEvent(
  client: PoolClient,
  proposalId: string,
  action: OfficialFieldProposalEvent["action"],
  actorLabel: string,
  reason: string,
  previousStatus: OfficialFieldProposalStatus | null,
  nextStatus: OfficialFieldProposalStatus,
) {
  await client.query(
    "INSERT INTO gia.official_field_proposal_events " +
    "(proposal_id, action, actor_label, rationale, previous_status, next_status) " +
    "VALUES ($1::uuid, $2, $3, $4, $5, $6)",
    [proposalId, action, actorLabel, reason, previousStatus, nextStatus],
  );
}

export async function getEligibleOfficialPageSnapshot(
  candidateIdInput: string,
  executor: Queryable = getDatabasePool(),
) {
  const candidateId = readUuid(candidateIdInput, "candidateId");
  const candidate = await eligibleCandidate(executor, candidateId);
  const fields: Record<string, string | null> = candidate.entity_kind === "game"
    ? {
        canonical_title: candidate.page_title,
        description: candidate.meta_description,
        official_website_url: candidate.canonical_url ?? candidate.page_url,
      }
    : {
        display_name: candidate.page_title,
        description: candidate.meta_description,
        website_url: candidate.canonical_url ?? candidate.page_url,
      };
  const availableFields = Object.entries(fields)
    .filter(([, value]) => typeof value === "string" && value.trim().length > 0)
    .map(([fieldPath, value]) => ({
      fieldPath,
      proposedValue: normalizeValue(fieldPath, value),
      currentValue: null as string | null,
    }));
  for (const field of availableFields) {
    field.currentValue = await currentFieldValue(executor, candidate.entity_kind, candidate.entity_id, field.fieldPath);
  }
  return {
    candidateId: candidate.id,
    entityKind: candidate.entity_kind,
    entityId: candidate.entity_id,
    entityName: candidate.entity_name,
    sourceName: candidate.source_name,
    pageUrl: candidate.page_url,
    canonicalUrl: candidate.canonical_url,
    pageTitle: candidate.page_title,
    description: candidate.meta_description,
    evidenceRecordId: candidate.evidence_record_id,
    evidenceUrl: candidate.evidence_url,
    fields: availableFields.filter((field) => field.currentValue !== field.proposedValue),
  };
}

export async function createOfficialFieldProposal(input: {
  candidateId: string;
  fieldPath: string;
  submittedByLabel: string;
  rationale: string;
}, executor?: PoolClient) {
  const candidateId = readUuid(input.candidateId, "candidateId");
  const submittedByLabel = readLabel(input.submittedByLabel, "submittedByLabel");
  const submittedRationale = readRationale(input.rationale, "rationale");
  if (typeof input.fieldPath !== "string" || input.fieldPath.length > 200) {
    fail("invalid_request", "fieldPath is invalid.");
  }

  return withTransaction(async (client) => {
    const candidate = await eligibleCandidate(client, candidateId, true);
    const proposedValue = valueForField(candidate, input.fieldPath);
    const currentValue = await currentFieldValue(client, candidate.entity_kind, candidate.entity_id, input.fieldPath, true);
    if (currentValue === proposedValue) fail("no_change", "The canonical field already contains this value.");
    const result = await client.query<{ id: string }>(
      "INSERT INTO gia.official_field_proposals " +
      "(candidate_id, entity_kind, entity_id, field_path, proposed_value, current_value, evidence_record_id, submitted_by_label, submitted_rationale) " +
      "VALUES ($1::uuid, $2, $3::uuid, $4, to_jsonb($5::text), COALESCE(to_jsonb($6::text), 'null'::jsonb), $7::uuid, $8, $9) RETURNING id::text",
      [candidate.id, candidate.entity_kind, candidate.entity_id, input.fieldPath, proposedValue, currentValue, candidate.evidence_record_id, submittedByLabel, submittedRationale],
    );
    const id = result.rows[0].id;
    await appendEvent(client, id, "staged", submittedByLabel, submittedRationale, null, "pending_review");
    return { id, status: "pending_review" as const };
  }, executor).catch((error: unknown) => {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      fail("duplicate_proposal", "An identical proposal already exists for this page snapshot and field.");
    }
    throw error;
  });
}

export async function listOfficialFieldProposals(
  filters: {
    status?: OfficialFieldProposalStatus | "all";
    entityKind?: OfficialFieldProposalEntityKind | "all";
    query?: string;
    page?: number;
    pageSize?: number;
  } = {},
  executor: Queryable = getDatabasePool(),
): Promise<{ items: OfficialFieldProposal[]; total: number; page: number; pageSize: number; totalPages: number }> {
  const status = filters.status ?? "pending_review";
  const entityKind = filters.entityKind ?? "all";
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 20;
  const query = filters.query?.trim() ?? "";
  if (!["pending_review", "approved", "rejected", "applied", "stale", "all"].includes(status)) fail("invalid_status", "Unsupported proposal status.");
  if (!["game", "organization_unit", "all"].includes(entityKind)) fail("invalid_entity_kind", "Unsupported entity kind.");
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    fail("invalid_request", "Page must be 1–10000 and page size must be 1–50.");
  }
  if (query.length > 200) fail("invalid_request", "Search query must not exceed 200 characters.");
  const values: unknown[] = [];
  const where: string[] = [];
  if (status !== "all") { values.push(status); where.push("proposal.status = $" + values.length); }
  if (entityKind !== "all") { values.push(entityKind); where.push("proposal.entity_kind = $" + values.length); }
  if (query) {
    values.push("%" + query.replace(/[\\%_]/g, "\\$&") + "%");
    where.push("(entity_name.name ILIKE $" + values.length + " ESCAPE E'\\\\' OR proposal.field_path ILIKE $" + values.length + " ESCAPE E'\\\\' OR source.display_name ILIKE $" + values.length + " ESCAPE E'\\\\' OR candidate.page_url ILIKE $" + values.length + " ESCAPE E'\\\\')");
  }
  const clause = where.length ? " WHERE " + where.join(" AND ") : "";
  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.official_field_proposals proposal " +
    "JOIN gia.official_page_candidates candidate ON candidate.id = proposal.candidate_id " +
    "JOIN gia.data_sources source ON source.id = candidate.source_id " +
    "LEFT JOIN LATERAL (SELECT CASE WHEN proposal.entity_kind = 'game' THEN (SELECT canonical_title FROM gia.games WHERE id = proposal.entity_id) ELSE (SELECT display_name FROM gia.organization_units WHERE id = proposal.entity_id) END AS name) entity_name ON true" + clause,
    values,
  );
  const total = Number(count.rows[0]?.total ?? 0);
  const offset = (page - 1) * pageSize;
  const rows = await executor.query<{
    id: string; candidate_id: string; entity_kind: OfficialFieldProposalEntityKind; entity_id: string;
    entity_name: string; field_path: string; proposed_value: string; current_value: string | null;
    evidence_record_id: string; evidence_url: string; source_name: string; status: OfficialFieldProposalStatus;
    submitted_by_label: string; submitted_rationale: string; submitted_at: Date;
    reviewed_by_label: string | null; review_rationale: string | null; reviewed_at: Date | null;
    applied_by_label: string | null; apply_rationale: string | null; applied_at: Date | null;
  }>(
    "SELECT proposal.id::text, proposal.candidate_id::text, proposal.entity_kind, proposal.entity_id::text, " +
    "COALESCE(entity_name.name, '[missing target]') AS entity_name, proposal.field_path, " +
    "proposal.proposed_value #>> '{}' AS proposed_value, proposal.current_value #>> '{}' AS current_value, " +
    "proposal.evidence_record_id::text, evidence.evidence_url, source.display_name AS source_name, proposal.status, " +
    "proposal.submitted_by_label, proposal.submitted_rationale, proposal.submitted_at, proposal.reviewed_by_label, " +
    "proposal.review_rationale, proposal.reviewed_at, proposal.applied_by_label, proposal.apply_rationale, proposal.applied_at " +
    "FROM gia.official_field_proposals proposal " +
    "JOIN gia.official_page_candidates candidate ON candidate.id = proposal.candidate_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = proposal.evidence_record_id " +
    "JOIN gia.data_sources source ON source.id = candidate.source_id " +
    "LEFT JOIN LATERAL (SELECT CASE WHEN proposal.entity_kind = 'game' THEN (SELECT canonical_title FROM gia.games WHERE id = proposal.entity_id) ELSE (SELECT display_name FROM gia.organization_units WHERE id = proposal.entity_id) END AS name) entity_name ON true" +
    clause + " ORDER BY proposal.submitted_at DESC, proposal.id DESC LIMIT $" + (values.length + 1) + " OFFSET $" + (values.length + 2),
    [...values, pageSize, offset],
  );
  return {
    items: rows.rows.map((row) => ({
      id: row.id,
      candidateId: row.candidate_id,
      entityKind: row.entity_kind,
      entityId: row.entity_id,
      entityName: row.entity_name,
      fieldPath: row.field_path,
      proposedValue: row.proposed_value,
      currentValue: row.current_value,
      evidenceRecordId: row.evidence_record_id,
      evidenceUrl: row.evidence_url,
      sourceName: row.source_name,
      status: row.status,
      submittedByLabel: row.submitted_by_label,
      submittedRationale: row.submitted_rationale,
      submittedAt: row.submitted_at.toISOString(),
      reviewedByLabel: row.reviewed_by_label,
      reviewRationale: row.review_rationale,
      reviewedAt: row.reviewed_at?.toISOString() ?? null,
      appliedByLabel: row.applied_by_label,
      applyRationale: row.apply_rationale,
      appliedAt: row.applied_at?.toISOString() ?? null,
    })),
    total, page, pageSize, totalPages: Math.ceil(total / pageSize),
  };
}

export async function listOfficialFieldProposalEvents(
  proposalIdInput: string,
  executor: Queryable = getDatabasePool(),
  limit = 50,
): Promise<OfficialFieldProposalEvent[]> {
  const proposalId = readUuid(proposalIdInput, "proposalId");
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) fail("invalid_request", "Event limit must be 1–100.");
  const rows = await executor.query<{
    id: string; proposal_id: string; action: OfficialFieldProposalEvent["action"];
    actor_label: string; rationale: string; previous_status: OfficialFieldProposalStatus | null;
    next_status: OfficialFieldProposalStatus; created_at: Date;
  }>(
    "SELECT id::text, proposal_id::text, action, actor_label, rationale, previous_status, next_status, created_at " +
    "FROM gia.official_field_proposal_events WHERE proposal_id = $1::uuid " +
    "ORDER BY created_at DESC, id DESC LIMIT $2",
    [proposalId, limit],
  );
  return rows.rows.map((row) => ({
    id: row.id, proposalId: row.proposal_id, action: row.action, actorLabel: row.actor_label,
    rationale: row.rationale, previousStatus: row.previous_status, nextStatus: row.next_status,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function reviewOfficialFieldProposal(
  proposalIdInput: string,
  decision: OfficialFieldProposalDecision,
  reviewerLabelInput: string,
  rationaleInput: string,
  executor?: PoolClient,
) {
  const proposalId = readUuid(proposalIdInput, "proposalId");
  if (decision !== "approved" && decision !== "rejected") fail("invalid_decision", "Decision must be approved or rejected.");
  const reviewerLabel = readLabel(reviewerLabelInput, "reviewerLabel");
  const reason = readRationale(rationaleInput);
  return withTransaction(async (client) => {
    const result = await client.query<{
      id: string; status: OfficialFieldProposalStatus; submitted_by_label: string;
      candidate_id: string; evidence_record_id: string;
    }>(
      "SELECT id::text, status, submitted_by_label, candidate_id::text, evidence_record_id::text " +
      "FROM gia.official_field_proposals WHERE id = $1::uuid FOR UPDATE",
      [proposalId],
    );
    const proposal = result.rows[0];
    if (!proposal) fail("proposal_not_found", "The field proposal was not found.");
    if (proposal.status !== "pending_review") fail("invalid_transition", "Only pending field proposals can be reviewed.");
    differentActors(proposal.submitted_by_label, reviewerLabel);
    const candidate = await eligibleCandidate(client, proposal.candidate_id, true);
    if (candidate.evidence_record_id !== proposal.evidence_record_id) fail("evidence_mismatch", "The proposal evidence no longer matches its page snapshot.");
    await client.query(
      "UPDATE gia.official_field_proposals SET status = $2, reviewed_by_label = $3, review_rationale = $4, reviewed_at = now(), updated_at = now() WHERE id = $1::uuid",
      [proposalId, decision, reviewerLabel, reason],
    );
    await appendEvent(client, proposalId, decision, reviewerLabel, reason, "pending_review", decision);
    return { id: proposalId, status: decision };
  }, executor);
}

export async function applyOfficialFieldProposal(
  proposalIdInput: string,
  applierLabelInput: string,
  rationaleInput: string,
  executor?: PoolClient,
) {
  const proposalId = readUuid(proposalIdInput, "proposalId");
  const applierLabel = readLabel(applierLabelInput, "applierLabel");
  const reason = readRationale(rationaleInput);
  return withTransaction(async (client) => {
    const result = await client.query<{
      id: string; status: OfficialFieldProposalStatus; candidate_id: string; entity_kind: OfficialFieldProposalEntityKind;
      entity_id: string; field_path: string; proposed_value: string; current_value: string | null;
      evidence_record_id: string; submitted_by_label: string; reviewed_by_label: string | null;
    }>(
      "SELECT id::text, status, candidate_id::text, entity_kind, entity_id::text, field_path, " +
      "proposal.proposed_value #>> '{}' AS proposed_value, proposal.current_value #>> '{}' AS current_value, " +
      "evidence_record_id::text, submitted_by_label, reviewed_by_label " +
      "FROM gia.official_field_proposals proposal WHERE id = $1::uuid FOR UPDATE",
      [proposalId],
    );
    const proposal = result.rows[0];
    if (!proposal) fail("proposal_not_found", "The field proposal was not found.");
    if (proposal.status !== "approved" || !proposal.reviewed_by_label) {
      fail("invalid_transition", "Only independently approved field proposals can be applied.");
    }
    differentActors(proposal.submitted_by_label, applierLabel);
    differentActors(proposal.reviewed_by_label, applierLabel);
    const candidate = await eligibleCandidate(client, proposal.candidate_id, true);
    if (candidate.evidence_record_id !== proposal.evidence_record_id ||
        candidate.entity_kind !== proposal.entity_kind || candidate.entity_id !== proposal.entity_id) {
      fail("evidence_mismatch", "The approved proposal no longer matches its accepted source snapshot.");
    }
    const spec = FIELD_SPECS[proposal.entity_kind]?.[proposal.field_path];
    if (!spec) fail("unsupported_field", "The selected field is no longer supported.");
    const current = await currentFieldValue(client, proposal.entity_kind, proposal.entity_id, proposal.field_path, true);
    if (current !== proposal.current_value || current === proposal.proposed_value) {
      await client.query(
        "UPDATE gia.official_field_proposals SET status = 'stale', updated_at = now() WHERE id = $1::uuid",
        [proposalId],
      );
      const staleReason = "Application blocked: the canonical field changed after proposal submission.";
      await appendEvent(client, proposalId, "stale", applierLabel, staleReason, "approved", "stale");
      return { id: proposalId, status: "stale" as const };
    }

    await client.query(
      "UPDATE gia." + spec.table + " SET " + spec.column + " = $1, updated_at = now() WHERE id = $2::uuid",
      [proposal.proposed_value, proposal.entity_id],
    );
    await client.query(
      "INSERT INTO gia.field_evidence (entity_kind, entity_id, field_path, evidence_record_id, confidence, review_status, reviewed_at, review_note) " +
      "VALUES ($1, $2::uuid, $3, $4::uuid, 0.950, 'approved', now(), $5)",
      [proposal.entity_kind, proposal.entity_id, proposal.field_path, proposal.evidence_record_id, reason],
    );
    await client.query(
      "INSERT INTO gia.entity_change_events (entity_kind, entity_id, change_kind, field_path, old_value, new_value, source_evidence_id, actor_kind, actor_reference) " +
      "VALUES ($1, $2::uuid, 'field_updated', $3, to_jsonb($4::text), to_jsonb($5::text), $6::uuid, 'human', $7)",
      [proposal.entity_kind, proposal.entity_id, proposal.field_path, current, proposal.proposed_value, proposal.evidence_record_id, applierLabel],
    );
    await client.query(
      "UPDATE gia.official_field_proposals SET status = 'applied', applied_by_label = $2, apply_rationale = $3, applied_at = now(), updated_at = now() WHERE id = $1::uuid",
      [proposalId, applierLabel, reason],
    );
    await appendEvent(client, proposalId, "applied", applierLabel, reason, "approved", "applied");
    return { id: proposalId, status: "applied" as const };
  }, executor);
}
