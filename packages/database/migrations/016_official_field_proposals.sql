-- 016_official_field_proposals.sql
-- Human-reviewed, version-safe field edits derived only from accepted official-page metadata.

CREATE TABLE gia.official_field_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL REFERENCES gia.official_page_candidates(id) ON DELETE RESTRICT,
  entity_kind text NOT NULL CHECK (entity_kind IN ('game', 'organization_unit')),
  entity_id uuid NOT NULL,
  field_path text NOT NULL CHECK (
    (entity_kind = 'game' AND field_path IN ('canonical_title', 'description', 'official_website_url'))
    OR
    (entity_kind = 'organization_unit' AND field_path IN ('display_name', 'description', 'website_url'))
  ),
  proposed_value jsonb NOT NULL CHECK (jsonb_typeof(proposed_value) = 'string'),
  current_value jsonb NOT NULL CHECK (jsonb_typeof(current_value) IN ('string', 'null')),
  evidence_record_id uuid NOT NULL REFERENCES gia.evidence_records(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'approved', 'rejected', 'applied', 'stale')),
  submitted_by_label text NOT NULL CHECK (length(btrim(submitted_by_label)) BETWEEN 1 AND 120),
  submitted_rationale text NOT NULL CHECK (length(btrim(submitted_rationale)) BETWEEN 8 AND 2000),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by_label text CHECK (reviewed_by_label IS NULL OR length(btrim(reviewed_by_label)) BETWEEN 1 AND 120),
  review_rationale text CHECK (review_rationale IS NULL OR length(btrim(review_rationale)) BETWEEN 8 AND 2000),
  reviewed_at timestamptz,
  applied_by_label text CHECK (applied_by_label IS NULL OR length(btrim(applied_by_label)) BETWEEN 1 AND 120),
  apply_rationale text CHECK (apply_rationale IS NULL OR length(btrim(apply_rationale)) BETWEEN 8 AND 2000),
  applied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (candidate_id, field_path, proposed_value),
  CHECK (
    (status = 'pending_review' AND reviewed_at IS NULL AND reviewed_by_label IS NULL AND applied_at IS NULL AND applied_by_label IS NULL)
    OR
    (status = 'rejected' AND reviewed_at IS NOT NULL AND reviewed_by_label IS NOT NULL AND applied_at IS NULL AND applied_by_label IS NULL)
    OR
    (status IN ('approved', 'stale') AND reviewed_at IS NOT NULL AND reviewed_by_label IS NOT NULL AND applied_at IS NULL AND applied_by_label IS NULL)
    OR
    (status = 'applied' AND reviewed_at IS NOT NULL AND reviewed_by_label IS NOT NULL AND applied_at IS NOT NULL AND applied_by_label IS NOT NULL)
  )
);

CREATE INDEX official_field_proposals_review_idx
  ON gia.official_field_proposals(status, submitted_at DESC);
CREATE INDEX official_field_proposals_entity_idx
  ON gia.official_field_proposals(entity_kind, entity_id, field_path, submitted_at DESC);
CREATE INDEX official_field_proposals_candidate_idx
  ON gia.official_field_proposals(candidate_id, submitted_at DESC);

CREATE TABLE gia.official_field_proposal_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES gia.official_field_proposals(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('staged', 'approved', 'rejected', 'applied', 'stale')),
  actor_label text NOT NULL CHECK (length(btrim(actor_label)) BETWEEN 1 AND 120),
  rationale text NOT NULL CHECK (length(btrim(rationale)) BETWEEN 8 AND 2000),
  previous_status text CHECK (previous_status IS NULL OR previous_status IN ('pending_review', 'approved', 'rejected', 'applied', 'stale')),
  next_status text NOT NULL CHECK (next_status IN ('pending_review', 'approved', 'rejected', 'applied', 'stale')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX official_field_proposal_events_recent_idx
  ON gia.official_field_proposal_events(proposal_id, created_at DESC, id);

CREATE OR REPLACE FUNCTION gia.prevent_official_field_proposal_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Official field proposal events are append-only.'
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER official_field_proposal_events_append_only
BEFORE UPDATE OR DELETE ON gia.official_field_proposal_events
FOR EACH ROW EXECUTE FUNCTION gia.prevent_official_field_proposal_event_mutation();
