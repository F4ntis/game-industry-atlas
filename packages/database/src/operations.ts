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

export function normalizeDateOnly(value: Date | string | null): string | null {
  if (value === null) return null;

  if (typeof value === "string") {
    const match = /^(\d{4}-\d{2}-\d{2})(?:T.*)?$/.exec(value);
    if (!match) return null;

    const dateOnly = match[1];
    const parsed = new Date(`${dateOnly}T00:00:00.000Z`);
    return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateOnly
      ? null
      : dateOnly;
  }

  return value instanceof Date && !Number.isNaN(value.getTime())
    ? value.toISOString().slice(0, 10)
    : null;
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


export type OperationPage<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

function normalizeOperationPage(page = 1, pageSize = 20) {
  const safePage = Number.isSafeInteger(page) ? Math.min(10_000, Math.max(1, page)) : 1;
  const safePageSize = Number.isSafeInteger(pageSize) ? Math.min(50, Math.max(1, pageSize)) : 20;
  return { page: safePage, pageSize: safePageSize, offset: (safePage - 1) * safePageSize };
}

function normalizeOperationQuery(value?: string) {
  return value?.trim().slice(0, 100) || null;
}

function buildOperationPage<T>(
  items: T[],
  totalValue: string | undefined,
  page: number,
  pageSize: number,
): OperationPage<T> {
  const total = Number(totalValue ?? 0);
  return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export type AwardResultItem = {
  id: string;
  programName: string;
  editionLabel: string;
  awardYear: number;
  categoryName: string;
  nomineeName: string;
  nomineeKind: "game" | "organization";
  outcome: string;
  sourceName: string;
  sourceUrl: string | null;
};

export async function listAwardResults(
  filters: { query?: string; outcome?: string; page?: number; pageSize?: number } = {},
  executor: Queryable = getDatabasePool(),
): Promise<OperationPage<AwardResultItem>> {
  const pagination = normalizeOperationPage(filters.page, filters.pageSize);
  const query = normalizeOperationQuery(filters.query);
  const outcome = filters.outcome?.trim() || null;
  const allowedOutcomes = new Set(["nominee", "winner", "runner_up", "shortlisted", "honorable_mention", "disqualified", "unknown"]);
  if (outcome && !allowedOutcomes.has(outcome)) throw new Error("Unsupported award outcome");
  const whereSql =
    "evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed' " +
    "AND ($1::text IS NULL OR position(lower($1) in lower(program.display_name)) > 0 " +
    "OR position(lower($1) in lower(category.category_name)) > 0 " +
    "OR position(lower($1) in lower(coalesce(game.canonical_title, organization.display_name, ''))) > 0) " +
    "AND ($2::text IS NULL OR nomination.outcome = $2)";
  const values = [query, outcome];
  const joins =
    " FROM gia.award_nominations nomination " +
    "JOIN gia.award_categories category ON category.id = nomination.award_category_id " +
    "JOIN gia.award_editions edition ON edition.id = category.award_edition_id " +
    "JOIN gia.award_programs program ON program.id = edition.award_program_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = nomination.source_evidence_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "LEFT JOIN gia.games game ON game.id = nomination.game_id " +
    "LEFT JOIN gia.organization_units organization ON organization.id = nomination.organization_unit_id " +
    "WHERE " + whereSql;
  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total" + joins,
    values,
  );
  const result = await executor.query<{
    id: string;
    program_name: string;
    edition_label: string;
    award_year: number;
    category_name: string;
    nominee_name: string;
    nominee_kind: "game" | "organization";
    outcome: string;
    source_name: string;
    source_url: string;
  }>(
    "SELECT nomination.id, program.display_name AS program_name, edition.edition_label, " +
    "edition.award_year, category.category_name, " +
    "COALESCE(game.canonical_title, organization.display_name) AS nominee_name, " +
    "CASE WHEN nomination.game_id IS NOT NULL THEN 'game' ELSE 'organization' END AS nominee_kind, " +
    "nomination.outcome, source.display_name AS source_name, evidence.evidence_url AS source_url" +
    joins +
    " ORDER BY edition.award_year DESC, lower(program.display_name), lower(category.category_name), lower(COALESCE(game.canonical_title, organization.display_name)) " +
    "LIMIT $3 OFFSET $4",
    [...values, pagination.pageSize, pagination.offset],
  );
  return buildOperationPage(result.rows.map((row) => ({
    id: row.id,
    programName: row.program_name,
    editionLabel: row.edition_label,
    awardYear: row.award_year,
    categoryName: row.category_name,
    nomineeName: row.nominee_name,
    nomineeKind: row.nominee_kind,
    outcome: row.outcome,
    sourceName: row.source_name,
    sourceUrl: safePublicUrl(row.source_url),
  })), count.rows[0]?.total, pagination.page, pagination.pageSize);
}

export type AwardProgramItem = {
  id: string;
  programKey: string;
  displayName: string;
  organizerName: string | null;
  countryName: string | null;
  editionCount: number;
  latestAwardYear: number | null;
  websiteUrl: string | null;
};

export async function listAwardPrograms(
  filters: { query?: string; page?: number; pageSize?: number } = {},
  executor: Queryable = getDatabasePool(),
): Promise<OperationPage<AwardProgramItem>> {
  const pagination = normalizeOperationPage(filters.page, filters.pageSize);
  const query = normalizeOperationQuery(filters.query);
  const whereSql =
    "($1::text IS NULL OR position(lower($1) in lower(program.display_name)) > 0 " +
    "OR position(lower($1) in lower(coalesce(program.organizer_name, ''))) > 0) " +
    "AND EXISTS (SELECT 1 FROM gia.award_editions edition " +
    " JOIN gia.award_categories category ON category.award_edition_id = edition.id " +
    " JOIN gia.award_nominations nomination ON nomination.award_category_id = category.id " +
    " JOIN gia.evidence_records evidence ON evidence.id = nomination.source_evidence_id " +
    " JOIN gia.data_sources source ON source.id = evidence.source_id " +
    " WHERE edition.award_program_id = program.id AND evidence.rights_status = 'allowed' " +
    " AND source.redistribution_status = 'allowed')";
  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.award_programs program WHERE " + whereSql,
    [query],
  );
  const result = await executor.query<{
    id: string;
    program_key: string;
    display_name: string;
    organizer_name: string | null;
    country_name: string | null;
    edition_count: string;
    latest_award_year: number | null;
    website_url: string | null;
  }>(
    "SELECT program.id, program.program_key, program.display_name, program.organizer_name, " +
    "country.name_en AS country_name, count(edition.id)::text AS edition_count, " +
    "max(edition.award_year) AS latest_award_year, program.official_website_url AS website_url " +
    "FROM gia.award_programs program " +
    "LEFT JOIN gia.countries country ON country.iso_alpha2 = program.country_code " +
    "LEFT JOIN gia.award_editions edition ON edition.award_program_id = program.id " +
    "WHERE " + whereSql +
    " GROUP BY program.id, country.name_en ORDER BY lower(program.display_name), program.program_key " +
    "LIMIT $2 OFFSET $3",
    [query, pagination.pageSize, pagination.offset],
  );
  return buildOperationPage(result.rows.map((row) => ({
    id: row.id,
    programKey: row.program_key,
    displayName: row.display_name,
    organizerName: row.organizer_name,
    countryName: row.country_name,
    editionCount: Number(row.edition_count),
    latestAwardYear: row.latest_award_year,
    websiteUrl: safePublicUrl(row.website_url),
  })), count.rows[0]?.total, pagination.page, pagination.pageSize);
}

