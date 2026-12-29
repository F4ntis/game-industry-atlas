-- 002_industry_intelligence.sql
-- Awards, storefront commercial terms, public-market observations, finance and editorial data.

CREATE TABLE gia.source_checkpoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES gia.data_sources(id) ON DELETE CASCADE,
  connector_key text NOT NULL CHECK (length(trim(connector_key)) BETWEEN 1 AND 120),
  cursor_state jsonb,
  last_attempted_at timestamptz,
  last_succeeded_at timestamptz,
  next_scheduled_at timestamptz,
  consecutive_failures integer NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  pause_reason text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, connector_key)
);
CREATE INDEX source_checkpoints_due_idx
  ON gia.source_checkpoints(next_scheduled_at)
  WHERE pause_reason IS NULL;

CREATE TABLE gia.entity_change_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_kind text NOT NULL
    CHECK (entity_kind IN ('legal_entity', 'organization_unit', 'organization_location', 'game', 'game_release', 'storefront', 'award_nomination', 'listed_security', 'financial_observation', 'news_item')),
  entity_id uuid NOT NULL,
  change_kind text NOT NULL
    CHECK (change_kind IN ('created', 'field_updated', 'relationship_added', 'relationship_removed', 'status_changed', 'merged', 'corrected', 'archived')),
  field_path text,
  old_value jsonb,
  new_value jsonb,
  source_evidence_id uuid REFERENCES gia.evidence_records(id),
  actor_kind text NOT NULL DEFAULT 'system'
    CHECK (actor_kind IN ('system', 'human', 'ai_assistant', 'importer')),
  actor_reference text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CHECK (field_path IS NULL OR length(field_path) <= 200)
);
CREATE INDEX entity_change_events_entity_idx
  ON gia.entity_change_events(entity_kind, entity_id, occurred_at DESC);
CREATE INDEX entity_change_events_recent_idx
  ON gia.entity_change_events(occurred_at DESC);

CREATE TABLE gia.award_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_key text NOT NULL UNIQUE CHECK (program_key ~ '^[a-z0-9][a-z0-9._-]{1,99}$'),
  display_name text NOT NULL CHECK (length(trim(display_name)) > 0),
  organizer_name text,
  official_website_url text CHECK (official_website_url IS NULL OR official_website_url ~ '^https?://'),
  country_code varchar(2) REFERENCES gia.countries(iso_alpha2),
  description text CHECK (description IS NULL OR length(description) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE gia.award_editions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  award_program_id uuid NOT NULL REFERENCES gia.award_programs(id) ON DELETE CASCADE,
  edition_label text NOT NULL,
  award_year integer NOT NULL CHECK (award_year BETWEEN 1950 AND 2200),
  ceremony_date date,
  official_results_url text CHECK (official_results_url IS NULL OR official_results_url ~ '^https?://'),
  source_evidence_id uuid REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (award_program_id, award_year, edition_label)
);
CREATE INDEX award_editions_program_year_idx
  ON gia.award_editions(award_program_id, award_year DESC);

CREATE TABLE gia.award_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  award_edition_id uuid NOT NULL REFERENCES gia.award_editions(id) ON DELETE CASCADE,
  category_name text NOT NULL CHECK (length(trim(category_name)) > 0),
  category_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (award_edition_id, category_name)
);

CREATE TABLE gia.award_nominations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  award_category_id uuid NOT NULL REFERENCES gia.award_categories(id) ON DELETE CASCADE,
  game_id uuid REFERENCES gia.games(id),
  organization_unit_id uuid REFERENCES gia.organization_units(id),
  outcome text NOT NULL
    CHECK (outcome IN ('nominee', 'winner', 'runner_up', 'shortlisted', 'honorable_mention', 'disqualified', 'unknown')),
  source_evidence_id uuid NOT NULL REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(game_id, organization_unit_id) = 1)
);
CREATE UNIQUE INDEX award_nominations_game_uq
  ON gia.award_nominations(award_category_id, game_id)
  WHERE game_id IS NOT NULL;
CREATE UNIQUE INDEX award_nominations_org_uq
  ON gia.award_nominations(award_category_id, organization_unit_id)
  WHERE organization_unit_id IS NOT NULL;
CREATE INDEX award_nominations_outcome_idx
  ON gia.award_nominations(outcome, award_category_id);

