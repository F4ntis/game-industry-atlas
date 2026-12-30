-- 011_external_entity_candidate_review_audit.sql
-- Reviewer attribution and immutable transition history for external game/company candidates.

ALTER TABLE gia.external_entity_candidates
  ADD COLUMN reviewed_by_label text
    CHECK (
      reviewed_by_label IS NULL
      OR length(btrim(reviewed_by_label)) BETWEEN 1 AND 120
    );

ALTER TABLE gia.external_entity_candidates
  ADD CONSTRAINT external_entity_candidate_reviewer_state_chk CHECK (
    (review_status = 'pending' AND reviewed_at IS NULL AND reviewed_by_label IS NULL)
    OR
    (review_status IN ('approved', 'rejected', 'duplicate')
      AND reviewed_at IS NOT NULL AND reviewed_by_label IS NOT NULL)
  );

CREATE TABLE gia.external_entity_candidate_review_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL
    REFERENCES gia.external_entity_candidates(id) ON DELETE CASCADE,
  from_status text NOT NULL CHECK (from_status = 'pending'),
  to_status text NOT NULL CHECK (to_status IN ('approved', 'rejected', 'duplicate')),
  reviewer_label text NOT NULL CHECK (length(btrim(reviewer_label)) BETWEEN 1 AND 120),
  review_note text CHECK (review_note IS NULL OR length(review_note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX external_entity_candidate_review_events_candidate_idx
  ON gia.external_entity_candidate_review_events(candidate_id, created_at DESC);

COMMENT ON COLUMN gia.external_entity_candidates.reviewed_by_label IS
  'Self-declared reviewer label; it is not an authenticated user identity.';
COMMENT ON TABLE gia.external_entity_candidate_review_events IS
  'Immutable status-transition audit for external entity research candidates. Labels are self-declared.';