export type StorefrontItem = {
  id: string;
  storeKey: string;
  displayName: string;
  storefrontKind: string;
  operatorName: string | null;
  websiteUrl: string | null;
  publicRevenueSharePercent: string | null;
  revenueShareBasis: string | null;
  revenueShareRegion: string | null;
  lastTermsObservedAt: string | null;
  active: boolean;
};

export async function listStorefronts(
  filters: { query?: string; kind?: string; page?: number; pageSize?: number } = {},
  executor: Queryable = getDatabasePool(),
): Promise<OperationPage<StorefrontItem>> {
  const pagination = normalizeOperationPage(filters.page, filters.pageSize);
  const query = normalizeOperationQuery(filters.query);
  const kind = filters.kind?.trim() || null;
  const whereSql =
    "($1::text IS NULL OR position(lower($1) in lower(store.display_name)) > 0 " +
    "OR position(lower($1) in lower(store.store_key)) > 0 " +
    "OR position(lower($1) in lower(coalesce(operator.display_name, ''))) > 0) " +
    "AND ($2::text IS NULL OR store.storefront_kind = $2) " +
    "AND (" +
    " EXISTS (SELECT 1 FROM gia.storefront_terms term " +
    "   JOIN gia.evidence_records evidence ON evidence.id = term.source_evidence_id " +
    "   JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "   WHERE term.storefront_id = store.id AND term.public_terms = true " +
    "   AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed')" +
    " OR EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "   JOIN gia.evidence_records evidence ON evidence.id = field.evidence_record_id " +
    "   JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "   WHERE field.entity_kind = 'storefront' AND field.entity_id = store.id " +
    "   AND field.field_path IN ('display_name', 'website_url') AND field.review_status = 'approved' " +
    "   AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed')" +
    ")";
  const fromSql =
    " FROM gia.storefronts store " +
    "LEFT JOIN gia.organization_units operator ON operator.id = store.operator_organization_unit_id ";
  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total" + fromSql + "WHERE " + whereSql,
    [query, kind],
  );
  const result = await executor.query<{
    id: string;
    store_key: string;
    display_name: string;
    storefront_kind: string;
    operator_name: string | null;
    website_url: string | null;
    revenue_share_percent: string | null;
    revenue_share_basis: string | null;
    revenue_share_region: string | null;
    last_terms_observed_at: Date | null;
    active: boolean;
  }>(
    "SELECT store.id, store.store_key, store.display_name, store.storefront_kind, " +
    "operator.display_name AS operator_name, store.website_url, " +
    "terms.revenue_share_percent::text AS revenue_share_percent, terms.revenue_share_basis, " +
    "terms.revenue_share_region, terms.observed_at AS last_terms_observed_at, store.active" +
    fromSql +
    "LEFT JOIN LATERAL (" +
    "   SELECT term.revenue_share_percent, term.revenue_share_basis, " +
    "     country.name_en AS revenue_share_region, evidence.observed_at " +
    "   FROM gia.storefront_terms term " +
    "   JOIN gia.evidence_records evidence ON evidence.id = term.source_evidence_id " +
    "   JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "   LEFT JOIN gia.countries country ON country.iso_alpha2 = term.region_country_code " +
    "   WHERE term.storefront_id = store.id AND term.public_terms = true " +
    "     AND term.terms_kind = 'revenue_share' AND evidence.rights_status = 'allowed' " +
    "     AND source.redistribution_status = 'allowed' " +
    "   ORDER BY term.effective_from DESC NULLS LAST, evidence.observed_at DESC, term.id LIMIT 1" +
    " ) terms ON true " +
    "WHERE " + whereSql +
    " ORDER BY store.active DESC, lower(store.display_name), store.store_key " +
    "LIMIT $3 OFFSET $4",
    [query, kind, pagination.pageSize, pagination.offset],
  );
  return buildOperationPage(result.rows.map((row) => ({
    id: row.id,
    storeKey: row.store_key,
    displayName: row.display_name,
    storefrontKind: row.storefront_kind,
    operatorName: row.operator_name,
    websiteUrl: safePublicUrl(row.website_url),
    publicRevenueSharePercent: row.revenue_share_percent,
    revenueShareBasis: row.revenue_share_basis,
    revenueShareRegion: row.revenue_share_region,
    lastTermsObservedAt: toIso(row.last_terms_observed_at),
    active: row.active,
  })), count.rows[0]?.total, pagination.page, pagination.pageSize);
}