CREATE TABLE gia.storefronts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_key text NOT NULL UNIQUE CHECK (store_key ~ '^[a-z0-9][a-z0-9._-]{1,99}$'),
  display_name text NOT NULL CHECK (length(trim(display_name)) > 0),
  storefront_kind text NOT NULL
    CHECK (storefront_kind IN ('pc', 'console', 'mobile', 'cloud', 'physical_retail', 'key_reseller', 'subscription_catalogue', 'other')),
  operator_organization_unit_id uuid REFERENCES gia.organization_units(id),
  website_url text CHECK (website_url IS NULL OR website_url ~ '^https?://'),
  developer_portal_url text CHECK (developer_portal_url IS NULL OR developer_portal_url ~ '^https?://'),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE gia.storefront_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storefront_id uuid NOT NULL REFERENCES gia.storefronts(id) ON DELETE CASCADE,
  region_country_code varchar(2) REFERENCES gia.countries(iso_alpha2),
  terms_kind text NOT NULL
    CHECK (terms_kind IN ('revenue_share', 'listing_fee', 'payment_processing', 'refund_policy', 'key_policy', 'publishing_terms', 'other')),
  revenue_share_percent numeric(5,2) CHECK (revenue_share_percent IS NULL OR revenue_share_percent BETWEEN 0 AND 100),
  revenue_share_basis text NOT NULL DEFAULT 'unknown'
    CHECK (revenue_share_basis IN ('gross_receipts', 'net_receipts', 'after_tax', 'other', 'unknown')),
  flat_fee_minor bigint CHECK (flat_fee_minor IS NULL OR flat_fee_minor >= 0),
  currency_code varchar(3) CHECK (currency_code IS NULL OR currency_code ~ '^[A-Z]{3}$'),
  public_terms boolean NOT NULL DEFAULT true,
  effective_from date,
  effective_until date,
  terms_url text CHECK (terms_url IS NULL OR terms_url ~ '^https?://'),
  source_evidence_id uuid NOT NULL REFERENCES gia.evidence_records(id),
  factual_note text CHECK (factual_note IS NULL OR length(factual_note) <= 1500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_until IS NULL OR effective_from IS NULL OR effective_until >= effective_from),
  CHECK (flat_fee_minor IS NULL OR currency_code IS NOT NULL)
);
CREATE INDEX storefront_terms_lookup_idx
  ON gia.storefront_terms(storefront_id, region_country_code, effective_from DESC);
CREATE INDEX storefront_terms_public_idx
  ON gia.storefront_terms(public_terms, terms_kind);

CREATE TABLE gia.store_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES gia.games(id) ON DELETE CASCADE,
  storefront_id uuid NOT NULL REFERENCES gia.storefronts(id),
  region_country_code varchar(2) REFERENCES gia.countries(iso_alpha2),
  currency_code varchar(3) NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  list_price_minor bigint CHECK (list_price_minor IS NULL OR list_price_minor >= 0),
  sale_price_minor bigint CHECK (sale_price_minor IS NULL OR sale_price_minor >= 0),
  availability text NOT NULL DEFAULT 'unknown'
    CHECK (availability IN ('available', 'unavailable', 'preorder', 'coming_soon', 'subscription_only', 'unknown')),
  observed_at timestamptz NOT NULL,
  valid_until timestamptz,
  source_evidence_id uuid NOT NULL REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sale_price_minor IS NULL OR list_price_minor IS NULL OR sale_price_minor <= list_price_minor),
  CHECK (valid_until IS NULL OR valid_until >= observed_at)
);
CREATE INDEX store_offers_game_region_idx
  ON gia.store_offers(game_id, region_country_code, observed_at DESC);
CREATE INDEX store_offers_store_recent_idx
  ON gia.store_offers(storefront_id, observed_at DESC);

CREATE TABLE gia.market_exchanges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mic_code varchar(4) UNIQUE CHECK (mic_code IS NULL OR mic_code ~ '^[A-Z0-9]{4}$'),
  display_name text NOT NULL CHECK (length(trim(display_name)) > 0),
  country_code varchar(2) REFERENCES gia.countries(iso_alpha2),
  website_url text CHECK (website_url IS NULL OR website_url ~ '^https?://'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE gia.listed_securities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_entity_id uuid NOT NULL REFERENCES gia.legal_entities(id),
  exchange_id uuid NOT NULL REFERENCES gia.market_exchanges(id),
  ticker text NOT NULL CHECK (length(trim(ticker)) BETWEEN 1 AND 40),
  share_class text NOT NULL DEFAULT '',
  currency_code varchar(3) NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  listing_status text NOT NULL DEFAULT 'active'
    CHECK (listing_status IN ('active', 'suspended', 'delisted', 'unknown')),
  listed_from date,
  listed_until date,
  source_evidence_id uuid REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (listed_until IS NULL OR listed_from IS NULL OR listed_until >= listed_from),
  UNIQUE (exchange_id, ticker, share_class, listed_from)
);
CREATE INDEX listed_securities_entity_idx ON gia.listed_securities(legal_entity_id);
CREATE INDEX listed_securities_ticker_idx ON gia.listed_securities(exchange_id, upper(ticker));

CREATE TABLE gia.market_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  security_id uuid NOT NULL REFERENCES gia.listed_securities(id) ON DELETE CASCADE,
  observed_at timestamptz NOT NULL,
  market_timestamp timestamptz,
  observation_kind text NOT NULL
    CHECK (observation_kind IN ('last_trade', 'open', 'close', 'high', 'low', 'bid', 'ask', 'volume', 'market_cap', 'other')),
  numeric_value numeric(28,8) NOT NULL,
  currency_code varchar(3) CHECK (currency_code IS NULL OR currency_code ~ '^[A-Z]{3}$'),
  feed_timing text NOT NULL DEFAULT 'unknown'
    CHECK (feed_timing IN ('real_time', 'delayed', 'end_of_day', 'historical', 'unknown')),
  delay_minutes integer CHECK (delay_minutes IS NULL OR delay_minutes >= 0),
  source_evidence_id uuid NOT NULL REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (security_id, observation_kind, observed_at)
);
CREATE INDEX market_observations_recent_idx
  ON gia.market_observations(security_id, observed_at DESC);

