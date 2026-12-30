import { getDatabasePool } from "./index.ts";
import type { Pool } from "pg";

type Queryable = Pick<Pool, "query">;

export type OrganizationDirectoryRole = "developer" | "publisher";
export type GameDevelopmentStatus =
  | "rumoured"
  | "announced"
  | "in_development"
  | "early_access"
  | "released"
  | "cancelled"
  | "unknown";

export type DirectoryPage<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type OrganizationDirectoryItem = {
  id: string;
  displayName: string;
  slug: string | null;
  unitType: string;
  operatingStatus: string;
  legalName: string | null;
  foundedOn: string | null;
  roles: string[];
  cityName: string | null;
  countryCode: string | null;
  countryName: string | null;
  lastVerifiedAt: string | null;
};

export type GameDirectoryItem = {
  id: string;
  title: string;
  slug: string | null;
  gameType: string;
  developmentStatus: GameDevelopmentStatus;
  firstAnnouncedOn: string | null;
  developers: Array<{ id: string; name: string }>;
  publishers: Array<{ id: string; name: string }>;
  platforms: string[];
  firstReleaseDate: string | null;
  nextReleaseDate: string | null;
  lastVerifiedAt: string | null;
};

export type OrganizationDirectoryFilters = {
  role: OrganizationDirectoryRole;
  countryCode?: string;
  query?: string;
  page?: number;
  pageSize?: number;
};

export type GameDirectoryFilters = {
  status?: GameDevelopmentStatus;
  countryCode?: string;
  platformKey?: string;
  query?: string;
  page?: number;
  pageSize?: number;
};

function normalizePagination(page = 1, pageSize = 20) {
  const safePage = Math.min(10_000, Math.max(1, Math.trunc(page)));
  const safePageSize = Math.min(50, Math.max(1, Math.trunc(pageSize)));
  return {
    page: safePage,
    pageSize: safePageSize,
    offset: (safePage - 1) * safePageSize,
  };
}

function normalizeQuery(value?: string) {
  const normalized = value?.trim();
  return normalized ? normalized.slice(0, 100) : null;
}