export type FinancialObservationItem = {
  id: string;
  entityName: string;
  entityKind: string;
  metricKey: string;
  measurementKind: string;
  valueNumeric: string | null;
  rangeMin: string | null;
  rangeMax: string | null;
  valueUnit: string;
  currencyCode: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  reportedAt: string | null;
  methodologyNote: string | null;
  sourceName: string;
  sourceUrl: string | null;
};

export async function listFinancialObservations(
  filters: { query?: string; measurementKind?: string; page?: number; pageSize?: number } = {},
  executor: Queryable = getDatabasePool(),
): Promise<OperationPage<FinancialObservationItem>> {
  const pagination = normalizeOperationPage(filters.page, filters.pageSize);
  const query = normalizeOperationQuery(filters.query);
  const measurementKind = filters.measurementKind?.trim() || null;
  const kinds = new Set(["actual", "estimate", "forecast", "range", "not_disclosed"]);
  if (measurementKind && !kinds.has(measurementKind)) throw new Error("Unsupported financial measurement kind");
  const joins =
    " FROM gia.financial_observations observation " +
    "JOIN gia.evidence_records evidence ON evidence.id = observation.source_evidence_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "LEFT JOIN gia.games game ON observation.entity_kind = 'game' AND game.id = observation.entity_id " +
    "LEFT JOIN gia.organization_units organization ON observation.entity_kind = 'organization_unit' AND organization.id = observation.entity_id " +
    "LEFT JOIN gia.legal_entities legal ON observation.entity_kind = 'legal_entity' AND legal.id = observation.entity_id " +
    "WHERE evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed' " +
    "AND ($1::text IS NULL OR position(lower($1) in lower(observation.metric_key)) > 0 " +
    "OR position(lower($1) in lower(coalesce(game.canonical_title, organization.display_name, legal.trading_name, legal.legal_name, ''))) > 0) " +
    "AND ($2::text IS NULL OR observation.measurement_kind = $2)";
  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total" + joins,
    [query, measurementKind],
  );
  const result = await executor.query<{
    id: string;
    entity_name: string;
    entity_kind: string;
    metric_key: string;
    measurement_kind: string;
    value_numeric: string | null;
    range_min: string | null;
    range_max: string | null;
    value_unit: string;
    currency_code: string | null;
    period_start: Date | null;
    period_end: Date | null;
    reported_at: Date | null;
    methodology_note: string | null;
    source_name: string;
    source_url: string;
  }>(
    "SELECT observation.id, COALESCE(game.canonical_title, organization.display_name, legal.trading_name, legal.legal_name, 'Unresolved entity') AS entity_name, " +
    "observation.entity_kind, observation.metric_key, observation.measurement_kind, " +
    "observation.value_numeric::text, observation.range_min::text, observation.range_max::text, " +
    "observation.value_unit, observation.currency_code, observation.period_start, observation.period_end, " +
    "observation.reported_at, observation.methodology_note, source.display_name AS source_name, evidence.evidence_url AS source_url" +
    joins +
    " ORDER BY observation.period_end DESC NULLS LAST, observation.reported_at DESC NULLS LAST, observation.id " +
    "LIMIT $3 OFFSET $4",
    [query, measurementKind, pagination.pageSize, pagination.offset],
  );
  return buildOperationPage(result.rows.map((row) => ({
    id: row.id,
    entityName: row.entity_name,
    entityKind: row.entity_kind,
    metricKey: row.metric_key,
    measurementKind: row.measurement_kind,
    valueNumeric: row.value_numeric,
    rangeMin: row.range_min,
    rangeMax: row.range_max,
    valueUnit: row.value_unit,
    currencyCode: row.currency_code,
    periodStart: row.period_start?.toISOString().slice(0, 10) ?? null,
    periodEnd: row.period_end?.toISOString().slice(0, 10) ?? null,
    reportedAt: toIso(row.reported_at),
    methodologyNote: row.methodology_note,
    sourceName: row.source_name,
    sourceUrl: safePublicUrl(row.source_url),
  })), count.rows[0]?.total, pagination.page, pagination.pageSize);
}

