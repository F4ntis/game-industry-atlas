-- 001_core.sql
-- Core identity, source provenance, geography and game catalogue.
-- Data is intentionally not seeded: every public record must enter through a reviewed source.

CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA public;
CREATE SCHEMA IF NOT EXISTS gia;

CREATE TABLE gia.countries (
  iso_alpha2 varchar(2) PRIMARY KEY CHECK (iso_alpha2 ~ '^[A-Z]{2}$'),
  iso_alpha3 varchar(3) NOT NULL UNIQUE CHECK (iso_alpha3 ~ '^[A-Z]{3}$'),
  name_en text NOT NULL CHECK (length(trim(name_en)) > 0),
  region_name text,
  subregion_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE gia.admin_regions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code varchar(2) NOT NULL REFERENCES gia.countries(iso_alpha2),
  parent_region_id uuid,
  region_code text,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  region_type text NOT NULL DEFAULT 'administrative'
    CHECK (region_type IN ('administrative', 'federal_state', 'province', 'county', 'district', 'territory', 'other')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, country_code),
  FOREIGN KEY (parent_region_id, country_code)
    REFERENCES gia.admin_regions(id, country_code)
    DEFERRABLE INITIALLY DEFERRED,
  CHECK (parent_region_id IS NULL OR parent_region_id <> id)
);
CREATE UNIQUE INDEX admin_regions_country_code_uq
  ON gia.admin_regions(country_code, region_code)
  WHERE region_code IS NOT NULL;
CREATE INDEX admin_regions_country_name_idx
  ON gia.admin_regions(country_code, lower(name));

CREATE TABLE gia.cities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code varchar(2) NOT NULL REFERENCES gia.countries(iso_alpha2),
  admin_region_id uuid,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  local_name text,
  timezone_name text,
  centroid geography(Point, 4326),
  centroid_precision text NOT NULL DEFAULT 'unknown'
    CHECK (centroid_precision IN ('building', 'neighbourhood', 'city', 'approximate', 'unknown')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (admin_region_id, country_code)
    REFERENCES gia.admin_regions(id, country_code)
);
CREATE UNIQUE INDEX cities_natural_key_uq
  ON gia.cities(country_code, coalesce(admin_region_id::text, ''), lower(name));
CREATE INDEX cities_centroid_gix ON gia.cities USING gist(centroid);

CREATE TABLE gia.data_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key text NOT NULL UNIQUE CHECK (source_key ~ '^[a-z0-9][a-z0-9._-]{1,79}$'),
  display_name text NOT NULL CHECK (length(trim(display_name)) > 0),
  source_category text NOT NULL
    CHECK (source_category IN ('official_api', 'official_website', 'public_register', 'licensed_feed', 'community', 'manual', 'other')),
  base_url text,
  terms_url text,
  license_name text,
  license_url text,
  access_model text NOT NULL
    CHECK (access_model IN ('open_api', 'public_page', 'manual_review', 'partner_api', 'licensed_feed', 'other')),
  redistribution_status text NOT NULL DEFAULT 'unknown'
    CHECK (redistribution_status IN ('allowed', 'conditional', 'prohibited', 'unknown')),
  raw_retention_mode text NOT NULL DEFAULT 'none'
    CHECK (raw_retention_mode IN ('none', 'hash_only', 'metadata_only', 'contractual')),
  attribution_required boolean NOT NULL DEFAULT false,
  attribution_text text,
  rate_limit_per_minute integer CHECK (rate_limit_per_minute IS NULL OR rate_limit_per_minute > 0),
  policy_reviewed_at timestamptz,
  enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (terms_url IS NULL OR terms_url ~ '^https?://'),
  CHECK (license_url IS NULL OR license_url ~ '^https?://'),
  CHECK (base_url IS NULL OR base_url ~ '^https?://')
);
CREATE INDEX data_sources_enabled_idx ON gia.data_sources(enabled, source_category);

