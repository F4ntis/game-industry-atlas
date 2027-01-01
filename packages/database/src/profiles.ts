import { getDatabasePool } from "./index.ts";
import type { Pool } from "pg";

type Queryable = Pick<Pool, "query">;

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function safeUrl(value: string | null): string | null {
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

function dateOnly(value: Date | string | null): string | null {
  if (value === null) return null;
  if (typeof value === "string") {
    return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
  }
  return value instanceof Date && !Number.isNaN(value.getTime())
    ? value.toISOString().slice(0, 10)
    : null;
}

function timestamp(value: Date | null): string | null {
  return value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString() : null;
}

export type ProfileSource = {
  sourceName: string;
  evidenceUrl: string;
  attributionText?: string | null;
};

export type OrganizationPublicLocation = {
  locationKind: string;
  cityName: string | null;
  countryName: string | null;
  countryCode: string | null;
  coordinatePrecision: string;
  isPrimary: boolean;
  source: ProfileSource;
};

export type OrganizationGameCredit = {
  gameId: string;
  gameTitle: string;
  gameSlug: string | null;
  role: string;
  validFrom: string | null;
  validUntil: string | null;
  source: ProfileSource;
};

export type OrganizationRelationship = {
  organizationId: string;
  organizationName: string;
  organizationSlug: string | null;
  relationshipType: string;
  direction: "outgoing" | "incoming";
  validFrom: string | null;
  validUntil: string | null;
  source: ProfileSource;
};

export type OrganizationProfile = {
  id: string;
  slug: string | null;
  displayName: string;
  unitType: string;
  operatingStatus: string;
  foundedOn: string | null;
  closedOn: string | null;
  description: string | null;
  websiteUrl: string | null;
  legalName: string | null;
  legalEntityType: string | null;
  legalEntityStatus: string | null;
  jurisdictionCountry: string | null;
  parentOrganization: { id: string; name: string; slug: string | null; source: ProfileSource } | null;
  roles: string[];
  lastVerifiedAt: string | null;
  locations: OrganizationPublicLocation[];
  gameCredits: OrganizationGameCredit[];
  relationships: OrganizationRelationship[];
};

export type GameReleaseProfileItem = {
  platformName: string;
  platformFamily: string;
  countryName: string | null;
  releaseDate: string | null;
  datePrecision: string;
  releaseStatus: string;
  editionName: string | null;
  versionLabel: string | null;
  source: ProfileSource;
};

export type GameCreditProfileItem = {
  organizationId: string;
  organizationName: string;
  organizationSlug: string | null;
  role: string;
  validFrom: string | null;
  validUntil: string | null;
  source: ProfileSource;
};

export type GameFranchiseProfileItem = {
  franchiseId: string;
  franchiseName: string;
  franchiseSlug: string;
  franchiseKind: string;
  relationKind: string;
  sequenceOrder: number | null;
  source: ProfileSource;
};

export type GameLineageProfileItem = {
  relationId: string;
  relatedGameId: string;
  relatedGameSlug: string | null;
  relatedGameTitle: string;
  relationKind: string;
  direction: "outgoing" | "incoming";
  source: ProfileSource;
};

export type GameProfile = {
  id: string;
  slug: string | null;
  title: string;
  gameType: string;
  developmentStatus: string;
  firstAnnouncedOn: string | null;
  announcementDatePrecision: string;
  description: string | null;
  officialWebsiteUrl: string | null;
  identityVerifiedAt: string | null;
  aliases: Array<{ alias: string; languageTag: string | null; aliasKind: string; source: ProfileSource }>;
  genres: Array<{ name: string; source: ProfileSource }>;
  developersAndPublishers: GameCreditProfileItem[];
  releases: GameReleaseProfileItem[];
  franchises: GameFranchiseProfileItem[];
  lineage: GameLineageProfileItem[];
};

async function loadOrganizationLocations(
  organizationId: string,
  executor: Queryable,
): Promise<OrganizationPublicLocation[]> {
  const result = await executor.query<{
    location_kind: string;
    city_name: string | null;
    country_name: string | null;
    country_code: string | null;
    coordinate_precision: string;
    is_primary: boolean;
    source_name: string;
    evidence_url: string;
  }>(
    "SELECT location.location_kind, city.name AS city_name, country.name_en AS country_name, " +
    "country.iso_alpha2 AS country_code, location.coordinate_precision, location.is_primary, " +
    "source.display_name AS source_name, evidence.evidence_url " +
    "FROM gia.organization_locations location " +
    "JOIN gia.evidence_records evidence ON evidence.id = location.evidence_record_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "LEFT JOIN gia.cities city ON city.id = location.city_id " +
    "LEFT JOIN gia.countries country ON country.iso_alpha2 = city.country_code " +
    "WHERE location.organization_unit_id = $1::uuid AND location.is_public = true " +
    "AND location.coordinates IS NOT NULL AND location.coordinate_precision <> 'unknown' " +
    "AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed' " +
    "AND (source.attribution_required = false OR NULLIF(trim(source.attribution_text), '') IS NOT NULL) " +
    "AND EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "  WHERE field.entity_kind = 'location' AND field.entity_id = location.id " +
    "  AND field.field_path = 'coordinates' AND field.evidence_record_id = evidence.id " +
    "  AND field.review_status = 'approved') " +
    "ORDER BY location.is_primary DESC, lower(coalesce(city.name, '')), location.id LIMIT 30",
    [organizationId],
  );
  return result.rows.map((row) => ({
    locationKind: row.location_kind,
    cityName: row.city_name,
    countryName: row.country_name,
    countryCode: row.country_code,
    coordinatePrecision: row.coordinate_precision,
    isPrimary: row.is_primary,
    source: { sourceName: row.source_name, evidenceUrl: safeUrl(row.evidence_url) ?? row.evidence_url },
  }));
}

async function loadOrganizationCredits(
  organizationId: string,
  executor: Queryable,
): Promise<OrganizationGameCredit[]> {
  const result = await executor.query<{
    game_id: string;
    game_title: string;
    game_slug: string | null;
    role: string;
    valid_from: Date | string | null;
    valid_until: Date | string | null;
    source_name: string;
    evidence_url: string;
  }>(
    "SELECT game.id AS game_id, game.canonical_title AS game_title, game.canonical_slug AS game_slug, " +
    "credit.role, credit.valid_from, credit.valid_until, source.display_name AS source_name, evidence.evidence_url " +
    "FROM gia.game_organization_roles credit " +
    "JOIN gia.games game ON game.id = credit.game_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = credit.source_evidence_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE credit.organization_unit_id = $1::uuid AND evidence.rights_status = 'allowed' " +
    "AND source.redistribution_status = 'allowed' " +
    "ORDER BY lower(game.canonical_title), credit.role LIMIT 100",
    [organizationId],
  );
  return result.rows.map((row) => ({
    gameId: row.game_id,
    gameTitle: row.game_title,
    gameSlug: row.game_slug,
    role: row.role,
    validFrom: dateOnly(row.valid_from),
    validUntil: dateOnly(row.valid_until),
    source: { sourceName: row.source_name, evidenceUrl: safeUrl(row.evidence_url) ?? row.evidence_url },
  }));
}

async function loadOrganizationRelationships(
  organizationId: string,
  executor: Queryable,
): Promise<OrganizationRelationship[]> {
  const result = await executor.query<{
    organization_id: string;
    organization_name: string;
    organization_slug: string | null;
    relationship_type: string;
    direction: "outgoing" | "incoming";
    valid_from: Date | string | null;
    valid_until: Date | string | null;
    source_name: string;
    evidence_url: string;
  }>(
    "SELECT partner.id AS organization_id, partner.display_name AS organization_name, " +
    "partner.canonical_slug AS organization_slug, relationship.relationship_type, " +
    "CASE WHEN relationship.from_organization_unit_id = $1::uuid THEN 'outgoing' ELSE 'incoming' END AS direction, " +
    "relationship.valid_from, relationship.valid_until, source.display_name AS source_name, evidence.evidence_url " +
    "FROM gia.organization_relationships relationship " +
    "JOIN gia.organization_units partner ON partner.id = CASE " +
    "  WHEN relationship.from_organization_unit_id = $1::uuid THEN relationship.to_organization_unit_id " +
    "  ELSE relationship.from_organization_unit_id END " +
    "JOIN gia.evidence_records evidence ON evidence.id = relationship.evidence_record_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE (relationship.from_organization_unit_id = $1::uuid OR relationship.to_organization_unit_id = $1::uuid) " +
    "AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed' " +
    "ORDER BY lower(partner.display_name), relationship.relationship_type LIMIT 100",
    [organizationId],
  );
  return result.rows.map((row) => ({
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationSlug: row.organization_slug,
    relationshipType: row.relationship_type,
    direction: row.direction,
    validFrom: dateOnly(row.valid_from),
    validUntil: dateOnly(row.valid_until),
    source: { sourceName: row.source_name, evidenceUrl: safeUrl(row.evidence_url) ?? row.evidence_url },
  }));
}

export async function getOrganizationProfile(
  identifier: string,
  requiredRole?: "developer" | "publisher",
  executor: Queryable = getDatabasePool(),
): Promise<OrganizationProfile | null> {
  const key = identifier.trim().slice(0, 200);
  if (!key) return null;
  const id = validUuid(key) ? key : null;
  const role = requiredRole ?? null;
  const result = await executor.query<{
    id: string;
    canonical_slug: string | null;
    display_name: string;
    unit_type: string;
    operating_status: string;
    founded_on: Date | string | null;
    closed_on: Date | string | null;
    description: string | null;
    website_url: string | null;
    legal_name: string | null;
    legal_entity_type: string | null;
    legal_entity_status: string | null;
    jurisdiction_country: string | null;
    parent_id: string | null;
    parent_name: string | null;
    parent_slug: string | null;
    parent_source_name: string | null;
    parent_evidence_url: string | null;
    parent_attribution_text: string | null;
    roles: string[];
    last_verified_at: Date | null;
  }>(
    "SELECT organization.id, organization.canonical_slug, organization.display_name, " +
    "organization.unit_type, organization.operating_status, " +
    "CASE WHEN EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "  JOIN gia.evidence_records evidence ON evidence.id = field.evidence_record_id " +
    "  JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "  WHERE field.entity_kind = 'organization_unit' AND field.entity_id = organization.id " +
    "  AND field.field_path = 'founded_on' AND field.review_status = 'approved' " +
    "  AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed') " +
    "THEN organization.founded_on ELSE NULL END AS founded_on, " +
    "CASE WHEN EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "  JOIN gia.evidence_records evidence ON evidence.id = field.evidence_record_id " +
    "  JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "  WHERE field.entity_kind = 'organization_unit' AND field.entity_id = organization.id " +
    "  AND field.field_path = 'closed_on' AND field.review_status = 'approved' " +
    "  AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed') " +
    "THEN organization.closed_on ELSE NULL END AS closed_on, " +
    "CASE WHEN EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "  JOIN gia.evidence_records evidence ON evidence.id = field.evidence_record_id " +
    "  JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "  WHERE field.entity_kind = 'organization_unit' AND field.entity_id = organization.id " +
    "  AND field.field_path = 'description' AND field.review_status = 'approved' " +
    "  AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed') " +
    "THEN organization.description ELSE NULL END AS description, " +
    "CASE WHEN EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "  JOIN gia.evidence_records evidence ON evidence.id = field.evidence_record_id " +
    "  JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "  WHERE field.entity_kind = 'organization_unit' AND field.entity_id = organization.id " +
    "  AND field.field_path = 'website_url' AND field.review_status = 'approved' " +
    "  AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed') " +
    "THEN organization.website_url ELSE NULL END AS website_url, " +
    "legal.legal_name, legal.entity_type AS legal_entity_type, legal.operating_status AS legal_entity_status, " +
    "country.name_en AS jurisdiction_country, parent.id AS parent_id, parent.display_name AS parent_name, " +
    "parent.canonical_slug AS parent_slug, parent_evidence.source_name AS parent_source_name, " +
    "parent_evidence.evidence_url AS parent_evidence_url, " +
    "parent_evidence.attribution_text AS parent_attribution_text, " +
    "ARRAY(SELECT organization_role.role FROM gia.organization_roles organization_role " +
    "  WHERE organization_role.organization_unit_id = organization.id ORDER BY organization_role.role) AS roles, " +
    "(SELECT max(field.reviewed_at) FROM gia.field_evidence field " +
    " JOIN gia.evidence_records evidence ON evidence.id = field.evidence_record_id " +
    " JOIN gia.data_sources source ON source.id = evidence.source_id " +
    " WHERE field.entity_kind = 'organization_unit' AND field.entity_id = organization.id " +
    " AND field.review_status = 'approved' AND evidence.rights_status = 'allowed' " +
    " AND source.redistribution_status = 'allowed') AS last_verified_at " +
    "FROM gia.organization_units organization " +
    "LEFT JOIN gia.legal_entities legal ON legal.id = organization.legal_entity_id " +
    "LEFT JOIN gia.countries country ON country.iso_alpha2 = legal.jurisdiction_country_code " +
    "LEFT JOIN LATERAL ( " +
    "  SELECT source.display_name AS source_name, evidence.evidence_url, source.attribution_text " +
    "  FROM gia.field_evidence field " +
    "  JOIN gia.evidence_records evidence ON evidence.id = field.evidence_record_id " +
    "  JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "  WHERE field.entity_kind = 'organization_unit' AND field.entity_id = organization.id " +
    "  AND field.field_path = 'parent_organization_unit_id' AND field.review_status = 'approved' " +
    "  AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed' " +
    "  AND (source.attribution_required = false OR NULLIF(trim(source.attribution_text), '') IS NOT NULL) " +
    "  ORDER BY field.reviewed_at DESC NULLS LAST, field.created_at DESC, field.id DESC LIMIT 1 " +
    ") parent_evidence ON true " +
    "LEFT JOIN gia.organization_units parent ON parent.id = organization.parent_organization_unit_id " +
    "AND parent_evidence.evidence_url IS NOT NULL " +
    "WHERE (organization.canonical_slug = $1 OR ($2::uuid IS NOT NULL AND organization.id = $2::uuid)) " +
    "AND ($3::text IS NULL OR EXISTS (SELECT 1 FROM gia.organization_roles required_role " +
    " WHERE required_role.organization_unit_id = organization.id AND required_role.role = $3)) " +
    "LIMIT 1",
    [key, id, role],
  );
  const row = result.rows[0];
  if (!row) return null;

  const [locations, gameCredits, relationships] = await Promise.all([
    loadOrganizationLocations(row.id, executor),
    loadOrganizationCredits(row.id, executor),
    loadOrganizationRelationships(row.id, executor),
  ]);

  return {
    id: row.id,
    slug: row.canonical_slug,
    displayName: row.display_name,
    unitType: row.unit_type,
    operatingStatus: row.operating_status,
    foundedOn: dateOnly(row.founded_on),
    closedOn: dateOnly(row.closed_on),
    description: row.description,
    websiteUrl: safeUrl(row.website_url),
    legalName: row.legal_name,
    legalEntityType: row.legal_entity_type,
    legalEntityStatus: row.legal_entity_status,
    jurisdictionCountry: row.jurisdiction_country,
    parentOrganization: row.parent_id && row.parent_evidence_url
      ? {
          id: row.parent_id,
          name: row.parent_name ?? "Parent organization",
          slug: row.parent_slug,
          source: {
            sourceName: row.parent_source_name ?? "Source",
            evidenceUrl: safeUrl(row.parent_evidence_url) ?? row.parent_evidence_url,
            attributionText: row.parent_attribution_text,
          },
        }
      : null,
    roles: row.roles ?? [],
    lastVerifiedAt: timestamp(row.last_verified_at),
    locations,
    gameCredits,
    relationships,
  };
}

async function loadGameAliases(gameId: string, executor: Queryable) {
  const result = await executor.query<{
    alias: string;
    language_tag: string | null;
    alias_kind: string;
    source_name: string;
    evidence_url: string;
  }>(
    "SELECT alias.alias, alias.language_tag, alias.alias_kind, source.display_name AS source_name, evidence.evidence_url " +
    "FROM gia.game_aliases alias " +
    "JOIN gia.evidence_records evidence ON evidence.id = alias.source_evidence_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE alias.game_id = $1::uuid AND evidence.rights_status = 'allowed' " +
    "AND source.redistribution_status = 'allowed' " +
    "ORDER BY lower(alias.alias), alias.language_tag LIMIT 100",
    [gameId],
  );
  return result.rows.map((row) => ({
    alias: row.alias,
    languageTag: row.language_tag,
    aliasKind: row.alias_kind,
    source: { sourceName: row.source_name, evidenceUrl: safeUrl(row.evidence_url) ?? row.evidence_url },
  }));
}

async function loadGameGenres(gameId: string, executor: Queryable) {
  const result = await executor.query<{
    name: string;
    source_name: string;
    evidence_url: string;
  }>(
    "SELECT genre.display_name AS name, source.display_name AS source_name, evidence.evidence_url " +
    "FROM gia.game_genres game_genre " +
    "JOIN gia.genres genre ON genre.id = game_genre.genre_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = game_genre.source_evidence_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE game_genre.game_id = $1::uuid AND evidence.rights_status = 'allowed' " +
    "AND source.redistribution_status = 'allowed' ORDER BY lower(genre.display_name)",
    [gameId],
  );
  return result.rows.map((row) => ({
    name: row.name,
    source: { sourceName: row.source_name, evidenceUrl: safeUrl(row.evidence_url) ?? row.evidence_url },
  }));
}

async function loadGameCredits(gameId: string, executor: Queryable): Promise<GameCreditProfileItem[]> {
  const result = await executor.query<{
    organization_id: string;
    organization_name: string;
    organization_slug: string | null;
    role: string;
    valid_from: Date | string | null;
    valid_until: Date | string | null;
    source_name: string;
    evidence_url: string;
  }>(
    "SELECT organization.id AS organization_id, organization.display_name AS organization_name, " +
    "organization.canonical_slug AS organization_slug, credit.role, credit.valid_from, credit.valid_until, " +
    "source.display_name AS source_name, evidence.evidence_url " +
    "FROM gia.game_organization_roles credit " +
    "JOIN gia.organization_units organization ON organization.id = credit.organization_unit_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = credit.source_evidence_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE credit.game_id = $1::uuid AND evidence.rights_status = 'allowed' " +
    "AND source.redistribution_status = 'allowed' " +
    "ORDER BY CASE credit.role WHEN 'developer' THEN 0 WHEN 'co_developer' THEN 1 WHEN 'publisher' THEN 2 ELSE 3 END, lower(organization.display_name)",
    [gameId],
  );
  return result.rows.map((row) => ({
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationSlug: row.organization_slug,
    role: row.role,
    validFrom: dateOnly(row.valid_from),
    validUntil: dateOnly(row.valid_until),
    source: { sourceName: row.source_name, evidenceUrl: safeUrl(row.evidence_url) ?? row.evidence_url },
  }));
}

async function loadGameReleases(gameId: string, executor: Queryable): Promise<GameReleaseProfileItem[]> {
  const result = await executor.query<{
    platform_name: string;
    platform_family: string;
    country_name: string | null;
    release_date: Date | string | null;
    date_precision: string;
    release_status: string;
    edition_name: string | null;
    version_label: string | null;
    source_name: string;
    evidence_url: string;
  }>(
    "SELECT platform.display_name AS platform_name, platform.platform_family, country.name_en AS country_name, " +
    "release.release_date, release.date_precision, release.release_status, release.edition_name, release.version_label, " +
    "source.display_name AS source_name, evidence.evidence_url " +
    "FROM gia.game_releases release " +
    "JOIN gia.platforms platform ON platform.id = release.platform_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = release.source_evidence_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "LEFT JOIN gia.countries country ON country.iso_alpha2 = release.region_country_code " +
    "WHERE release.game_id = $1::uuid AND evidence.rights_status = 'allowed' " +
    "AND source.redistribution_status = 'allowed' " +
    "ORDER BY release.release_date ASC NULLS LAST, lower(platform.display_name), country.name_en LIMIT 100",
    [gameId],
  );
  return result.rows.map((row) => ({
    platformName: row.platform_name,
    platformFamily: row.platform_family,
    countryName: row.country_name,
    releaseDate: dateOnly(row.release_date),
    datePrecision: row.date_precision,
    releaseStatus: row.release_status,
    editionName: row.edition_name,
    versionLabel: row.version_label,
    source: { sourceName: row.source_name, evidenceUrl: safeUrl(row.evidence_url) ?? row.evidence_url },
  }));
}

async function loadGameFranchises(gameId: string, executor: Queryable): Promise<GameFranchiseProfileItem[]> {
  const result = await executor.query<{
    franchise_id: string;
    franchise_name: string;
    franchise_slug: string;
    franchise_kind: string;
    relation_kind: string;
    sequence_order: number | null;
    source_name: string;
    evidence_url: string;
  }>(
    "SELECT franchise.id AS franchise_id, franchise.canonical_name AS franchise_name, " +
    "franchise.franchise_key AS franchise_slug, franchise.franchise_kind, relation.relation_kind, " +
    "relation.sequence_order, source.display_name AS source_name, evidence.evidence_url " +
    "FROM gia.franchise_game_relations relation " +
    "JOIN gia.game_franchises franchise ON franchise.id = relation.franchise_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = relation.source_evidence_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "JOIN gia.evidence_records franchise_evidence ON franchise_evidence.id = franchise.source_evidence_id " +
    "JOIN gia.data_sources franchise_source ON franchise_source.id = franchise_evidence.source_id " +
    "WHERE relation.game_id = $1::uuid " +
    "AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed' " +
    "AND franchise_evidence.rights_status = 'allowed' AND franchise_source.redistribution_status = 'allowed' " +
    "ORDER BY franchise.canonical_name, relation.sequence_order NULLS LAST",
    [gameId],
  );
  return result.rows.map((row) => ({
    franchiseId: row.franchise_id,
    franchiseName: row.franchise_name,
    franchiseSlug: row.franchise_slug,
    franchiseKind: row.franchise_kind,
    relationKind: row.relation_kind,
    sequenceOrder: row.sequence_order,
    source: { sourceName: row.source_name, evidenceUrl: safeUrl(row.evidence_url) ?? row.evidence_url },
  }));
}


async function loadGameLineage(
  gameId: string,
  executor: Queryable,
): Promise<GameLineageProfileItem[]> {
  const result = await executor.query<{
    relation_id: string;
    related_game_id: string;
    related_game_slug: string | null;
    related_game_title: string;
    relation_kind: string;
    direction: "outgoing" | "incoming";
    source_name: string;
    evidence_url: string;
  }>(
    "SELECT relation.id AS relation_id, " +
    "CASE WHEN relation.source_game_id = $1::uuid THEN target_game.id ELSE source_game.id END AS related_game_id, " +
    "CASE WHEN relation.source_game_id = $1::uuid THEN target_game.canonical_slug ELSE source_game.canonical_slug END AS related_game_slug, " +
    "CASE WHEN relation.source_game_id = $1::uuid THEN target_game.canonical_title ELSE source_game.canonical_title END AS related_game_title, " +
    "relation.relation_kind, " +
    "CASE WHEN relation.source_game_id = $1::uuid THEN 'outgoing' ELSE 'incoming' END AS direction, " +
    "source.display_name AS source_name, evidence.evidence_url " +
    "FROM gia.game_lineage_relations relation " +
    "JOIN gia.games source_game ON source_game.id = relation.source_game_id " +
    "JOIN gia.games target_game ON target_game.id = relation.target_game_id " +
    "JOIN gia.evidence_records evidence ON evidence.id = relation.evidence_record_id " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE (relation.source_game_id = $1::uuid OR relation.target_game_id = $1::uuid) " +
    "AND relation.review_status = 'approved' " +
    "AND evidence.rights_status = 'allowed' " +
    "AND source.enabled = true " +
    "AND source.redistribution_status = 'allowed' " +
    "AND source.policy_reviewed_at IS NOT NULL " +
    "ORDER BY related_game_title, relation.relation_kind, relation.id",
    [gameId],
  );

  return result.rows.flatMap((row) => {
    const evidenceUrl = safeUrl(row.evidence_url);
    if (!evidenceUrl) return [];
    return [{
      relationId: row.relation_id,
      relatedGameId: row.related_game_id,
      relatedGameSlug: row.related_game_slug,
      relatedGameTitle: row.related_game_title,
      relationKind: row.relation_kind,
      direction: row.direction,
      source: {
        sourceName: row.source_name,
        evidenceUrl,
      },
    }];
  });
}

export async function getGameProfile(
  identifier: string,
  executor: Queryable = getDatabasePool(),
): Promise<GameProfile | null> {
  const key = identifier.trim().slice(0, 200);
  if (!key) return null;
  const id = validUuid(key) ? key : null;
  const result = await executor.query<{
    id: string;
    canonical_slug: string | null;
    canonical_title: string;
    game_type: string;
    development_status: string;
    first_announced_on: Date | string | null;
    announcement_date_precision: string;
    description: string | null;
    official_website_url: string | null;
    identity_verified_at: Date | null;
  }>(
    "SELECT game.id, game.canonical_slug, game.canonical_title, game.game_type, game.development_status, " +
    "CASE WHEN EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "  JOIN gia.evidence_records evidence ON evidence.id = field.evidence_record_id " +
    "  JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "  WHERE field.entity_kind = 'game' AND field.entity_id = game.id " +
    "  AND field.field_path = 'first_announced_on' AND field.review_status = 'approved' " +
    "  AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed') " +
    "THEN game.first_announced_on ELSE NULL END AS first_announced_on, " +
    "game.announcement_date_precision, " +
    "CASE WHEN EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "  JOIN gia.evidence_records evidence ON evidence.id = field.evidence_record_id " +
    "  JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "  WHERE field.entity_kind = 'game' AND field.entity_id = game.id " +
    "  AND field.field_path = 'description' AND field.review_status = 'approved' " +
    "  AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed') " +
    "THEN game.description ELSE NULL END AS description, " +
    "CASE WHEN EXISTS (SELECT 1 FROM gia.field_evidence field " +
    "  JOIN gia.evidence_records evidence ON evidence.id = field.evidence_record_id " +
    "  JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "  WHERE field.entity_kind = 'game' AND field.entity_id = game.id " +
    "  AND field.field_path = 'official_website_url' AND field.review_status = 'approved' " +
    "  AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed') " +
    "THEN game.official_website_url ELSE NULL END AS official_website_url, " +
    "(SELECT max(field.reviewed_at) FROM gia.field_evidence field " +
    " JOIN gia.evidence_records evidence ON evidence.id = field.evidence_record_id " +
    " JOIN gia.data_sources source ON source.id = evidence.source_id " +
    " WHERE field.entity_kind = 'game' AND field.entity_id = game.id " +
    " AND field.field_path = 'canonical_title' AND field.review_status = 'approved' " +
    " AND evidence.rights_status = 'allowed' AND source.redistribution_status = 'allowed') AS identity_verified_at " +
    "FROM gia.games game " +
    "WHERE (game.canonical_slug = $1 OR ($2::uuid IS NOT NULL AND game.id = $2::uuid)) LIMIT 1",
    [key, id],
  );
  const row = result.rows[0];
  if (!row) return null;

  const [aliases, genres, developersAndPublishers, releases, franchises, lineage] = await Promise.all([
    loadGameAliases(row.id, executor),
    loadGameGenres(row.id, executor),
    loadGameCredits(row.id, executor),
    loadGameReleases(row.id, executor),
    loadGameFranchises(row.id, executor),
    loadGameLineage(row.id, executor),
  ]);

  return {
    id: row.id,
    slug: row.canonical_slug,
    title: row.canonical_title,
    gameType: row.game_type,
    developmentStatus: row.development_status,
    firstAnnouncedOn: dateOnly(row.first_announced_on),
    announcementDatePrecision: row.announcement_date_precision,
    description: row.description,
    officialWebsiteUrl: safeUrl(row.official_website_url),
    identityVerifiedAt: timestamp(row.identity_verified_at),
    aliases,
    genres,
    developersAndPublishers,
    releases,
    franchises,
    lineage,
  };
}