export type MarketSecurityItem = {
  id: string;
  legalName: string;
  ticker: string;
  exchangeName: string;
  micCode: string | null;
  currencyCode: string;
  listingStatus: string;
  observedValue: string | null;
  observationKind: string | null;
  observationCurrency: string | null;
  feedTiming: string | null;
  observedAt: string | null;
  listingSourceName: string;
  listingSourceUrl: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
};

export async function listMarketSecurities(
  filters: { query?: string; listingStatus?: string; page?: number; pageSize?: number } = {},
  executor: Queryable = getDatabasePool(),
): Promise<OperationPage<MarketSecurityItem>> {
  const pagination = normalizeOperationPage(filters.page, filters.pageSize);
  const query = normalizeOperationQuery(filters.query);
  const listingStatus = filters.listingStatus?.trim() || null;
  const statuses = new Set(["active", "suspended", "delisted", "unknown"]);
  if (listingStatus && !statuses.has(listingStatus)) throw new Error("Unsupported listing status");
  const whereSql =
    "($1::text IS NULL OR position(lower($1) in lower(security.ticker)) > 0 " +
    "OR position(lower($1) in lower(legal.legal_name)) > 0 " +
    "OR position(lower($1) in lower(exchange.display_name)) > 0) " +
    "AND ($2::text IS NULL OR security.listing_status = $2) " +
    "AND security.source_evidence_id IS NOT NULL " +
    "AND listing_evidence.rights_status = 'allowed' " +
    "AND listing_source.redistribution_status = 'allowed'";
  const fromSql =
    " FROM gia.listed_securities security " +
    "JOIN gia.legal_entities legal ON legal.id = security.legal_entity_id " +
    "JOIN gia.market_exchanges exchange ON exchange.id = security.exchange_id " +
    "JOIN gia.evidence_records listing_evidence ON listing_evidence.id = security.source_evidence_id " +
    "JOIN gia.data_sources listing_source ON listing_source.id = listing_evidence.source_id ";
  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total" + fromSql + "WHERE " + whereSql,
    [query, listingStatus],
  );
  const result = await executor.query<{
    id: string;
    legal_name: string;
    ticker: string;
    exchange_name: string;
    mic_code: string | null;
    currency_code: string;
    listing_status: string;
    observed_value: string | null;
    observation_kind: string | null;
    observation_currency: string | null;
    feed_timing: string | null;
    observed_at: Date | null;
    listing_source_name: string;
    listing_source_url: string;
    source_name: string | null;
    source_url: string | null;
  }>(
    "SELECT security.id, COALESCE(legal.trading_name, legal.legal_name) AS legal_name, " +
    "security.ticker, exchange.display_name AS exchange_name, exchange.mic_code, " +
    "security.currency_code, security.listing_status, latest.numeric_value::text AS observed_value, " +
    "latest.observation_kind, latest.currency_code AS observation_currency, latest.feed_timing, " +
    "latest.observed_at, listing_source.display_name AS listing_source_name, " +
    "listing_evidence.evidence_url AS listing_source_url, latest.source_name, latest.source_url" +
    fromSql +
    "LEFT JOIN LATERAL (" +
    "   SELECT observation.numeric_value, observation.observation_kind, observation.currency_code, " +
    "     observation.feed_timing, observation.observed_at, source.display_name AS source_name, " +
    "     evidence.evidence_url AS source_url " +
    "   FROM gia.market_observations observation " +
    "   JOIN gia.evidence_records evidence ON evidence.id = observation.source_evidence_id " +
    "   JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "   WHERE observation.security_id = security.id AND evidence.rights_status = 'allowed' " +
    "     AND source.redistribution_status = 'allowed' " +
    "   ORDER BY observation.market_timestamp DESC NULLS LAST, observation.observed_at DESC, observation.id LIMIT 1" +
    " ) latest ON true " +
    "WHERE " + whereSql +
    " ORDER BY lower(legal.legal_name), upper(security.ticker), security.id LIMIT $3 OFFSET $4",
    [query, listingStatus, pagination.pageSize, pagination.offset],
  );
  return buildOperationPage(result.rows.map((row) => ({
    id: row.id,
    legalName: row.legal_name,
    ticker: row.ticker,
    exchangeName: row.exchange_name,
    micCode: row.mic_code,
    currencyCode: row.currency_code,
    listingStatus: row.listing_status,
    observedValue: row.observed_value,
    observationKind: row.observation_kind,
    observationCurrency: row.observation_currency,
    feedTiming: row.feed_timing,
    observedAt: toIso(row.observed_at),
    listingSourceName: row.listing_source_name,
    listingSourceUrl: safePublicUrl(row.listing_source_url),
    sourceName: row.source_name,
    sourceUrl: safePublicUrl(row.source_url),
  })), count.rows[0]?.total, pagination.page, pagination.pageSize);
}