CREATE TABLE gia.financial_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_kind text NOT NULL
    CHECK (entity_kind IN ('legal_entity', 'organization_unit', 'game')),
  entity_id uuid NOT NULL,
  metric_key text NOT NULL CHECK (metric_key ~ '^[a-z0-9][a-z0-9._-]{1,99}$'),
  measurement_kind text NOT NULL
    CHECK (measurement_kind IN ('actual', 'estimate', 'forecast', 'range', 'not_disclosed')),
  value_numeric numeric(28,6),
  range_min numeric(28,6),
  range_max numeric(28,6),
  value_unit text NOT NULL
    CHECK (value_unit IN ('currency', 'copies', 'users', 'units', 'percent', 'hours', 'other')),
  currency_code varchar(3) CHECK (currency_code IS NULL OR currency_code ~ '^[A-Z]{3}$'),
  period_start date,
  period_end date,
  reported_at timestamptz,
  methodology_note text CHECK (methodology_note IS NULL OR length(methodology_note) <= 2000),
  source_evidence_id uuid NOT NULL REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_end IS NULL OR period_start IS NULL OR period_end >= period_start),
  CHECK ((measurement_kind IN ('actual', 'estimate', 'forecast') AND value_numeric IS NOT NULL)
      OR (measurement_kind = 'range' AND value_numeric IS NULL AND (range_min IS NOT NULL OR range_max IS NOT NULL))
      OR (measurement_kind = 'not_disclosed' AND value_numeric IS NULL AND range_min IS NULL AND range_max IS NULL)),
  CHECK (range_min IS NULL OR range_max IS NULL OR range_max >= range_min),
  CHECK ((value_unit = 'currency' AND currency_code IS NOT NULL)
      OR (value_unit <> 'currency' AND currency_code IS NULL))
);
CREATE INDEX financial_observations_entity_metric_idx
  ON gia.financial_observations(entity_kind, entity_id, metric_key, period_end DESC);

CREATE TABLE gia.news_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_url text NOT NULL UNIQUE CHECK (canonical_url ~ '^https?://'),
  source_id uuid NOT NULL REFERENCES gia.data_sources(id),
  headline text NOT NULL CHECK (length(trim(headline)) BETWEEN 1 AND 300),
  summary text CHECK (summary IS NULL OR length(summary) <= 1800),
  event_date date,
  source_published_at timestamptz,
  detected_at timestamptz NOT NULL DEFAULT now(),
  editorial_status text NOT NULL DEFAULT 'pending_review'
    CHECK (editorial_status IN ('pending_review', 'approved', 'published', 'rejected', 'withdrawn')),
  rights_status text NOT NULL DEFAULT 'unknown'
    CHECK (rights_status IN ('allowed', 'conditional', 'prohibited', 'unknown')),
  source_evidence_id uuid REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX news_items_editorial_recent_idx
  ON gia.news_items(editorial_status, source_published_at DESC NULLS LAST);
CREATE INDEX news_items_detected_idx ON gia.news_items(detected_at DESC);

CREATE TABLE gia.news_entity_relations (
  news_item_id uuid NOT NULL REFERENCES gia.news_items(id) ON DELETE CASCADE,
  entity_kind text NOT NULL
    CHECK (entity_kind IN ('legal_entity', 'organization_unit', 'game', 'storefront', 'market_exchange')),
  entity_id uuid NOT NULL,
  relation_kind text NOT NULL DEFAULT 'mentioned'
    CHECK (relation_kind IN ('mentioned', 'announced_by', 'about', 'acquired', 'released_by', 'other')),
  PRIMARY KEY (news_item_id, entity_kind, entity_id, relation_kind)
);
CREATE INDEX news_entity_relations_entity_idx
  ON gia.news_entity_relations(entity_kind, entity_id);

CREATE TABLE gia.monthly_industry_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_key text NOT NULL UNIQUE CHECK (report_key ~ '^[0-9]{4}-[0-9]{2}$'),
  period_start date NOT NULL,
  period_end date NOT NULL,
  data_cutoff_at timestamptz NOT NULL,
  methodology_version text NOT NULL,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 240),
  executive_summary text CHECK (executive_summary IS NULL OR length(executive_summary) <= 5000),
  report_payload jsonb,
  publication_status text NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft', 'in_review', 'approved', 'published', 'withdrawn')),
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_end >= period_start),
  CHECK (published_at IS NULL OR approved_at IS NOT NULL)
);
CREATE INDEX monthly_industry_reports_period_idx
  ON gia.monthly_industry_reports(period_start DESC, publication_status);
