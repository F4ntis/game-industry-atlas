-- 013_external_entity_candidate_canonical_publication.sql
-- Human-reviewed creation of new canonical games and organizations from unmatched IGDB research candidates.
-- Every published field must have separate first-party/manual evidence. IGDB candidate attributes are never copied.

CREATE TABLE gia.external_entity_candidate_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL UNIQUE
    REFERENCES gia.external_entity_candidates(id) ON DELETE RESTRICT,
  entity_kind text NOT NULL CHECK (entity_kind IN ('game', 'organization_unit')),
  draft_data jsonb NOT NULL CHECK (
    jsonb_typeof(draft_data) = 'object'
    AND pg_column_size(draft_data) <= 24576
  ),
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'approved', 'rejected', 'published')),
  submitted_by_label text NOT NULL
    CHECK (length(btrim(submitted_by_label)) BETWEEN 1 AND 120),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by_label text
    CHECK (reviewed_by_label IS NULL OR length(btrim(reviewed_by_label)) BETWEEN 1 AND 120),
  review_note text CHECK (review_note IS NULL OR length(review_note) <= 1000),
  reviewed_at timestamptz,
  published_by_label text
    CHECK (published_by_label IS NULL OR length(btrim(published_by_label)) BETWEEN 1 AND 120),
  published_entity_id uuid,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_entity_candidate_draft_lifecycle_chk CHECK (
    (
      status = 'pending_review'
      AND reviewed_by_label IS NULL AND reviewed_at IS NULL
      AND published_by_label IS NULL AND published_entity_id IS NULL AND published_at IS NULL
    )
    OR
    (
      status IN ('approved', 'rejected')
      AND reviewed_by_label IS NOT NULL AND reviewed_at IS NOT NULL
      AND published_by_label IS NULL AND published_entity_id IS NULL AND published_at IS NULL
    )
    OR
    (
      status = 'published'
      AND reviewed_by_label IS NOT NULL AND reviewed_at IS NOT NULL
      AND published_by_label IS NOT NULL AND published_entity_id IS NOT NULL AND published_at IS NOT NULL
    )
  )
);

CREATE INDEX external_entity_candidate_drafts_review_idx
  ON gia.external_entity_candidate_drafts(status, entity_kind, submitted_at DESC);

CREATE TABLE gia.external_entity_candidate_draft_field_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL
    REFERENCES gia.external_entity_candidate_drafts(id) ON DELETE RESTRICT,
  field_path text NOT NULL CHECK (length(btrim(field_path)) BETWEEN 1 AND 200),
  evidence_record_id uuid NOT NULL
    REFERENCES gia.evidence_records(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (draft_id, field_path, evidence_record_id)
);

CREATE INDEX external_entity_candidate_draft_field_evidence_idx
  ON gia.external_entity_candidate_draft_field_evidence(draft_id, field_path);

CREATE TABLE gia.external_entity_candidate_draft_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL
    REFERENCES gia.external_entity_candidate_drafts(id) ON DELETE RESTRICT,
  event_kind text NOT NULL
    CHECK (event_kind IN ('submitted', 'approved', 'rejected', 'resubmitted', 'published')),
  actor_label text NOT NULL CHECK (length(btrim(actor_label)) BETWEEN 1 AND 120),
  from_status text
    CHECK (from_status IS NULL OR from_status IN ('pending_review', 'approved', 'rejected', 'published')),
  to_status text NOT NULL
    CHECK (to_status IN ('pending_review', 'approved', 'rejected', 'published')),
  event_note text CHECK (event_note IS NULL OR length(event_note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX external_entity_candidate_draft_events_idx
  ON gia.external_entity_candidate_draft_events(draft_id, created_at DESC);

CREATE TABLE gia.external_entity_candidate_publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL UNIQUE
    REFERENCES gia.external_entity_candidates(id) ON DELETE RESTRICT,
  draft_id uuid NOT NULL UNIQUE
    REFERENCES gia.external_entity_candidate_drafts(id) ON DELETE RESTRICT,
  entity_kind text NOT NULL CHECK (entity_kind IN ('game', 'organization_unit')),
  canonical_entity_id uuid NOT NULL,
  external_identifier_id uuid NOT NULL UNIQUE
    REFERENCES gia.external_identifiers(id) ON DELETE RESTRICT,
  name_evidence_record_id uuid NOT NULL
    REFERENCES gia.evidence_records(id) ON DELETE RESTRICT,
  name_field_evidence_id uuid NOT NULL
    REFERENCES gia.field_evidence(id) ON DELETE RESTRICT,
  published_by_label text NOT NULL
    CHECK (length(btrim(published_by_label)) BETWEEN 1 AND 120),
  published_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX external_entity_candidate_publications_entity_idx
  ON gia.external_entity_candidate_publications(entity_kind, canonical_entity_id);

COMMENT ON TABLE gia.external_entity_candidate_drafts IS
  'Unmatched, approved IGDB research candidates submitted for independent review before canonical entity creation.';
COMMENT ON TABLE gia.external_entity_candidate_draft_field_evidence IS
  'Field-by-field source evidence selected for canonical creation drafts. The IGDB candidate evidence is not eligible as first-party evidence.';
COMMENT ON TABLE gia.external_entity_candidate_draft_events IS
  'Append-only lifecycle audit for canonical creation submissions, moderation and publication.';
COMMENT ON TABLE gia.external_entity_candidate_publications IS
  'Audit record for canonical entities created from approved external candidates after field-level evidence and independent review.';