export type PublishedNewsItem = {
  id: string;
  headline: string;
  summary: string | null;
  canonicalUrl: string | null;
  sourceName: string;
  sourceUrl: string | null;
  publishedAt: string | null;
  eventDate: string | null;
  detectedAt: string;
  relatedGame: string | null;
};

export async function listPublishedNews(
  filters: { query?: string; gameOnly?: boolean; page?: number; pageSize?: number } = {},
  executor: Queryable = getDatabasePool(),
): Promise<OperationPage<PublishedNewsItem>> {
  const pagination = normalizeOperationPage(filters.page, filters.pageSize);
  const query = normalizeOperationQuery(filters.query);
  const gameOnly = filters.gameOnly === true;
  const joins =
    " FROM gia.news_items news " +
    "JOIN gia.data_sources source ON source.id = news.source_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = news.source_evidence_id AND evidence.source_id = news.source_id " +
    "WHERE news.editorial_status = 'published' AND news.rights_status = 'allowed' " +
    "AND evidence.rights_status = 'allowed' AND source.enabled = true " +
    "AND source.redistribution_status = 'allowed' AND source.policy_reviewed_at IS NOT NULL " +
    "AND ($1::text IS NULL OR position(lower($1) in lower(news.headline)) > 0 " +
    "OR position(lower($1) in lower(coalesce(news.summary, ''))) > 0) " +
    "AND ($2::boolean = false OR EXISTS (SELECT 1 FROM gia.news_entity_relations relation " +
    "JOIN gia.games game ON relation.entity_kind = 'game' AND game.id::text = relation.entity_id::text " +
    "WHERE relation.news_item_id = news.id))";
  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total" + joins,
    [query, gameOnly],
  );
  const result = await executor.query<{
    id: string;
    headline: string;
    summary: string | null;
    canonical_url: string;
    source_name: string;
    source_url: string;
    source_published_at: Date | null;
    event_date: Date | string | null;
    detected_at: Date;
    related_game: string | null;
  }>(
    "SELECT news.id, news.headline, news.summary, news.canonical_url, source.display_name AS source_name, " +
    "evidence.evidence_url AS source_url, news.source_published_at, news.event_date, news.detected_at, " +
    "(SELECT game.canonical_title FROM gia.news_entity_relations relation " +
    " JOIN gia.games game ON relation.entity_kind = 'game' AND game.id::text = relation.entity_id::text " +
    " WHERE relation.news_item_id = news.id ORDER BY lower(game.canonical_title) LIMIT 1) AS related_game" +
    joins +
    " ORDER BY COALESCE(news.source_published_at, news.detected_at) DESC, news.id LIMIT $3 OFFSET $4",
    [query, gameOnly, pagination.pageSize, pagination.offset],
  );
  return buildOperationPage(result.rows.map((row) => ({
    id: row.id,
    headline: row.headline,
    summary: row.summary,
    canonicalUrl: safePublicUrl(row.canonical_url),
    sourceName: row.source_name,
    sourceUrl: safePublicUrl(row.source_url),
    publishedAt: toIso(row.source_published_at),
    eventDate: normalizeDateOnly(row.event_date),
    detectedAt: row.detected_at.toISOString(),
    relatedGame: row.related_game,
  })), count.rows[0]?.total, pagination.page, pagination.pageSize);
}