function toDirectoryPage<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number,
): DirectoryPage<T> {
  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function listOrganizations(
  filters: OrganizationDirectoryFilters,
  executor: Queryable = getDatabasePool(),
): Promise<DirectoryPage<OrganizationDirectoryItem>> {
  const pagination = normalizePagination(filters.page, filters.pageSize);
  const countryCode = filters.countryCode ?? null;
  const query = normalizeQuery(filters.query);
  const role = filters.role;

  const whereSql = [
    "EXISTS (SELECT 1 FROM gia.organization_roles selected_role",
    "  WHERE selected_role.organization_unit_id = organization.id AND selected_role.role = $1)",
    "AND ($2::varchar IS NULL OR EXISTS (",
    "  SELECT 1",
    "  FROM gia.organization_locations filter_location",
    "  JOIN gia.cities filter_city ON filter_city.id = filter_location.city_id",
    "  JOIN gia.evidence_records filter_evidence ON filter_evidence.id = filter_location.evidence_record_id",
    "  JOIN gia.data_sources filter_source ON filter_source.id = filter_evidence.source_id",
    "  WHERE filter_location.organization_unit_id = organization.id",
    "    AND filter_location.is_public = true AND filter_location.coordinates IS NOT NULL",
    "    AND filter_location.coordinate_precision <> 'unknown' AND filter_city.country_code = $2",
    "    AND filter_evidence.rights_status = 'allowed' AND filter_source.redistribution_status = 'allowed'",
    "    AND (filter_source.attribution_required = false OR NULLIF(trim(filter_source.attribution_text), '') IS NOT NULL)",
    "    AND EXISTS (SELECT 1 FROM gia.field_evidence filter_field",
    "      WHERE filter_field.entity_kind = 'location' AND filter_field.entity_id = filter_location.id",
    "      AND filter_field.field_path = 'coordinates' AND filter_field.evidence_record_id = filter_evidence.id",
    "      AND filter_field.review_status = 'approved')",
    "))",
    "AND ($3::text IS NULL OR position(lower($3) in lower(organization.display_name)) > 0",
    "  OR position(lower($3) in lower(COALESCE(legal_entity.legal_name, ''))) > 0)",
  ].join("\n");

  const values = [role, countryCode, query];
  const countResult = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total " +
    "FROM gia.organization_units organization " +
    "LEFT JOIN gia.legal_entities legal_entity ON legal_entity.id = organization.legal_entity_id " +
    "WHERE " + whereSql,
    values,
  );

  const dataResult = await executor.query<{
    id: string;
    display_name: string;
    canonical_slug: string | null;
    unit_type: string;
    operating_status: string;
    legal_name: string | null;
    founded_on: string | null;
    roles: string[];
    city_name: string | null;
    country_code: string | null;
    country_name: string | null;
    last_verified_at: Date | null;
  }>(
    "SELECT organization.id, organization.display_name, organization.canonical_slug, " +
    "organization.unit_type, organization.operating_status, legal_entity.legal_name, " +
    "organization.founded_on, " +
    "ARRAY(SELECT organization_role.role FROM gia.organization_roles organization_role " +
    "  WHERE organization_role.organization_unit_id = organization.id ORDER BY organization_role.role) AS roles, " +
    "public_location.city_name, public_location.country_code, public_location.country_name, " +
    "(SELECT max(field.reviewed_at) FROM gia.field_evidence field " +
    "  JOIN gia.evidence_records verified_evidence ON verified_evidence.id = field.evidence_record_id " +
    "  JOIN gia.data_sources verified_source ON verified_source.id = verified_evidence.source_id " +
    "  WHERE field.entity_kind = 'organization_unit' AND field.entity_id = organization.id " +
    "    AND field.review_status = 'approved' AND verified_evidence.rights_status = 'allowed' " +
    "    AND verified_source.redistribution_status = 'allowed') AS last_verified_at " +
    "FROM gia.organization_units organization " +
    "LEFT JOIN gia.legal_entities legal_entity ON legal_entity.id = organization.legal_entity_id " +
    "LEFT JOIN LATERAL (" +
    "  SELECT city.name AS city_name, country.iso_alpha2 AS country_code, country.name_en AS country_name " +
    "  FROM gia.organization_locations location " +
    "  LEFT JOIN gia.cities city ON city.id = location.city_id " +
    "  LEFT JOIN gia.countries country ON country.iso_alpha2 = city.country_code " +
    "  JOIN gia.evidence_records location_evidence ON location_evidence.id = location.evidence_record_id " +
    "  JOIN gia.data_sources location_source ON location_source.id = location_evidence.source_id " +
    "  WHERE location.organization_unit_id = organization.id AND location.is_public = true " +
    "    AND location.coordinates IS NOT NULL AND location.coordinate_precision <> 'unknown' " +
    "    AND location_evidence.rights_status = 'allowed' AND location_source.redistribution_status = 'allowed' " +
    "    AND (location_source.attribution_required = false OR NULLIF(trim(location_source.attribution_text), '') IS NOT NULL) " +
    "    AND EXISTS (SELECT 1 FROM gia.field_evidence location_field " +
    "      WHERE location_field.entity_kind = 'location' AND location_field.entity_id = location.id " +
    "      AND location_field.field_path = 'coordinates' AND location_field.evidence_record_id = location_evidence.id " +
    "      AND location_field.review_status = 'approved') " +
    "  ORDER BY location.is_primary DESC, location.created_at DESC LIMIT 1" +
    ") public_location ON true " +
    "WHERE " + whereSql +
    " ORDER BY lower(organization.display_name), organization.id " +
    "LIMIT $4 OFFSET $5",
    [...values, pagination.pageSize, pagination.offset],
  );

  const items = dataResult.rows.map((row) => ({
    id: row.id,
    displayName: row.display_name,
    slug: row.canonical_slug,
    unitType: row.unit_type,
    operatingStatus: row.operating_status,
    legalName: row.legal_name,
    foundedOn: row.founded_on,
    roles: row.roles,
    cityName: row.city_name,
    countryCode: row.country_code,
    countryName: row.country_name,
    lastVerifiedAt: row.last_verified_at?.toISOString() ?? null,
  }));

  return toDirectoryPage(items, Number(countResult.rows[0]?.total ?? 0), pagination.page, pagination.pageSize);
}

