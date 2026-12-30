import type { Pool, PoolClient } from "pg";
import { getDatabasePool } from "./index.ts";

type Queryable = Pick<Pool, "query">;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SOURCE_CATEGORIES = ["official_api", "official_website", "public_register", "licensed_feed", "community", "manual", "other"] as const;
const ACCESS_MODELS = ["open_api", "public_page", "manual_review", "partner_api", "licensed_feed", "other"] as const;
const REDISTRIBUTION_STATUSES = ["allowed", "conditional", "prohibited", "unknown"] as const;
const RETENTION_MODES = ["none", "hash_only", "metadata_only", "contractual"] as const;

export type SourceCategory = typeof SOURCE_CATEGORIES[number];
export type SourceAccessModel = typeof ACCESS_MODELS[number];
export type SourceRedistributionStatus = typeof REDISTRIBUTION_STATUSES[number];
export type SourceRetentionMode = typeof RETENTION_MODES[number];

export class SourceGovernanceError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "SourceGovernanceError";
    this.code = code;
  }
}

export type SourceRegistrationInput = {
  sourceKey: string;
  displayName: string;
  sourceCategory: SourceCategory;
  baseUrl?: string | null;
  termsUrl?: string | null;
  licenseName?: string | null;
  licenseUrl?: string | null;
  accessModel: SourceAccessModel;
  rawRetentionMode: SourceRetentionMode;
  attributionRequired: boolean;
  attributionText?: string | null;
  rateLimitPerMinute?: number | null;
};

export type SourcePolicyReviewInput = {
  redistributionStatus: SourceRedistributionStatus;
  termsUrl: string;
  licenseName?: string | null;
  licenseUrl?: string | null;
  rawRetentionMode: SourceRetentionMode;
  attributionRequired: boolean;
  attributionText?: string | null;
};

type SourceRow = {
  id: string;
  source_key: string;
  display_name: string;
  source_category: string;
  base_url: string | null;
  terms_url: string | null;
  license_name: string | null;
  license_url: string | null;
  access_model: string;
  redistribution_status: string;
  raw_retention_mode: string;
  attribution_required: boolean;
  attribution_text: string | null;
  rate_limit_per_minute: number | null;
  policy_reviewed_at: Date | null;
  enabled: boolean;
  created_at: Date;
  updated_at: Date;
  last_observed_at?: Date | null;
  latest_run_status?: string | null;
  latest_run_at?: Date | null;
};

export type SourceGovernanceSummary = {
  id: string;
  sourceKey: string;
  displayName: string;
  sourceCategory: string;
  baseUrl: string | null;
  termsUrl: string | null;
  licenseName: string | null;
  licenseUrl: string | null;
  accessModel: string;
  redistributionStatus: SourceRedistributionStatus;
  rawRetentionMode: SourceRetentionMode;
  attributionRequired: boolean;
  attributionText: string | null;
  rateLimitPerMinute: number | null;
  policyReviewedAt: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastObservedAt: string | null;
  latestRunStatus: string | null;
  latestRunAt: string | null;
};

export type SourcePolicyEvent = {
  id: string;
  sourceId: string;
  action: "registered" | "legacy_backfill" | "policy_reviewed" | "enabled" | "disabled";
  actorLabel: string;
  rationale: string;
  previousState: Record<string, unknown> | null;
  nextState: Record<string, unknown>;
  createdAt: string;
};

function fail(code: string, message: string): never {
  throw new SourceGovernanceError(code, message);
}

function cleanLabel(value: string, field: string): string {
  if (typeof value !== "string") fail("invalid_request", field + " must be a string.");
  const normalized = value.trim();
  if (!normalized || normalized.length > 120) {
    fail("invalid_request", field + " must contain 1–120 characters.");
  }
  return normalized;
}

function cleanRationale(value: string): string {
  if (typeof value !== "string") fail("invalid_request", "rationale must be a string.");
  const normalized = value.trim();
  if (normalized.length < 8 || normalized.length > 2000) {
    fail("invalid_request", "rationale must contain 8–2000 characters.");
  }
  return normalized;
}