export type PublishedReportItem = {
  id: string;
  reportKey: string;
  title: string;
  periodStart: string;
  periodEnd: string;
  dataCutoffAt: string;
  methodologyVersion: string;
  executiveSummary: string | null;
  publishedAt: string | null;
};

export async function listPublishedReports(
  filters: { query?: string; page?: number; pageSize?: number } = {},
  executor: Queryable = getDatabasePool(),
): Promise<OperationPage<PublishedReportItem>> {
  const pagination = normalizeOperationPage(filters.page, filters.pageSize);
  const query = normalizeOperationQuery(filters.query);
  const whereSql = "publication_status = 'published' AND " +
    "($1::text IS NULL OR position(lower($1) in lower(title)) > 0 OR report_key LIKE '%' || $1 || '%')";
  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.monthly_industry_reports WHERE " + whereSql,
    [query],
  );
  const result = await executor.query<{
    id: string;
    report_key: string;
    title: string;
    period_start: Date | string;
    period_end: Date | string;
    data_cutoff_at: Date;
    methodology_version: string;
    executive_summary: string | null;
    published_at: Date | null;
  }>(
    "SELECT id, report_key, title, period_start, period_end, data_cutoff_at, " +
    "methodology_version, executive_summary, published_at " +
    "FROM gia.monthly_industry_reports WHERE " + whereSql +
    " ORDER BY period_start DESC, report_key DESC LIMIT $2 OFFSET $3",
    [query, pagination.pageSize, pagination.offset],
  );
  return buildOperationPage(result.rows.map((row) => ({
    id: row.id,
    reportKey: row.report_key,
    title: row.title,
    periodStart: normalizeDateOnly(row.period_start) ?? "",
    periodEnd: normalizeDateOnly(row.period_end) ?? "",
    dataCutoffAt: row.data_cutoff_at.toISOString(),
    methodologyVersion: row.methodology_version,
    executiveSummary: row.executive_summary,
    publishedAt: toIso(row.published_at),
  })), count.rows[0]?.total, pagination.page, pagination.pageSize);
}

