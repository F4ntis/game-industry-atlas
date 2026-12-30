-- 011_external_entity_candidate_review_audit.sql
-- Reviewer attribution and immutable transition history for external game/company candidates.

ALTER TABLE gia.external_entity_candidates
  ADD COLUMN reviewed_by_label text
    CHECK (
      reviewed_by_label IS NULL
      OR length(btrim(reviewed_by_label)) BETWEEN 1 AND 120
    );

-- Backfill legacy moderation metadata without inventing a person or identity.
UPDATE gia.external_entity_candidates
SET reviewed_by_label = 'Legacy review (identity unknown)'
WHERE review_status IN ('approved', 'rejected', 'duplicate')
  AND reviewed_by_label IS NULL;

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

-- Preserve pre-migration decisions as legacy audit events with unknown identity.
INSERT INTO gia.external_entity_candidate_review_events
  (candidate_id, from_status, to_status, reviewer_label, review_note, created_at)
SELECT id, 'pending', review_status, reviewed_by_label,
  review_note, COALESCE(reviewed_at, updated_at)
FROM gia.external_entity_candidates
WHERE review_status IN ('approved', 'rejected', 'duplicate');

COMMENT ON COLUMN gia.external_entity_candidates.reviewed_by_label IS
  'Self-declared reviewer label; it is not an authenticated user identity.';
COMMENT ON TABLE gia.external_entity_candidate_review_events IS
  'Immutable status-transition audit for external entity research candidates. Labels are self-declared.';
