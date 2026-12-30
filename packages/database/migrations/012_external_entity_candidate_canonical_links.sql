-- 012_external_entity_candidate_canonical_links.sql
-- Audited, evidence-backed links from reviewed IGDB candidates to existing canonical entities.
-- This migration does not create or populate canonical entity records.

ALTER TABLE gia.external_entity_candidates
  ADD COLUMN canonical_link_evidence_record_id uuid
    REFERENCES gia.evidence_records(id) ON DELETE RESTRICT,
  ADD COLUMN canonical_linked_by_label text
    CHECK (
      canonical_linked_by_label IS NULL
      OR length(btrim(canonical_linked_by_label)) BETWEEN 1 AND 120
    ),
  ADD COLUMN canonical_linked_at timestamptz;

ALTER TABLE gia.external_entity_candidates
  ADD CONSTRAINT external_entity_candidate_link_metadata_chk CHECK (
    (
      canonical_linked_at IS NULL
      AND canonical_link_evidence_record_id IS NULL
      AND canonical_linked_by_label IS NULL
    )
    OR
    (
      canonical_linked_at IS NOT NULL
      AND canonical_link_evidence_record_id IS NOT NULL
      AND canonical_linked_by_label IS NOT NULL
      AND (
        (entity_kind = 'game' AND resolved_game_id IS NOT NULL AND resolved_organization_unit_id IS NULL)
        OR
        (entity_kind = 'organization_unit' AND resolved_organization_unit_id IS NOT NULL AND resolved_game_id IS NULL)
      )
    )
  );

CREATE TABLE gia.external_entity_candidate_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL UNIQUE
    REFERENCES gia.external_entity_candidates(id) ON DELETE RESTRICT,
  entity_kind text NOT NULL CHECK (entity_kind IN ('game', 'organization_unit')),
  canonical_entity_id uuid NOT NULL,
  external_identifier_id uuid NOT NULL UNIQUE
    REFERENCES gia.external_identifiers(id) ON DELETE RESTRICT,
  evidence_record_id uuid NOT NULL
    REFERENCES gia.evidence_records(id) ON DELETE RESTRICT,
  field_evidence_id uuid NOT NULL
    REFERENCES gia.field_evidence(id) ON DELETE RESTRICT,
  reviewer_label text NOT NULL
    CHECK (length(btrim(reviewer_label)) BETWEEN 1 AND 120),
  link_note text CHECK (link_note IS NULL OR length(link_note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX external_entity_candidate_links_entity_idx
  ON gia.external_entity_candidate_links(entity_kind, canonical_entity_id);
CREATE INDEX external_entity_candidate_links_evidence_idx
  ON gia.external_entity_candidate_links(evidence_record_id, created_at DESC);

COMMENT ON COLUMN gia.external_entity_candidates.canonical_link_evidence_record_id IS
  'Separate first-party/manual verification evidence; the IGDB candidate evidence is not sufficient to link a canonical entity.';
COMMENT ON COLUMN gia.external_entity_candidates.canonical_linked_by_label IS
  'Self-declared label for the reviewer who linked the candidate; not an authenticated user identity.';
COMMENT ON TABLE gia.external_entity_candidate_links IS
  'Audited links from approved external research candidates to pre-existing canonical entities. Links never copy candidate metadata into canonical records.';
