-- 003_source_import_candidates.sql
-- Source-backed organization discovery inbox. Candidates are never public directory records.


CREATE UNIQUE INDEX evidence_records_source_external_id_uq
  ON gia.evidence_records(source_id, source_external_id)
  WHERE source_external_id IS NOT NULL;

CREATE TABLE gia.source_import_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES gia.data_sources(id) ON DELETE CASCADE,
  entity_kind text NOT NULL DEFAULT 'organization'
    CHECK (entity_kind = 'organization'),
  source_external_id text NOT NULL
    CHECK (source_external_id ~ '^Q[1-9][0-9]*$'),
  source_url text NOT NULL
    CHECK (source_url ~ '^https://www\.wikidata\.org/entity/Q[1-9][0-9]*$'),
  canonical_name text NOT NULL
    CHECK (length(trim(canonical_name)) BETWEEN 1 AND 300),
  candidate_roles text[] NOT NULL
    CHECK (
      cardinality(candidate_roles) BETWEEN 1 AND 2
      AND candidate_roles <@ ARRAY['developer', 'publisher']::text[]
    ),
  candidate_data jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (
      jsonb_typeof(candidate_data) = 'object'
      AND pg_column_size(candidate_data) <= 8192
    ),
  candidate_sha256 char(64) NOT NULL
    CHECK (candidate_sha256 ~ '^[a-f0-9]{64}$'),
  evidence_record_id uuid NOT NULL REFERENCES gia.evidence_records(id),
  first_seen_ingestion_run_id uuid NOT NULL REFERENCES gia.data_ingestion_runs(id) ON DELETE RESTRICT,
  last_seen_ingestion_run_id uuid NOT NULL REFERENCES gia.data_ingestion_runs(id) ON DELETE RESTRICT,
  review_status text NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'approved', 'rejected', 'duplicate')),
  review_note text CHECK (review_note IS NULL OR length(review_note) <= 1000),
  resolved_organization_unit_id uuid REFERENCES gia.organization_units(id) ON DELETE SET NULL,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, entity_kind, source_external_id)
);

CREATE INDEX source_import_candidates_review_idx
  ON gia.source_import_candidates(review_status, entity_kind, last_seen_at DESC);

CREATE INDEX source_import_candidates_source_recent_idx
  ON gia.source_import_candidates(source_id, last_seen_at DESC);

CREATE INDEX source_import_candidates_name_idx
  ON gia.source_import_candidates(lower(canonical_name));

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
  'wikidata-wdqs-v2',
  'Wikidata Query Service v2',
  'community',
  'https://query-next.wikidata.org/sparql',
  'https://www.wikidata.org/wiki/Wikidata:Licensing',
  'CC0 1.0',
  'https://creativecommons.org/publicdomain/zero/1.0/',
  'open_api',
  'allowed',
  'none',
  false,
  'Wikidata structured data (CC0 1.0); source QIDs are retained for provenance.',
  5,
  DATE '2026-12-30',
  true
)
ON CONFLICT (source_key) DO NOTHING;
