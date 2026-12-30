import { getDatabasePool } from "./index.ts";
import type { Pool } from "pg";

type Queryable = Pick<Pool, "query">;

export type DataSourceSummary = {
  id: string;
  sourceKey: string;
  displayName: string;
  sourceCategory: string;
  baseUrl: string | null;
  termsUrl: string | null;
  licenseName: string | null;
  licenseUrl: string | null;
  accessModel: string;
  redistributionStatus: string;
  rawRetentionMode: string;
  attributionRequired: boolean;
  attributionText: string | null;
  rateLimitPerMinute: number | null;
  policyReviewedAt: string | null;
  enabled: boolean;
  lastObservedAt: string | null;
  latestRunStatus: string | null;
  latestRunAt: string | null;
};

export type IngestionRunStatus = "queued" | "running" | "succeeded" | "partial" | "failed" | "cancelled";

export type IngestionActivityItem = {
  id: string;
  sourceKey: string;
  sourceName: string;
  connectorKey: string;
  runKind: string;
  status: IngestionRunStatus;
  pagesRead: number;
  recordsSeen: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsSkipped: number;
  recordsFailed: number;
  safeErrorCode: string | null;
  startedAt: string;
  finishedAt: string | null;
};

function safePublicUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function toIso(value: Date | null): string | null {
  return value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString() : null;
}

export async function listDataSources(
  executor: Queryable = getDatabasePool(),
): Promise<DataSourceSummary[]> {
  const result = await executor.query<{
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
    last_observed_at: Date | null;
    latest_run_status: string | null;
    latest_run_at: Date | null;
  }>(
    "SELECT source.id, source.source_key, source.display_name, source.source_category, " +
    "source.base_url, source.terms_url, source.license_name, source.license_url, " +
    "source.access_model, source.redistribution_status, source.raw_retention_mode, " +
    "source.attribution_required, source.attribution_text, source.rate_limit_per_minute, " +
    "source.policy_reviewed_at, source.enabled, evidence.last_observed_at, " +
    "latest_run.status AS latest_run_status, latest_run.run_at AS latest_run_at " +
    "FROM gia.data_sources source " +
    "LEFT JOIN LATERAL (" +
    "  SELECT max(record.observed_at) AS last_observed_at " +
    "  FROM gia.evidence_records record WHERE record.source_id = source.id" +
    ") evidence ON true " +
    "LEFT JOIN LATERAL (" +
    "  SELECT run.status, COALESCE(run.finished_at, run.started_at, run.created_at) AS run_at " +
    "  FROM gia.data_ingestion_runs run WHERE run.source_id = source.id " +
    "  ORDER BY run.created_at DESC, run.id LIMIT 1" +
    ") latest_run ON true " +
    "ORDER BY source.enabled DESC, lower(source.display_name), source.source_key " +
    "LIMIT 100",
  );

  return result.rows.map((row) => ({
    id: row.id,
    sourceKey: row.source_key,
    displayName: row.display_name,
    sourceCategory: row.source_category,
    baseUrl: safePublicUrl(row.base_url),
    termsUrl: safePublicUrl(row.terms_url),
    licenseName: row.license_name,
    licenseUrl: safePublicUrl(row.license_url),
    accessModel: row.access_model,
    redistributionStatus: row.redistribution_status,
    rawRetentionMode: row.raw_retention_mode,
    attributionRequired: row.attribution_required,
    attributionText: row.attribution_text,
    rateLimitPerMinute: row.rate_limit_per_minute,
    policyReviewedAt: toIso(row.policy_reviewed_at),
    enabled: row.enabled,
    lastObservedAt: toIso(row.last_observed_at),
    latestRunStatus: row.latest_run_status,
    latestRunAt: toIso(row.latest_run_at),
  }));
}

export type IngestionActivityFilters = {
  status?: IngestionRunStatus;
  query?: string;
  page?: number;
  pageSize?: number;
};