CREATE TABLE gia.data_ingestion_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES gia.data_sources(id),
  connector_key text NOT NULL,
  run_kind text NOT NULL DEFAULT 'incremental'
    CHECK (run_kind IN ('initial', 'incremental', 'reconciliation', 'manual', 'backfill')),
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'succeeded', 'partial', 'failed', 'cancelled')),
  cursor_before jsonb,
  cursor_after jsonb,
  pages_read integer NOT NULL DEFAULT 0 CHECK (pages_read >= 0),
  records_seen integer NOT NULL DEFAULT 0 CHECK (records_seen >= 0),
  records_created integer NOT NULL DEFAULT 0 CHECK (records_created >= 0),
  records_updated integer NOT NULL DEFAULT 0 CHECK (records_updated >= 0),
  records_skipped integer NOT NULL DEFAULT 0 CHECK (records_skipped >= 0),
  records_failed integer NOT NULL DEFAULT 0 CHECK (records_failed >= 0),
  safe_error_code text,
  safe_error_message text CHECK (safe_error_message IS NULL OR length(safe_error_message) <= 2000),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (finished_at IS NULL OR started_at IS NULL OR finished_at >= started_at)
);
CREATE INDEX data_ingestion_runs_source_recent_idx
  ON gia.data_ingestion_runs(source_id, created_at DESC);
CREATE INDEX data_ingestion_runs_status_idx
  ON gia.data_ingestion_runs(status, created_at DESC);

CREATE TABLE gia.evidence_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES gia.data_sources(id),
  evidence_url text NOT NULL CHECK (evidence_url ~ '^https?://'),
  source_external_id text,
  evidence_kind text NOT NULL
    CHECK (evidence_kind IN ('official_api', 'official_page', 'regulatory_filing', 'archived_record', 'reputable_secondary', 'manual_review', 'other')),
  rights_status text NOT NULL DEFAULT 'unknown'
    CHECK (rights_status IN ('allowed', 'conditional', 'prohibited', 'unknown')),
  source_published_at timestamptz,
  event_date date,
  observed_at timestamptz NOT NULL DEFAULT now(),
  payload_sha256 char(64) CHECK (payload_sha256 IS NULL OR payload_sha256 ~ '^[a-f0-9]{64}$'),
  factual_note text CHECK (factual_note IS NULL OR length(factual_note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX evidence_records_source_recent_idx
  ON gia.evidence_records(source_id, observed_at DESC);
CREATE INDEX evidence_records_url_idx ON gia.evidence_records(evidence_url);

CREATE TABLE gia.field_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_kind text NOT NULL
    CHECK (entity_kind IN ('legal_entity', 'organization_unit', 'location', 'game', 'game_release', 'storefront', 'award_program', 'listed_security', 'financial_observation', 'news_item')),
  entity_id uuid NOT NULL,
  field_path text NOT NULL CHECK (length(field_path) BETWEEN 1 AND 200),
  evidence_record_id uuid NOT NULL REFERENCES gia.evidence_records(id),
  confidence numeric(4,3) CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
  review_status text NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'approved', 'rejected', 'needs_review')),
  valid_from timestamptz,
  valid_until timestamptz,
  reviewed_at timestamptz,
  review_note text CHECK (review_note IS NULL OR length(review_note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from)
);
CREATE INDEX field_evidence_entity_idx
  ON gia.field_evidence(entity_kind, entity_id, field_path);
CREATE INDEX field_evidence_review_idx
  ON gia.field_evidence(review_status, created_at);

CREATE TABLE gia.external_identifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_kind text NOT NULL
    CHECK (entity_kind IN ('legal_entity', 'organization_unit', 'game', 'game_release', 'platform', 'storefront', 'award_program', 'listed_security')),
  entity_id uuid NOT NULL,
  namespace text NOT NULL CHECK (length(trim(namespace)) BETWEEN 1 AND 100),
  external_id text NOT NULL CHECK (length(trim(external_id)) BETWEEN 1 AND 300),
  source_id uuid REFERENCES gia.data_sources(id),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(namespace, external_id)
);
CREATE INDEX external_identifiers_entity_idx
  ON gia.external_identifiers(entity_kind, entity_id);

CREATE TABLE gia.legal_entities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name text NOT NULL CHECK (length(trim(legal_name)) > 0),
  trading_name text,
  jurisdiction_country_code varchar(2) REFERENCES gia.countries(iso_alpha2),
  registry_identifier text,
  entity_type text NOT NULL DEFAULT 'unknown'
    CHECK (entity_type IN ('corporation', 'limited_company', 'public_company', 'partnership', 'non_profit', 'sole_proprietorship', 'government', 'other', 'unknown')),
  operating_status text NOT NULL DEFAULT 'unknown'
    CHECK (operating_status IN ('active', 'inactive', 'dissolved', 'merged', 'unknown')),
  founded_on date,
  dissolved_on date,
  website_url text CHECK (website_url IS NULL OR website_url ~ '^https?://'),
  description text CHECK (description IS NULL OR length(description) <= 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (dissolved_on IS NULL OR founded_on IS NULL OR dissolved_on >= founded_on)
);
CREATE UNIQUE INDEX legal_entities_registry_identifier_uq
  ON gia.legal_entities(jurisdiction_country_code, registry_identifier)
  WHERE registry_identifier IS NOT NULL;