export async function listGames(
  filters: GameDirectoryFilters = {},
  executor: Queryable = getDatabasePool(),
): Promise<DirectoryPage<GameDirectoryItem>> {
  const pagination = normalizePagination(filters.page, filters.pageSize);
  const query = normalizeQuery(filters.query);
  const status = filters.status ?? null;
  const countryCode = filters.countryCode ?? null;
  const platformKey = filters.platformKey ?? null;

  const whereSql = [
    "($1::text IS NULL OR game.development_status = $1)",
    "AND ($2::varchar IS NULL OR EXISTS (",
    "  SELECT 1 FROM gia.game_releases country_release",
    "  JOIN gia.evidence_records country_evidence ON country_evidence.id = country_release.source_evidence_id",
    "  JOIN gia.data_sources country_source ON country_source.id = country_evidence.source_id",
    "  WHERE country_release.game_id = game.id AND country_release.region_country_code = $2",
    "    AND country_evidence.rights_status = 'allowed' AND country_source.redistribution_status = 'allowed'",
    "))",
    "AND ($3::text IS NULL OR EXISTS (",
    "  SELECT 1 FROM gia.game_releases platform_release",
    "  JOIN gia.platforms platform ON platform.id = platform_release.platform_id",
    "  JOIN gia.evidence_records platform_evidence ON platform_evidence.id = platform_release.source_evidence_id",
    "  JOIN gia.data_sources platform_source ON platform_source.id = platform_evidence.source_id",
    "  WHERE platform_release.game_id = game.id AND platform.platform_key = $3",
    "    AND platform_evidence.rights_status = 'allowed' AND platform_source.redistribution_status = 'allowed'",
    "))",
    "AND ($4::text IS NULL OR position(lower($4) in lower(game.canonical_title)) > 0",
    "  OR EXISTS (SELECT 1 FROM gia.game_aliases alias",
    "    JOIN gia.evidence_records alias_evidence ON alias_evidence.id = alias.source_evidence_id",
    "    JOIN gia.data_sources alias_source ON alias_source.id = alias_evidence.source_id",
    "    WHERE alias.game_id = game.id AND position(lower($4) in lower(alias.alias)) > 0",
    "      AND alias_evidence.rights_status = 'allowed' AND alias_source.redistribution_status = 'allowed'))",
  ].join("\n");
  const values = [status, countryCode, platformKey, query];

  const countResult = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.games game WHERE " + whereSql,
    values,
  );

  const dataResult = await executor.query<{
    id: string;
    canonical_title: string;
    canonical_slug: string | null;
    game_type: string;
    development_status: GameDevelopmentStatus;
    first_announced_on: string | null;
    developers: Array<{ id: string; name: string }>;
    publishers: Array<{ id: string; name: string }>;
    platforms: string[];
    first_release_date: string | null;
    next_release_date: string | null;
    last_verified_at: Date | null;
  }>(
    "SELECT game.id, game.canonical_title, game.canonical_slug, game.game_type, " +
    "game.development_status, game.first_announced_on, " +
    "COALESCE((SELECT jsonb_agg(jsonb_build_object('id', organization.id, 'name', organization.display_name) " +
    "  ORDER BY lower(organization.display_name)) " +
    "  FROM gia.game_organization_roles credit " +
    "  JOIN gia.evidence_records credit_evidence ON credit_evidence.id = credit.source_evidence_id " +
    "  JOIN gia.data_sources credit_source ON credit_source.id = credit_evidence.source_id " +
    "  JOIN gia.organization_units organization ON organization.id = credit.organization_unit_id " +
    "  WHERE credit.game_id = game.id AND credit.role IN ('developer', 'co_developer') " +
    "    AND credit_evidence.rights_status = 'allowed' AND credit_source.redistribution_status = 'allowed'), '[]'::jsonb) AS developers, " +
    "COALESCE((SELECT jsonb_agg(jsonb_build_object('id', organization.id, 'name', organization.display_name) " +
    "  ORDER BY lower(organization.display_name)) " +
    "  FROM gia.game_organization_roles credit " +
    "  JOIN gia.evidence_records credit_evidence ON credit_evidence.id = credit.source_evidence_id " +
    "  JOIN gia.data_sources credit_source ON credit_source.id = credit_evidence.source_id " +
    "  JOIN gia.organization_units organization ON organization.id = credit.organization_unit_id " +
    "  WHERE credit.game_id = game.id AND credit.role = 'publisher' " +
    "    AND credit_evidence.rights_status = 'allowed' AND credit_source.redistribution_status = 'allowed'), '[]'::jsonb) AS publishers, " +
    "ARRAY(SELECT DISTINCT platform.display_name " +
    "  FROM gia.game_releases release " +
    "  JOIN gia.platforms platform ON platform.id = release.platform_id " +
    "  JOIN gia.evidence_records release_evidence ON release_evidence.id = release.source_evidence_id " +
    "  JOIN gia.data_sources release_source ON release_source.id = release_evidence.source_id " +
    "  WHERE release.game_id = game.id AND release_evidence.rights_status = 'allowed' " +
    "    AND release_source.redistribution_status = 'allowed' ORDER BY platform.display_name) AS platforms, " +
    "(SELECT min(release.release_date) FROM gia.game_releases release " +
    "  JOIN gia.evidence_records release_evidence ON release_evidence.id = release.source_evidence_id " +
    "  JOIN gia.data_sources release_source ON release_source.id = release_evidence.source_id " +
    "  WHERE release.game_id = game.id AND release.release_status = 'released' " +
    "    AND release_evidence.rights_status = 'allowed' AND release_source.redistribution_status = 'allowed') AS first_release_date, " +
    "(SELECT min(release.release_date) FROM gia.game_releases release " +
    "  JOIN gia.evidence_records release_evidence ON release_evidence.id = release.source_evidence_id " +
    "  JOIN gia.data_sources release_source ON release_source.id = release_evidence.source_id " +
    "  WHERE release.game_id = game.id AND release.release_date >= CURRENT_DATE " +
    "    AND release.release_status IN ('announced', 'confirmed', 'delayed') " +
    "    AND release_evidence.rights_status = 'allowed' AND release_source.redistribution_status = 'allowed') AS next_release_date, " +
    "(SELECT max(field.reviewed_at) FROM gia.field_evidence field " +
    "  JOIN gia.evidence_records verified_evidence ON verified_evidence.id = field.evidence_record_id " +
    "  JOIN gia.data_sources verified_source ON verified_source.id = verified_evidence.source_id " +
    "  WHERE field.entity_kind = 'game' AND field.entity_id = game.id " +
    "    AND field.review_status = 'approved' AND verified_evidence.rights_status = 'allowed' " +
    "    AND verified_source.redistribution_status = 'allowed') AS last_verified_at " +
    "FROM gia.games game WHERE " + whereSql +
    " ORDER BY lower(game.canonical_title), game.id LIMIT $5 OFFSET $6",
    [...values, pagination.pageSize, pagination.offset],
  );

  const items = dataResult.rows.map((row) => ({
    id: row.id,
    title: row.canonical_title,
    slug: row.canonical_slug,
    gameType: row.game_type,
    developmentStatus: row.development_status,
    firstAnnouncedOn: row.first_announced_on,
    developers: row.developers ?? [],
    publishers: row.publishers ?? [],
    platforms: row.platforms ?? [],
    firstReleaseDate: row.first_release_date,
    nextReleaseDate: row.next_release_date,
    lastVerifiedAt: row.last_verified_at?.toISOString() ?? null,
  }));

  return toDirectoryPage(items, Number(countResult.rows[0]?.total ?? 0), pagination.page, pagination.pageSize);
}