function optionalText(value: string | null | undefined, field: string, maximum: number): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") fail("invalid_request", field + " must be a string.");
  const normalized = value.trim();
  if (!normalized) return null;
  if (normalized.length > maximum) fail("invalid_request", field + " must be at most " + maximum + " characters.");
  return normalized;
}

function publicHttpsUrl(value: string | null | undefined, field: string, required = false): string | null {
  if (value === undefined || value === null || value === "") {
    if (required) fail("invalid_request", field + " is required.");
    return null;
  }
  if (typeof value !== "string" || value.length > 2000) {
    fail("invalid_request", field + " must be a valid HTTPS URL.");
  }
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== "https:" ||
      !url.hostname ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) fail("invalid_request", field + " must be a public HTTPS URL without credentials, query parameters or fragments.");
    return url.toString();
  } catch {
    fail("invalid_request", field + " must be a valid public HTTPS URL.");
  }
}

function enumValue<T extends readonly string[]>(value: unknown, options: T, field: string): T[number] {
  if (typeof value !== "string" || !options.includes(value)) {
    fail("invalid_request", field + " contains an unsupported value.");
  }
  return value as T[number];
}

function iso(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function safeStoredUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function normalizeRegistration(input: SourceRegistrationInput) {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("invalid_request", "source must be an object.");
  const sourceKey = typeof input.sourceKey === "string" ? input.sourceKey.trim().toLowerCase() : "";
  if (!/^[a-z0-9][a-z0-9._-]{1,79}$/.test(sourceKey)) {
    fail("invalid_request", "sourceKey must use 2–80 lowercase letters, digits, dots, underscores or hyphens.");
  }
  if (typeof input.attributionRequired !== "boolean") {
    fail("invalid_request", "attributionRequired must be a boolean.");
  }
  const attributionText = optionalText(input.attributionText, "attributionText", 1000);
  if (input.attributionRequired && !attributionText) {
    fail("invalid_request", "attributionText is required when attribution is mandatory.");
  }
  const rateLimit = input.rateLimitPerMinute ?? null;
  if (rateLimit !== null && (!Number.isSafeInteger(rateLimit) || rateLimit < 1 || rateLimit > 100000)) {
    fail("invalid_request", "rateLimitPerMinute must be an integer between 1 and 100000.");
  }
  return {
    sourceKey,
    displayName: typeof input.displayName === "string" ? input.displayName.trim() : "",
    sourceCategory: enumValue(input.sourceCategory, SOURCE_CATEGORIES, "sourceCategory"),
    baseUrl: publicHttpsUrl(input.baseUrl, "baseUrl"),
    termsUrl: publicHttpsUrl(input.termsUrl, "termsUrl"),
    licenseName: optionalText(input.licenseName, "licenseName", 240),
    licenseUrl: publicHttpsUrl(input.licenseUrl, "licenseUrl"),
    accessModel: enumValue(input.accessModel, ACCESS_MODELS, "accessModel"),
    rawRetentionMode: enumValue(input.rawRetentionMode, RETENTION_MODES, "rawRetentionMode"),
    attributionRequired: input.attributionRequired,
    attributionText,
    rateLimitPerMinute: rateLimit,
  };
}

function normalizePolicy(input: SourcePolicyReviewInput) {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("invalid_request", "policy must be an object.");
  if (typeof input.attributionRequired !== "boolean") {
    fail("invalid_request", "attributionRequired must be a boolean.");
  }
  const attributionText = optionalText(input.attributionText, "attributionText", 1000);
  if (input.attributionRequired && !attributionText) {
    fail("invalid_request", "attributionText is required when attribution is mandatory.");
  }
  return {
    redistributionStatus: enumValue(input.redistributionStatus, REDISTRIBUTION_STATUSES, "redistributionStatus"),
    termsUrl: publicHttpsUrl(input.termsUrl, "termsUrl", true) as string,
    licenseName: optionalText(input.licenseName, "licenseName", 240),
    licenseUrl: publicHttpsUrl(input.licenseUrl, "licenseUrl"),
    rawRetentionMode: enumValue(input.rawRetentionMode, RETENTION_MODES, "rawRetentionMode"),
    attributionRequired: input.attributionRequired,
    attributionText,
  };
}

function snapshot(row: SourceRow): Record<string, unknown> {
  return {
    sourceKey: row.source_key,
    displayName: row.display_name,
    sourceCategory: row.source_category,
    baseUrl: row.base_url,
    termsUrl: row.terms_url,
    licenseName: row.license_name,
    licenseUrl: row.license_url,
    accessModel: row.access_model,
    redistributionStatus: row.redistribution_status,
    rawRetentionMode: row.raw_retention_mode,
    attributionRequired: row.attribution_required,
    attributionText: row.attribution_text,
    rateLimitPerMinute: row.rate_limit_per_minute,
    policyReviewedAt: iso(row.policy_reviewed_at),
    enabled: row.enabled,
  };
}

async function sourceForUpdate(client: PoolClient, sourceId: string): Promise<SourceRow> {
  if (!UUID_PATTERN.test(sourceId)) fail("invalid_request", "sourceId must be a UUID.");
  const result = await client.query<SourceRow>(
    "SELECT id, source_key, display_name, source_category, base_url, terms_url, license_name, license_url, " +
    "access_model, redistribution_status, raw_retention_mode, attribution_required, attribution_text, " +
    "rate_limit_per_minute, policy_reviewed_at, enabled, created_at, updated_at " +
    "FROM gia.data_sources WHERE id = $1::uuid FOR UPDATE",
    [sourceId],
  );
  const source = result.rows[0];
  if (!source) fail("source_not_found", "The requested data source is not registered.");
  return source;
}

async function addPolicyEvent(
  client: PoolClient,
  sourceId: string,
  action: SourcePolicyEvent["action"],
  actorLabel: string,
  rationale: string,
  previousState: Record<string, unknown> | null,
  nextState: Record<string, unknown>,
) {
  await client.query(
    "INSERT INTO gia.data_source_policy_events " +
    "(source_id, action, actor_label, rationale, previous_state, next_state) " +
    "VALUES ($1::uuid, $2, $3, $4, $5::jsonb, $6::jsonb)",
    [
      sourceId,
      action,
      actorLabel,
      rationale,
      previousState === null ? null : JSON.stringify(previousState),
      JSON.stringify(nextState),
    ],
  );
}

export async function registerDataSourceOnClient(
  client: PoolClient,
  input: SourceRegistrationInput,
  actorLabelInput: string,
  rationaleInput: string,
): Promise<{ id: string }> {
  const value = normalizeRegistration(input);
  if (!value.displayName || value.displayName.length > 200) {
    fail("invalid_request", "displayName must contain 1–200 characters.");
  }
  const actorLabel = cleanLabel(actorLabelInput, "actorLabel");
  const rationale = cleanRationale(rationaleInput);

  let inserted;
  try {
    inserted = await client.query<SourceRow>(
      "INSERT INTO gia.data_sources " +
      "(source_key, display_name, source_category, base_url, terms_url, license_name, license_url, " +
      "access_model, redistribution_status, raw_retention_mode, attribution_required, attribution_text, " +
      "rate_limit_per_minute, policy_reviewed_at, enabled) " +
      "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'unknown', $9, $10, $11, $12, NULL, false) " +
      "RETURNING id, source_key, display_name, source_category, base_url, terms_url, license_name, license_url, " +
      "access_model, redistribution_status, raw_retention_mode, attribution_required, attribution_text, " +
      "rate_limit_per_minute, policy_reviewed_at, enabled, created_at, updated_at",
      [
        value.sourceKey, value.displayName, value.sourceCategory, value.baseUrl, value.termsUrl,
        value.licenseName, value.licenseUrl, value.accessModel, value.rawRetentionMode,
        value.attributionRequired, value.attributionText, value.rateLimitPerMinute,
      ],
    );
  } catch (error) {
    if ((error as { code?: string })?.code === "23505") {
      fail("source_key_exists", "A data source with this sourceKey is already registered.");
    }
    throw error;
  }

  const source = inserted.rows[0];
  await addPolicyEvent(client, source.id, "registered", actorLabel, rationale, null, snapshot(source));
  return { id: source.id };
}

export async function reviewDataSourcePolicyOnClient(
  client: PoolClient,
  sourceId: string,
  input: SourcePolicyReviewInput,
  actorLabelInput: string,
  rationaleInput: string,
): Promise<{ id: string; enabled: false; policyReviewedAt: string }> {
  const policy = normalizePolicy(input);
  const actorLabel = cleanLabel(actorLabelInput, "actorLabel");
  const rationale = cleanRationale(rationaleInput);
  const current = await sourceForUpdate(client, sourceId);
  const previousState = snapshot(current);
  const result = await client.query<SourceRow>(
    "UPDATE gia.data_sources SET terms_url = $2, license_name = $3, license_url = $4, " +
    "redistribution_status = $5, raw_retention_mode = $6, attribution_required = $7, " +
    "attribution_text = $8, policy_reviewed_at = now(), enabled = false, updated_at = now() " +
    "WHERE id = $1::uuid RETURNING id, source_key, display_name, source_category, base_url, terms_url, " +
    "license_name, license_url, access_model, redistribution_status, raw_retention_mode, " +
    "attribution_required, attribution_text, rate_limit_per_minute, policy_reviewed_at, enabled, created_at, updated_at",
    [
      sourceId, policy.termsUrl, policy.licenseName, policy.licenseUrl, policy.redistributionStatus,
      policy.rawRetentionMode, policy.attributionRequired, policy.attributionText,
    ],
  );
  const updated = result.rows[0];
  await addPolicyEvent(client, sourceId, "policy_reviewed", actorLabel, rationale, previousState, snapshot(updated));
  return { id: updated.id, enabled: false, policyReviewedAt: iso(updated.policy_reviewed_at) as string };
}

export async function setDataSourceEnabledOnClient(
  client: PoolClient,
  sourceId: string,
  enabled: boolean,
  actorLabelInput: string,
  rationaleInput: string,
): Promise<{ id: string; enabled: boolean }> {
  if (typeof enabled !== "boolean") fail("invalid_request", "enabled must be a boolean.");
  const actorLabel = cleanLabel(actorLabelInput, "actorLabel");
  const rationale = cleanRationale(rationaleInput);
  const current = await sourceForUpdate(client, sourceId);
  if (
    enabled &&
    (
      !current.policy_reviewed_at ||
      !current.terms_url ||
      !["allowed", "conditional"].includes(current.redistribution_status) ||
      (current.attribution_required && !current.attribution_text?.trim())
    )
  ) {
    fail(
      "source_policy_blocked",
      "A source can be enabled only after a recorded policy review with allowed or conditional redistribution rights and complete required attribution.",
    );
  }
  const previousState = snapshot(current);
  const result = await client.query<SourceRow>(
    "UPDATE gia.data_sources SET enabled = $2, updated_at = now() WHERE id = $1::uuid " +
    "RETURNING id, source_key, display_name, source_category, base_url, terms_url, license_name, license_url, " +
    "access_model, redistribution_status, raw_retention_mode, attribution_required, attribution_text, " +
    "rate_limit_per_minute, policy_reviewed_at, enabled, created_at, updated_at",
    [sourceId, enabled],
  );
  const updated = result.rows[0];
  await addPolicyEvent(
    client, sourceId, enabled ? "enabled" : "disabled", actorLabel, rationale, previousState, snapshot(updated),
  );
  return { id: updated.id, enabled: updated.enabled };
}

export async function listSourceGovernanceSources(
  executor: Queryable = getDatabasePool(),
): Promise<SourceGovernanceSummary[]> {
  const result = await executor.query<SourceRow>(
    "SELECT source.id, source.source_key, source.display_name, source.source_category, source.base_url, " +
    "source.terms_url, source.license_name, source.license_url, source.access_model, " +
    "source.redistribution_status, source.raw_retention_mode, source.attribution_required, " +
    "source.attribution_text, source.rate_limit_per_minute, source.policy_reviewed_at, source.enabled, " +
    "source.created_at, source.updated_at, evidence.last_observed_at, run.status AS latest_run_status, " +
    "run.run_at AS latest_run_at FROM gia.data_sources source " +
    "LEFT JOIN LATERAL (SELECT max(record.observed_at) AS last_observed_at FROM gia.evidence_records record " +
    "WHERE record.source_id = source.id) evidence ON true " +
    "LEFT JOIN LATERAL (SELECT item.status, COALESCE(item.finished_at, item.started_at, item.created_at) AS run_at " +
    "FROM gia.data_ingestion_runs item WHERE item.source_id = source.id " +
    "ORDER BY item.created_at DESC, item.id LIMIT 1) run ON true " +
    "ORDER BY source.enabled DESC, lower(source.display_name), source.source_key LIMIT 250",
  );
  return result.rows.map((row) => ({
    id: row.id,
    sourceKey: row.source_key,
    displayName: row.display_name,
    sourceCategory: row.source_category,
    baseUrl: safeStoredUrl(row.base_url),
    termsUrl: safeStoredUrl(row.terms_url),
    licenseName: row.license_name,
    licenseUrl: safeStoredUrl(row.license_url),
    accessModel: row.access_model,
    redistributionStatus: row.redistribution_status as SourceRedistributionStatus,
    rawRetentionMode: row.raw_retention_mode as SourceRetentionMode,
    attributionRequired: row.attribution_required,
    attributionText: row.attribution_text,
    rateLimitPerMinute: row.rate_limit_per_minute,
    policyReviewedAt: iso(row.policy_reviewed_at),
    enabled: row.enabled,
    createdAt: iso(row.created_at) as string,
    updatedAt: iso(row.updated_at) as string,
    lastObservedAt: iso(row.last_observed_at),
    latestRunStatus: row.latest_run_status ?? null,
    latestRunAt: iso(row.latest_run_at),
  }));
}

export async function listSourcePolicyEvents(
  sourceId: string,
  executor: Queryable = getDatabasePool(),
  limit = 50,
): Promise<SourcePolicyEvent[]> {
  if (!UUID_PATTERN.test(sourceId)) fail("invalid_request", "sourceId must be a UUID.");
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    fail("invalid_request", "Audit history limit must be between 1 and 100.");
  }
  const result = await executor.query<{
    id: string;
    source_id: string;
    action: SourcePolicyEvent["action"];
    actor_label: string;
    rationale: string;
    previous_state: Record<string, unknown> | null;
    next_state: Record<string, unknown>;
    created_at: Date;
  }>(
    "SELECT id, source_id, action, actor_label, rationale, previous_state, next_state, created_at " +
    "FROM gia.data_source_policy_events WHERE source_id = $1::uuid " +
    "ORDER BY created_at DESC, id DESC LIMIT $2",
    [sourceId, limit],
  );
  return result.rows.map((row) => ({
    id: row.id,
    sourceId: row.source_id,
    action: row.action,
    actorLabel: row.actor_label,
    rationale: row.rationale,
    previousState: row.previous_state,
    nextState: row.next_state,
    createdAt: iso(row.created_at) as string,
  }));
}

async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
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

export function registerDataSource(
  input: SourceRegistrationInput,
  actorLabel: string,
  rationale: string,
) {
  return withTransaction((client) => registerDataSourceOnClient(client, input, actorLabel, rationale));
}

export function reviewDataSourcePolicy(
  sourceId: string,
  input: SourcePolicyReviewInput,
  actorLabel: string,
  rationale: string,
) {
  return withTransaction((client) => reviewDataSourcePolicyOnClient(client, sourceId, input, actorLabel, rationale));
}

export function setDataSourceEnabled(
  sourceId: string,
  enabled: boolean,
  actorLabel: string,
  rationale: string,
) {
  return withTransaction((client) => setDataSourceEnabledOnClient(client, sourceId, enabled, actorLabel, rationale));
}