export type GameReleaseItem = {
  id: string;
  gameTitle: string;
  platformName: string;
  countryName: string | null;
  releaseDate: string | null;
  datePrecision: string;
  releaseStatus: string;
  editionName: string | null;
  sourceName: string;
  sourceUrl: string | null;
};

export async function listGameReleaseCalendar(
  filters: { query?: string; status?: string; page?: number; pageSize?: number } = {},
  executor: Queryable = getDatabasePool(),
): Promise<OperationPage<GameReleaseItem>> {
  const pagination = normalizeOperationPage(filters.page, filters.pageSize);
  const query = normalizeOperationQuery(filters.query);
  const status = filters.status?.trim() || null;
  const statuses = new Set(["announced", "confirmed", "early_access", "released", "delayed", "cancelled", "unknown"]);
  if (status && !statuses.has(status)) throw new Error("Unsupported release status");
  const joins =
    " FROM gia.game_releases release " +
    "JOIN gia.games game ON game.id = release.game_id " +
    "JOIN gia.platforms platform ON platform.id = release.platform_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = release.source_evidence_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "LEFT JOIN gia.countries country ON country.iso_alpha2 = release.region_country_code " +
    "WHERE evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed' " +
    "AND ($1::text IS NULL OR position(lower($1) in lower(game.canonical_title)) > 0 " +
    "OR position(lower($1) in lower(platform.display_name)) > 0) " +
    "AND ($2::text IS NULL OR release.release_status = $2)";
  const count = await executor.query<{ total: string }>("SELECT count(*)::text AS total" + joins, [query, status]);
  const result = await executor.query<{
    id: string;
    game_title: string;
    platform_name: string;
    country_name: string | null;
    release_date: Date | string | null;
    date_precision: string;
    release_status: string;
    edition_name: string | null;
    source_name: string;
    source_url: string;
  }>(
    "SELECT release.id, game.canonical_title AS game_title, platform.display_name AS platform_name, " +
    "country.name_en AS country_name, release.release_date, release.date_precision, release.release_status, " +
    "release.edition_name, source.display_name AS source_name, evidence.evidence_url AS source_url" +
    joins +
    " ORDER BY release.release_date ASC NULLS LAST, lower(game.canonical_title), lower(platform.display_name) " +
    "LIMIT $3 OFFSET $4",
    [query, status, pagination.pageSize, pagination.offset],
  );
  return buildOperationPage(result.rows.map((row) => ({
    id: row.id,
    gameTitle: row.game_title,
    platformName: row.platform_name,
    countryName: row.country_name,
    releaseDate: normalizeDateOnly(row.release_date),
    datePrecision: row.date_precision,
    releaseStatus: row.release_status,
    editionName: row.edition_name,
    sourceName: row.source_name,
    sourceUrl: safePublicUrl(row.source_url),
  })), count.rows[0]?.total, pagination.page, pagination.pageSize);
}


export type FranchiseDirectoryItem = {
  id: string;
  franchiseKey: string;
  canonicalName: string;
  franchiseKind: string;
  gameCount: number;
  relationKinds: string[];
  firstReleaseDate: string | null;
  latestReleaseDate: string | null;
};