export type MapLocationFilters = {
  role?: OrganizationDirectoryRole;
  countryCode?: string;
  query?: string;
  bounds?: {
    west: number;
    south: number;
    east: number;
    north: number;
  };
  limit?: number;
};

export type MapLocationItem = {
  id: string;
  organizationId: string;
  displayName: string;
  roles: string[];
  locationKind: string;
  coordinatePrecision: string;
  cityName: string | null;
  countryCode: string | null;
  countryName: string | null;
  longitude: number;
  latitude: number;
  sourceName: string;
  sourceAttribution: string | null;
  attributionRequired: boolean;
};

export async function listMapLocations(
  filters: MapLocationFilters = {},
  executor: Queryable = getDatabasePool(),
): Promise<{ items: MapLocationItem[]; truncated: boolean }> {
  const limit = Math.min(5000, Math.max(1, Math.trunc(filters.limit ?? 250)));
  const role = filters.role ?? null;
  const countryCode = filters.countryCode ?? null;
  const query = normalizeQuery(filters.query);
  const bounds = filters.bounds;

  const result = await executor.query<{
    id: string;
    organization_id: string;
    display_name: string;
    roles: string[];
    location_kind: string;
    coordinate_precision: string;
    city_name: string | null;
    country_code: string | null;
    country_name: string | null;
    longitude: number;
    latitude: number;
    source_name: string;
    source_attribution: string | null;
    attribution_required: boolean;
  }>(
    "SELECT location.id, organization.id AS organization_id, organization.display_name, " +
    "ARRAY(SELECT organization_role.role FROM gia.organization_roles organization_role " +
    "  WHERE organization_role.organization_unit_id = organization.id ORDER BY organization_role.role) AS roles, " +
    "location.location_kind, location.coordinate_precision, city.name AS city_name, " +
    "country.iso_alpha2 AS country_code, country.name_en AS country_name, " +
    "ST_X(location.coordinates::geometry) AS longitude, " +
    "ST_Y(location.coordinates::geometry) AS latitude, " +
    "source.display_name AS source_name, source.attribution_text AS source_attribution, " +
    "source.attribution_required " +
    "FROM gia.organization_locations location " +
    "JOIN gia.organization_units organization ON organization.id = location.organization_unit_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = location.evidence_record_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "LEFT JOIN gia.cities city ON city.id = location.city_id " +
    "LEFT JOIN gia.countries country ON country.iso_alpha2 = city.country_code " +
    "WHERE location.is_public = true " +
    "AND location.coordinates IS NOT NULL " +
    "AND location.coordinate_precision <> 'unknown' " +
    "AND evidence.rights_status = 'allowed' " +
    "AND source.redistribution_status = 'allowed' " +
    "AND (source.attribution_required = false OR NULLIF(trim(source.attribution_text), '') IS NOT NULL) " +
    "AND EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "  WHERE field.entity_kind = 'location' AND field.entity_id = location.id " +
    "    AND field.field_path = 'coordinates' AND field.evidence_record_id = evidence.id " +
    "    AND field.review_status = 'approved') " +
    "AND ($1::text IS NULL OR EXISTS (" +
    "  SELECT 1 FROM gia.organization_roles selected_role " +
    "  WHERE selected_role.organization_unit_id = organization.id AND selected_role.role = $1)) " +
    "AND ($2::varchar IS NULL OR city.country_code = $2) " +
    "AND ($3::text IS NULL OR position(lower($3) in lower(organization.display_name)) > 0) " +
    "AND ($4::double precision IS NULL OR ST_Intersects(" +
    "  location.coordinates, ST_MakeEnvelope($4, $5, $6, $7, 4326)::geography)) " +
    "ORDER BY lower(organization.display_name), location.id LIMIT $8",
    [
      role,
      countryCode,
      query,
      bounds?.west ?? null,
      bounds?.south ?? null,
      bounds?.east ?? null,
      bounds?.north ?? null,
      limit + 1,
    ],
  );

  const truncated = result.rows.length > limit;
  const items = result.rows.slice(0, limit).map((row) => ({
    id: row.id,
    organizationId: row.organization_id,
    displayName: row.display_name,
    roles: row.roles,
    locationKind: row.location_kind,
    coordinatePrecision: row.coordinate_precision,
    cityName: row.city_name,
    countryCode: row.country_code,
    countryName: row.country_name,
    longitude: Number(row.longitude),
    latitude: Number(row.latitude),
    sourceName: row.source_name,
    sourceAttribution: row.source_attribution,
    attributionRequired: row.attribution_required,
  }));

  return { items, truncated };
}



