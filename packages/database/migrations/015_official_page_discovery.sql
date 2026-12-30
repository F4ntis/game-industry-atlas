-- 015_official_page_discovery.sql
-- Bounded official-site metadata observations. No HTML body or media is retained.

CREATE TABLE gia.official_page_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES gia.data_sources(id) ON DELETE RESTRICT,
  ingestion_run_id uuid NOT NULL REFERENCES gia.data_ingestion_runs(id) ON DELETE RESTRICT,
  entity_kind text NOT NULL CHECK (entity_kind IN ('organization_unit', 'game')),
  entity_id uuid NOT NULL,
  page_url text NOT NULL CHECK (page_url ~ '^https://'),
  canonical_url text CHECK (canonical_url IS NULL OR canonical_url ~ '^https://'),
  page_title text CHECK (page_title IS NULL OR length(page_title) <= 300),
  meta_description text CHECK (meta_description IS NULL OR length(meta_description) <= 1000),
  published_at timestamptz,
  modified_at timestamptz,
  content_sha256 char(64) NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
  evidence_record_id uuid NOT NULL REFERENCES gia.evidence_records(id) ON DELETE RESTRICT,
  review_status text NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'accepted', 'rejected')),
  review_note text CHECK (review_note IS NULL OR length(review_note) <= 1000),
  reviewed_by_label text CHECK (reviewed_by_label IS NULL OR length(reviewed_by_label) BETWEEN 1 AND 120),
  reviewed_at timestamptz,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, page_url, content_sha256),
  CHECK (
    (review_status = 'pending' AND reviewed_at IS NULL AND reviewed_by_label IS NULL)
    OR
    (review_status IN ('accepted', 'rejected') AND reviewed_at IS NOT NULL AND reviewed_by_label IS NOT NULL)
  )
);

CREATE INDEX official_page_candidates_review_idx
  ON gia.official_page_candidates(review_status, last_seen_at DESC);
CREATE INDEX official_page_candidates_entity_idx
  ON gia.official_page_candidates(entity_kind, entity_id, last_seen_at DESC);
CREATE INDEX official_page_candidates_source_idx
  ON gia.official_page_candidates(source_id, last_seen_at DESC);

CREATE TABLE gia.official_page_candidate_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL REFERENCES gia.official_page_candidates(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('staged', 'refreshed', 'accepted', 'rejected')),
  actor_label text NOT NULL CHECK (length(btrim(actor_label)) BETWEEN 1 AND 120),
  rationale text NOT NULL CHECK (length(btrim(rationale)) BETWEEN 8 AND 2000),
  previous_status text CHECK (previous_status IS NULL OR previous_status IN ('pending', 'accepted', 'rejected')),
  next_status text NOT NULL CHECK (next_status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX official_page_candidate_events_recent_idx
  ON gia.official_page_candidate_events(candidate_id, created_at DESC, id);

CREATE OR REPLACE FUNCTION gia.prevent_official_page_candidate_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Official-page candidate events are append-only.'
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER official_page_candidate_events_append_only
BEFORE UPDATE OR DELETE ON gia.official_page_candidate_events
FOR EACH ROW EXECUTE FUNCTION gia.prevent_official_page_candidate_event_mutation();