CREATE INDEX legal_entities_name_idx ON gia.legal_entities(lower(legal_name));

CREATE TABLE gia.organization_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_entity_id uuid REFERENCES gia.legal_entities(id),
  parent_organization_unit_id uuid REFERENCES gia.organization_units(id),
  display_name text NOT NULL CHECK (length(trim(display_name)) > 0),
  canonical_slug text UNIQUE CHECK (canonical_slug IS NULL OR canonical_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  unit_type text NOT NULL DEFAULT 'studio'
    CHECK (unit_type IN ('studio', 'publisher_label', 'division', 'brand', 'subsidiary', 'team', 'co_development_team', 'other')),
  operating_status text NOT NULL DEFAULT 'unknown'
    CHECK (operating_status IN ('active', 'inactive', 'closed', 'acquired', 'merged', 'unknown')),
  founded_on date,
  closed_on date,
  website_url text CHECK (website_url IS NULL OR website_url ~ '^https?://'),
  description text CHECK (description IS NULL OR length(description) <= 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (parent_organization_unit_id IS NULL OR parent_organization_unit_id <> id),
  CHECK (closed_on IS NULL OR founded_on IS NULL OR closed_on >= founded_on)
);
CREATE INDEX organization_units_name_idx ON gia.organization_units(lower(display_name));
CREATE INDEX organization_units_legal_entity_idx ON gia.organization_units(legal_entity_id);
CREATE INDEX organization_units_parent_idx ON gia.organization_units(parent_organization_unit_id);

CREATE TABLE gia.organization_roles (
  organization_unit_id uuid NOT NULL REFERENCES gia.organization_units(id) ON DELETE CASCADE,
  role text NOT NULL
    CHECK (role IN ('developer', 'publisher', 'co_developer', 'porting_partner', 'distributor', 'platform_owner', 'outsourcing_partner', 'other')),
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_unit_id, role)
);
CREATE INDEX organization_roles_role_idx ON gia.organization_roles(role, organization_unit_id);

CREATE TABLE gia.organization_relationships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_organization_unit_id uuid NOT NULL REFERENCES gia.organization_units(id),
  to_organization_unit_id uuid NOT NULL REFERENCES gia.organization_units(id),
  relationship_type text NOT NULL
    CHECK (relationship_type IN ('owns', 'owned_by', 'subsidiary_of', 'acquired', 'merged_into', 'co_develops', 'publishes_for', 'distributes_for', 'formerly_known_as', 'other')),
  valid_from date,
  valid_until date,
  date_precision text NOT NULL DEFAULT 'unknown'
    CHECK (date_precision IN ('day', 'month', 'year', 'approximate', 'unknown')),
  evidence_record_id uuid REFERENCES gia.evidence_records(id),
  notes text CHECK (notes IS NULL OR length(notes) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_organization_unit_id <> to_organization_unit_id),
  CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from)
);
CREATE INDEX organization_relationships_from_idx ON gia.organization_relationships(from_organization_unit_id, relationship_type);
CREATE INDEX organization_relationships_to_idx ON gia.organization_relationships(to_organization_unit_id, relationship_type);

CREATE TABLE gia.organization_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_unit_id uuid NOT NULL REFERENCES gia.organization_units(id) ON DELETE CASCADE,
  city_id uuid REFERENCES gia.cities(id),
  location_name text,
  address_line text,
  postal_code text,
  location_kind text NOT NULL DEFAULT 'office'
    CHECK (location_kind IN ('headquarters', 'studio', 'office', 'registered_office', 'branch', 'remote_hub', 'former_office', 'other')),
  coordinates geography(Point, 4326),
  coordinate_precision text NOT NULL DEFAULT 'unknown'
    CHECK (coordinate_precision IN ('building', 'street', 'neighbourhood', 'city', 'approximate', 'unknown')),
  is_public boolean NOT NULL DEFAULT false,
  is_primary boolean NOT NULL DEFAULT false,
  valid_from date,
  valid_until date,
  evidence_record_id uuid REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from),
  CHECK (is_public = false OR coordinate_precision <> 'unknown' OR coordinates IS NULL)
);
CREATE INDEX organization_locations_org_idx ON gia.organization_locations(organization_unit_id);
CREATE INDEX organization_locations_city_idx ON gia.organization_locations(city_id);
CREATE INDEX organization_locations_coordinates_gix
  ON gia.organization_locations USING gist(coordinates)
  WHERE coordinates IS NOT NULL;