export type CountryDirectoryFilters = {
  query?: string;
  page?: number;
  pageSize?: number;
};

export type CountryDirectoryItem = {
  isoAlpha2: string;
  isoAlpha3: string;
  nameEn: string;
  regionName: string | null;
  subregionName: string | null;
  cityCount: number;
  publicLocationCount: number;
};

export type CityDirectoryFilters = {
  countryCode?: string;
  query?: string;
  page?: number;
  pageSize?: number;
};

export type CityDirectoryItem = {
  id: string;
  name: string;
  localName: string | null;
  countryCode: string;
  countryName: string;
  regionName: string | null;
  timezoneName: string | null;
  centroidPrecision: string;
  publicLocationCount: number;
};

export async function listCountries(
  filters: CountryDirectoryFilters = {},
  executor: Queryable = getDatabasePool(),
): Promise<DirectoryPage<CountryDirectoryItem>> {
  const pagination = normalizePagination(filters.page, filters.pageSize);
  const query = normalizeQuery(filters.query);
  const whereSql =
    "($1::text IS NULL OR position(lower($1) in lower(country.name_en)) > 0 " +
    "OR country.iso_alpha2 = upper($1) OR country.iso_alpha3 = upper($1))";
  const values = [query];

  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.countries country WHERE " + whereSql,
    values,
  );
  const result = await executor.query<{
    iso_alpha2: string;
    iso_alpha3: string;
    name_en: string;
    region_name: string | null;
    subregion_name: string | null;
    city_count: string;
    public_location_count: string;
  }>(
    "SELECT country.iso_alpha2, country.iso_alpha3, country.name_en, " +
    "country.region_name, country.subregion_name, " +
    "(SELECT count(*)::text FROM gia.cities city WHERE city.country_code = country.iso_alpha2) AS city_count, " +
    "(SELECT count(DISTINCT location.id)::text FROM gia.organization_locations location " +
    " JOIN gia.cities city ON city.id = location.city_id " +
    " JOIN gia.evidence_records evidence ON evidence.id = location.evidence_record_id " +
    " JOIN gia.data_sources source ON source.id = evidence.source_id " +
    " WHERE city.country_code = country.iso_alpha2 AND location.is_public = true " +
    " AND location.coordinates IS NOT NULL AND location.coordinate_precision <> 'unknown' " +
    " AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed' " +
    " AND (source.attribution_required = false OR NULLIF(trim(source.attribution_text), '') IS NOT NULL) " +
    " AND EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "   WHERE field.entity_kind = 'location' AND field.entity_id = location.id " +
    "   AND field.field_path = 'coordinates' AND field.evidence_record_id = evidence.id " +
    "   AND field.review_status = 'approved')) AS public_location_count " +
    "FROM gia.countries country WHERE " + whereSql +
    " ORDER BY lower(country.name_en), country.iso_alpha2 LIMIT $2 OFFSET $3",
    [...values, pagination.pageSize, pagination.offset],
  );
  const total = Number(count.rows[0]?.total ?? 0);
  return {
    items: result.rows.map((row) => ({
      isoAlpha2: row.iso_alpha2,
      isoAlpha3: row.iso_alpha3,
      nameEn: row.name_en,
      regionName: row.region_name,
      subregionName: row.subregion_name,
      cityCount: Number(row.city_count),
      publicLocationCount: Number(row.public_location_count),
    })),
    total,
    page: pagination.page,
    pageSize: pagination.pageSize,
    totalPages: Math.ceil(total / pagination.pageSize),
  };
}

