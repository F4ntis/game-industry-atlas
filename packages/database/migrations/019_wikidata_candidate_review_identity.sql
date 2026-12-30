-- 019_wikidata_candidate_review_identity.sql
-- Bind Wikidata candidate decisions to the authenticated reviewer identity and preserve immutable history.

ALTER TABLE gia.source_import_candidates
  ADD COLUMN reviewed_by_label text
    CHECK (reviewed_by_label IS NULL OR length(btrim(reviewed_by_label)) BETWEEN 1 AND 120);

UPDATE gia.source_import_candidates
SET reviewed_by_label = 'Legacy review (identity unknown)'
WHERE review_status IN ('approved', 'rejected', 'duplicate')
  AND reviewed_by_label IS NULL;

ALTER TABLE gia.source_import_candidates
  ADD CONSTRAINT source_import_candidate_reviewer_state_chk CHECK (
    (review_status = 'pending' AND reviewed_at IS NULL AND reviewed_by_label IS NULL)
    OR
    (review_status IN ('approved', 'rejected', 'duplicate')
      AND reviewed_at IS NOT NULL AND reviewed_by_label IS NOT NULL)
  );

CREATE TABLE gia.source_import_candidate_review_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL
    REFERENCES gia.source_import_candidates(id) ON DELETE CASCADE,
  from_status text NOT NULL CHECK (from_status = 'pending'),
  to_status text NOT NULL CHECK (to_status IN ('approved', 'rejected', 'duplicate')),
  reviewer_label text NOT NULL CHECK (length(btrim(reviewer_label)) BETWEEN 1 AND 120),
  review_note text CHECK (review_note IS NULL OR length(review_note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX source_import_candidate_review_events_candidate_idx
  ON gia.source_import_candidate_review_events(candidate_id, created_at DESC);

CREATE OR REPLACE FUNCTION gia.prevent_source_import_candidate_review_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Source-import candidate review events are append-only.'
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER source_import_candidate_review_events_append_only
BEFORE UPDATE OR DELETE ON gia.source_import_candidate_review_events
FOR EACH ROW EXECUTE FUNCTION gia.prevent_source_import_candidate_review_event_mutation();

INSERT INTO gia.source_import_candidate_review_events
  (candidate_id, from_status, to_status, reviewer_label, review_note, created_at)
SELECT id, 'pending', review_status, reviewed_by_label, review_note,
  COALESCE(reviewed_at, updated_at)
FROM gia.source_import_candidates
WHERE review_status IN ('approved', 'rejected', 'duplicate');

COMMENT ON COLUMN gia.source_import_candidates.reviewed_by_label IS
  'Reviewer identity supplied by the authenticated application session; legacy rows explicitly retain unknown identity.';