export async function listFranchises(
  filters: { query?: string; page?: number; pageSize?: number } = {},
  executor: Queryable = getDatabasePool(),
): Promise<OperationPage<FranchiseDirectoryItem>> {
  const pagination = normalizeOperationPage(filters.page, filters.pageSize);
  const query = normalizeOperationQuery(filters.query);
  const fromSql =
    " FROM gia.game_franchises franchise " +
    "JOIN gia.evidence_records franchise_evidence ON franchise_evidence.id = franchise.source_evidence_id " +
    "JOIN gia.data_sources franchise_source ON franchise_source.id = franchise_evidence.source_id " +
    "JOIN gia.franchise_game_relations relation ON relation.franchise_id = franchise.id " +
    "JOIN gia.evidence_records relation_evidence ON relation_evidence.id = relation.source_evidence_id " +
    "JOIN gia.data_sources relation_source ON relation_source.id = relation_evidence.source_id " +
    "JOIN gia.games game ON game.id = relation.game_id ";
  const whereSql =
    "franchise_evidence.rights_status = 'allowed' " +
    "AND franchise_source.redistribution_status = 'allowed' " +
    "AND relation_evidence.rights_status = 'allowed' " +
    "AND relation_source.redistribution_status = 'allowed' " +
    "AND ($1::text IS NULL OR position(lower($1) in lower(franchise.canonical_name)) > 0 " +
    "OR position(lower($1) in lower(franchise.franchise_key)) > 0)";
  const count = await executor.query<{ total: string }>(
    "SELECT count(DISTINCT franchise.id)::text AS total" + fromSql + "WHERE " + whereSql,
    [query],
  );
  const result = await executor.query<{
    id: string;
    franchise_key: string;
    canonical_name: string;
    franchise_kind: string;
    game_count: string;
    relation_kinds: string;
    first_release: Date | string | null;
    latest_release: Date | string | null;
  }>(
    "SELECT franchise.id, franchise.franchise_key, franchise.canonical_name, franchise.franchise_kind, " +
    "count(DISTINCT game.id)::text AS game_count, " +
    "string_agg(DISTINCT relation.relation_kind, ', ' ORDER BY relation.relation_kind) AS relation_kinds, " +
    "release_dates.first_release, release_dates.latest_release" +
    fromSql +
    "LEFT JOIN LATERAL (" +
    " SELECT min(release.release_date) AS first_release, max(release.release_date) AS latest_release " +
    " FROM gia.franchise_game_relations date_relation " +
    " JOIN gia.evidence_records date_relation_evidence ON date_relation_evidence.id = date_relation.source_evidence_id " +
    " JOIN gia.data_sources date_relation_source ON date_relation_source.id = date_relation_evidence.source_id " +
    " JOIN gia.game_releases release ON release.game_id = date_relation.game_id " +
    " JOIN gia.evidence_records release_evidence ON release_evidence.id = release.source_evidence_id " +
    " JOIN gia.data_sources release_source ON release_source.id = release_evidence.source_id " +
    " WHERE date_relation.franchise_id = franchise.id " +
    " AND date_relation_evidence.rights_status = 'allowed' AND date_relation_source.redistribution_status = 'allowed' " +
    " AND release_evidence.rights_status = 'allowed' AND release_source.redistribution_status = 'allowed'" +
    ") release_dates ON true " +
    "WHERE " + whereSql +
    " GROUP BY franchise.id, release_dates.first_release, release_dates.latest_release " +
    "ORDER BY lower(franchise.canonical_name), franchise.franchise_key LIMIT $2 OFFSET $3",
    [query, pagination.pageSize, pagination.offset],
  );
  return buildOperationPage(result.rows.map((row) => ({
    id: row.id,
    franchiseKey: row.franchise_key,
    canonicalName: row.canonical_name,
    franchiseKind: row.franchise_kind,
    gameCount: Number(row.game_count),
    relationKinds: row.relation_kinds ? row.relation_kinds.split(", ") : [],
    firstReleaseDate: normalizeDateOnly(row.first_release),
    latestReleaseDate: normalizeDateOnly(row.latest_release),
  })), count.rows[0]?.total, pagination.page, pagination.pageSize);
}