export async function listCities(
  filters: CityDirectoryFilters = {},
  executor: Queryable = getDatabasePool(),
): Promise<DirectoryPage<CityDirectoryItem>> {
  const pagination = normalizePagination(filters.page, filters.pageSize);
  const query = normalizeQuery(filters.query);
  const countryCode = filters.countryCode?.trim().toUpperCase() ?? null;
  if (countryCode && !/^[A-Z]{2}$/.test(countryCode)) {
    throw new Error("Country code must be a two-letter ISO 3166-1 alpha-2 code");
  }
  const whereSql =
    "($1::varchar IS NULL OR city.country_code = $1) " +
    "AND ($2::text IS NULL OR position(lower($2) in lower(city.name)) > 0 " +
    "OR position(lower($2) in lower(coalesce(city.local_name, ''))) > 0 " +
    "OR position(lower($2) in lower(country.name_en)) > 0 " +
    "OR position(lower($2) in lower(coalesce(region.name, ''))) > 0)";
  const values = [countryCode, query];

  const count = await executor.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.cities city " +
    "JOIN gia.countries country ON country.iso_alpha2 = city.country_code " +
    "LEFT JOIN gia.admin_regions region ON region.id = city.admin_region_id " +
    "WHERE " + whereSql,
    values,
  );
  const result = await executor.query<{
    id: string;
    name: string;
    local_name: string | null;
    country_code: string;
    country_name: string;
    region_name: string | null;
    timezone_name: string | null;
    centroid_precision: string;
    public_location_count: string;
  }>(
    "SELECT city.id, city.name, city.local_name, city.country_code, country.name_en AS country_name, " +
    "region.name AS region_name, city.timezone_name, city.centroid_precision, " +
    "count(DISTINCT location.id)::text AS public_location_count " +
    "FROM gia.cities city " +
    "JOIN gia.countries country ON country.iso_alpha2 = city.country_code " +
    "LEFT JOIN gia.admin_regions region ON region.id = city.admin_region_id " +
    "LEFT JOIN gia.organization_locations location ON location.city_id = city.id " +
    " AND location.is_public = true AND location.coordinates IS NOT NULL " +
    " AND location.coordinate_precision <> 'unknown' " +
    " AND EXISTS (SELECT 1 FROM gia.evidence_records evidence " +
    "   JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "   JOIN gia.field_evidence field ON field.evidence_record_id = evidence.id " +
    "   WHERE evidence.id = location.evidence_record_id AND evidence.rights_status = 'allowed' " +
    "   AND source.redistribution_status = 'allowed' " +
    "   AND (source.attribution_required = false OR NULLIF(trim(source.attribution_text), '') IS NOT NULL) " +
    "   AND field.entity_kind = 'location' AND field.entity_id = location.id " +
    "   AND field.field_path = 'coordinates' AND field.review_status = 'approved') " +
    "WHERE " + whereSql + " " +
    "GROUP BY city.id, city.name, city.local_name, city.country_code, country.name_en, region.name, city.timezone_name, city.centroid_precision " +
    "ORDER BY lower(city.name), city.country_code, city.id LIMIT $3 OFFSET $4",
    [...values, pagination.pageSize, pagination.offset],
  );
  const total = Number(count.rows[0]?.total ?? 0);
  return {
    items: result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      localName: row.local_name,
      countryCode: row.country_code,
      countryName: row.country_name,
      regionName: row.region_name,
      timezoneName: row.timezone_name,
      centroidPrecision: row.centroid_precision,
      publicLocationCount: Number(row.public_location_count),
    })),
    total,
    page: pagination.page,
    pageSize: pagination.pageSize,
    totalPages: Math.ceil(total / pagination.pageSize),
  };
}
