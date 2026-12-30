-- 005_candidate_publication.sql
-- Explicit, idempotent publication of human-approved organization candidates.

ALTER TABLE gia.source_import_candidates
  ADD COLUMN publication_status text NOT NULL DEFAULT 'not_published'
    CHECK (publication_status IN ('not_published', 'published')),
  ADD COLUMN publication_action text
    CHECK (publication_action IS NULL OR publication_action IN ('created', 'linked')),
  ADD COLUMN published_organization_unit_id uuid
    REFERENCES gia.organization_units(id) ON DELETE RESTRICT,
  ADD COLUMN published_at timestamptz,
  ADD CONSTRAINT source_import_candidates_publication_state_chk CHECK (
    (
      publication_status = 'not_published'
      AND publication_action IS NULL
      AND published_organization_unit_id IS NULL
      AND published_at IS NULL
    )
    OR
    (
      publication_status = 'published'
      AND publication_action IS NOT NULL
      AND published_organization_unit_id IS NOT NULL
      AND published_at IS NOT NULL
    )
  );

CREATE INDEX source_import_candidates_published_idx
  ON gia.source_import_candidates(published_at DESC)
  WHERE publication_status = 'published';

CREATE TABLE gia.candidate_publication_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL UNIQUE
    REFERENCES gia.source_import_candidates(id) ON DELETE RESTRICT,
  organization_unit_id uuid NOT NULL
    REFERENCES gia.organization_units(id) ON DELETE RESTRICT,
  publication_action text NOT NULL
    CHECK (publication_action IN ('created', 'linked')),
  evidence_record_id uuid NOT NULL
    REFERENCES gia.evidence_records(id) ON DELETE RESTRICT,
  published_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX candidate_publication_events_organization_idx
  ON gia.candidate_publication_events(organization_unit_id, published_at DESC);
