-- 010_igdb_discovery_candidates.sql
-- Bounded, evidence-linked research staging for IGDB game and company discovery.
-- IGDB is a secondary discovery source, not a substitute for first-party verification.

CREATE TABLE gia.external_entity_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES gia.data_sources(id) ON DELETE CASCADE,
  entity_kind text NOT NULL CHECK (entity_kind IN ('game', 'organization_unit')),
  source_external_id text NOT NULL CHECK (source_external_id ~ '^[1-9][0-9]{0,15}$'),
  source_url text NOT NULL CHECK (source_url ~ '^https://www\.igdb\.com/(games|companies)/[a-z0-9-]+$'),
  canonical_name text NOT NULL CHECK (length(btrim(canonical_name)) BETWEEN 1 AND 300),
  candidate_data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (
    jsonb_typeof(candidate_data) = 'object'
    AND pg_column_size(candidate_data) <= 16384
  ),
  candidate_sha256 char(64) NOT NULL CHECK (candidate_sha256 ~ '^[a-f0-9]{64}$'),
  evidence_record_id uuid NOT NULL REFERENCES gia.evidence_records(id) ON DELETE RESTRICT,
  first_seen_ingestion_run_id uuid NOT NULL REFERENCES gia.data_ingestion_runs(id) ON DELETE RESTRICT,
  last_seen_ingestion_run_id uuid NOT NULL REFERENCES gia.data_ingestion_runs(id) ON DELETE RESTRICT,
  review_status text NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'approved', 'rejected', 'duplicate')),
  review_note text CHECK (review_note IS NULL OR length(review_note) <= 1000),
  resolved_game_id uuid REFERENCES gia.games(id) ON DELETE SET NULL,
  resolved_organization_unit_id uuid REFERENCES gia.organization_units(id) ON DELETE SET NULL,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, entity_kind, source_external_id),
  CONSTRAINT external_entity_candidate_resolution_chk CHECK (
    (entity_kind = 'game' AND resolved_organization_unit_id IS NULL)
    OR
    (entity_kind = 'organization_unit' AND resolved_game_id IS NULL)
  ),
  CONSTRAINT external_entity_candidate_review_state_chk CHECK (
    (review_status = 'pending' AND reviewed_at IS NULL)
    OR
    (review_status IN ('approved', 'rejected', 'duplicate') AND reviewed_at IS NOT NULL)
  )
);

CREATE INDEX external_entity_candidates_review_idx
  ON gia.external_entity_candidates(entity_kind, review_status, last_seen_at DESC);
CREATE INDEX external_entity_candidates_source_idx
  ON gia.external_entity_candidates(source_id, entity_kind, last_seen_at DESC);
CREATE INDEX external_entity_candidates_name_idx
  ON gia.external_entity_candidates(entity_kind, lower(canonical_name));

INSERT INTO gia.data_sources (
  source_key,
  display_name,
  source_category,
  base_url,
  terms_url,
  license_name,
  license_url,
  access_model,
  redistribution_status,
  raw_retention_mode,
  attribution_required,
  attribution_text,
  rate_limit_per_minute,
  policy_reviewed_at,
  enabled
)
VALUES (
  'igdb-api-v4',
  'IGDB API v4 (Twitch)',
  'community',
  'https://api.igdb.com/v4',
  'https://www.twitch.tv/p/en/legal/developer-agreement/',
  'Twitch Developer Service Agreement (IGDB API)',
  'https://api-docs.igdb.com/',
  'partner_api',
  'unknown',
  'metadata_only',
  true,
  'Data discovery signal provided by IGDB.com; verify current API terms and attribution requirements before public use.',
  240,
  NULL,
  false
)
ON CONFLICT (source_key) DO NOTHING;