CREATE TABLE gia.games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_title text NOT NULL CHECK (length(trim(canonical_title)) > 0),
  canonical_slug text UNIQUE CHECK (canonical_slug IS NULL OR canonical_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  game_type text NOT NULL DEFAULT 'video_game'
    CHECK (game_type IN ('video_game', 'expansion', 'dlc', 'remake', 'remaster', 'demo', 'other')),
  development_status text NOT NULL DEFAULT 'unknown'
    CHECK (development_status IN ('rumoured', 'announced', 'in_development', 'early_access', 'released', 'cancelled', 'unknown')),
  first_announced_on date,
  announcement_date_precision text NOT NULL DEFAULT 'unknown'
    CHECK (announcement_date_precision IN ('day', 'month', 'year', 'approximate', 'unknown')),
  description text CHECK (description IS NULL OR length(description) <= 6000),
  official_website_url text CHECK (official_website_url IS NULL OR official_website_url ~ '^https?://'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX games_title_idx ON gia.games(lower(canonical_title));
CREATE INDEX games_status_idx ON gia.games(development_status, first_announced_on);

CREATE TABLE gia.game_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES gia.games(id) ON DELETE CASCADE,
  alias text NOT NULL CHECK (length(trim(alias)) > 0),
  language_tag text,
  alias_kind text NOT NULL DEFAULT 'alternate_title'
    CHECK (alias_kind IN ('alternate_title', 'working_title', 'regional_title', 'abbreviation', 'former_title', 'other')),
  source_evidence_id uuid REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(game_id, alias, language_tag)
);
CREATE INDEX game_aliases_alias_idx ON gia.game_aliases(lower(alias));

CREATE TABLE gia.platforms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_key text NOT NULL UNIQUE CHECK (platform_key ~ '^[a-z0-9][a-z0-9._-]{1,79}$'),
  display_name text NOT NULL CHECK (length(trim(display_name)) > 0),
  platform_family text NOT NULL
    CHECK (platform_family IN ('pc', 'console', 'handheld', 'mobile', 'cloud', 'vr', 'other')),
  manufacturer text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE gia.game_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES gia.games(id) ON DELETE CASCADE,
  platform_id uuid NOT NULL REFERENCES gia.platforms(id),
  region_country_code varchar(2) REFERENCES gia.countries(iso_alpha2),
  release_date date,
  date_precision text NOT NULL DEFAULT 'unknown'
    CHECK (date_precision IN ('day', 'month', 'year', 'approximate', 'unknown')),
  release_status text NOT NULL DEFAULT 'announced'
    CHECK (release_status IN ('announced', 'confirmed', 'early_access', 'released', 'delayed', 'cancelled', 'unknown')),
  edition_name text,
  version_label text,
  source_evidence_id uuid REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((release_date IS NULL AND date_precision = 'unknown') OR release_date IS NOT NULL)
);
CREATE UNIQUE INDEX game_releases_natural_key_uq
  ON gia.game_releases(game_id, platform_id, coalesce(region_country_code, ''), coalesce(release_date, DATE '0001-01-01'), coalesce(edition_name, ''));
CREATE INDEX game_releases_date_idx ON gia.game_releases(release_date, release_status);

CREATE TABLE gia.game_organization_roles (
  game_id uuid NOT NULL REFERENCES gia.games(id) ON DELETE CASCADE,
  organization_unit_id uuid NOT NULL REFERENCES gia.organization_units(id),
  role text NOT NULL
    CHECK (role IN ('developer', 'publisher', 'co_developer', 'porting_partner', 'distributor', 'support_studio', 'other')),
  valid_from date,
  valid_until date,
  source_evidence_id uuid REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (game_id, organization_unit_id, role),
  CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from)
);
CREATE INDEX game_organization_roles_org_idx
  ON gia.game_organization_roles(organization_unit_id, role);

CREATE TABLE gia.genres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  genre_key text NOT NULL UNIQUE CHECK (genre_key ~ '^[a-z0-9][a-z0-9._-]{1,79}$'),
  display_name text NOT NULL UNIQUE
);

CREATE TABLE gia.game_genres (
  game_id uuid NOT NULL REFERENCES gia.games(id) ON DELETE CASCADE,
  genre_id uuid NOT NULL REFERENCES gia.genres(id),
  source_evidence_id uuid REFERENCES gia.evidence_records(id),
  PRIMARY KEY (game_id, genre_id)
);