export async function listIngestionActivity(
  filters: IngestionActivityFilters = {},
  executor: Queryable = getDatabasePool(),
): Promise<{
  items: IngestionActivityItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const statuses = new Set<IngestionRunStatus>(["queued", "running", "succeeded", "partial", "failed", "cancelled"]);
  if (filters.status && !statuses.has(filters.status)) {
    throw new Error("Unsupported ingestion run status");
  }

  const page = Number.isSafeInteger(filters.page) ? Math.min(10_000, Math.max(1, filters.page ?? 1)) : 1;
  const pageSize = Number.isSafeInteger(filters.pageSize) ? Math.min(50, Math.max(1, filters.pageSize ?? 20)) : 20;
  const offset = (page - 1) * pageSize;
  const status = filters.status ?? null;
  const query = filters.query?.trim().slice(0, 100) || null;
  const whereSql = [
    "($1::text IS NULL OR run.status = $1)",
    "AND ($2::text IS NULL OR position(lower($2) in lower(source.display_name)) > 0",
    "  OR position(lower($2) in lower(run.connector_key)) > 0)",
  ].join("\n");
  const values = [status, query];

  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.data_ingestion_runs run " +
    "JOIN gia.data_sources source ON source.id = run.source_id WHERE " + whereSql,
    values,
  );
  const result = await executor.query<{
    id: string;
    source_key: string;
    source_name: string;
    connector_key: string;
    run_kind: string;
    status: IngestionRunStatus;
    pages_read: number;
    records_seen: number;
    records_created: number;
    records_updated: number;
    records_skipped: number;
    records_failed: number;
    safe_error_code: string | null;
    started_at: Date | null;
    created_at: Date;
    finished_at: Date | null;
  }>(
    "SELECT run.id, source.source_key, source.display_name AS source_name, run.connector_key, " +
    "run.run_kind, run.status, run.pages_read, run.records_seen, run.records_created, " +
    "run.records_updated, run.records_skipped, run.records_failed, run.safe_error_code, " +
    "run.started_at, run.created_at, run.finished_at " +
    "FROM gia.data_ingestion_runs run " +
    "JOIN gia.data_sources source ON source.id = run.source_id " +
    "WHERE " + whereSql +
    " ORDER BY run.created_at DESC, run.id DESC LIMIT $3 OFFSET $4",
    [...values, pageSize, offset],
  );

  const total = Number(count.rows[0]?.total ?? 0);
  return {
    items: result.rows.map((row) => ({
      id: row.id,
      sourceKey: row.source_key,
      sourceName: row.source_name,
      connectorKey: row.connector_key,
      runKind: row.run_kind,
      status: row.status,
      pagesRead: row.pages_read,
      recordsSeen: row.records_seen,
      recordsCreated: row.records_created,
      recordsUpdated: row.records_updated,
      recordsSkipped: row.records_skipped,
      recordsFailed: row.records_failed,
      safeErrorCode: row.safe_error_code,
      startedAt: (row.started_at ?? row.created_at).toISOString(),
      finishedAt: toIso(row.finished_at),
    })),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}


export type IndustryOverviewMetrics = {
  organizationsIndexed: number;
  gamesInLibrary: number;
  countriesCovered: number;
  sourceBackedUpdates30d: number;
};

export async function getIndustryOverviewMetrics(
  executor: Queryable = getDatabasePool(),
): Promise<IndustryOverviewMetrics> {
  const result = await executor.query<{
    organizations_indexed: string;
    games_in_library: string;
    countries_covered: string;
    source_backed_updates_30d: string;
  }>(
    "SELECT " +
    "(SELECT count(*)::text FROM gia.organization_units organization " +
    " WHERE EXISTS (SELECT 1 FROM gia.organization_roles role " +
    "   WHERE role.organization_unit_id = organization.id " +
    "   AND role.role IN ('developer', 'publisher'))) AS organizations_indexed, " +
    "(SELECT count(*)::text FROM gia.games) AS games_in_library, " +
    "(SELECT count(DISTINCT city.country_code)::text " +
    " FROM gia.organization_locations location " +
    " JOIN gia.cities city ON city.id = location.city_id " +
    " JOIN gia.evidence_records evidence ON evidence.id = location.evidence_record_id " +
    " JOIN gia.data_sources source ON source.id = evidence.source_id " +
    " WHERE location.is_public = true AND location.coordinates IS NOT NULL " +
    " AND location.coordinate_precision <> 'unknown' " +
    " AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed' " +
    " AND (source.attribution_required = false OR NULLIF(trim(source.attribution_text), '') IS NOT NULL) " +
    " AND EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "   WHERE field.entity_kind = 'location' AND field.entity_id = location.id " +
    "   AND field.field_path = 'coordinates' AND field.evidence_record_id = evidence.id " +
    "   AND field.review_status = 'approved')) AS countries_covered, " +
    "(SELECT count(*)::text FROM gia.entity_change_events event " +
    " JOIN gia.evidence_records evidence ON evidence.id = event.source_evidence_id " +
    " JOIN gia.data_sources source ON source.id = evidence.source_id " +
    " WHERE event.occurred_at >= now() - interval '30 days' " +
    " AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed') " +
    " AS source_backed_updates_30d",
  );
  const row = result.rows[0];
  const parseCount = (value: string | undefined) => {
    const count = Number(value ?? "0");
    return Number.isSafeInteger(count) && count >= 0 ? count : 0;
  };
  return {
    organizationsIndexed: parseCount(row?.organizations_indexed),
    gamesInLibrary: parseCount(row?.games_in_library),
    countriesCovered: parseCount(row?.countries_covered),
    sourceBackedUpdates30d: parseCount(row?.source_backed_updates_30d),
  };
}
