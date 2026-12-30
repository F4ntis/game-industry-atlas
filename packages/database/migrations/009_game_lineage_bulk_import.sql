-- 009_game_lineage_bulk_import.sql
-- Auditable batch staging and self-declared reviewer attribution for game lineage.

CREATE TABLE gia.game_lineage_import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_label text NOT NULL CHECK (length(btrim(batch_label)) BETWEEN 1 AND 120),
  submitted_by_label text NOT NULL CHECK (length(btrim(submitted_by_label)) BETWEEN 1 AND 120),
  row_count integer NOT NULL CHECK (row_count BETWEEN 1 AND 250),
  created_count integer NOT NULL DEFAULT 0 CHECK (created_count >= 0),
  duplicate_count integer NOT NULL DEFAULT 0 CHECK (duplicate_count >= 0),
  invalid_count integer NOT NULL DEFAULT 0 CHECK (invalid_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_lineage_import_batch_totals_chk CHECK (
    created_count + duplicate_count + invalid_count <= row_count
  )
);

ALTER TABLE gia.game_lineage_relations
  ADD COLUMN import_batch_id uuid
    REFERENCES gia.game_lineage_import_batches(id) ON DELETE SET NULL,
  ADD COLUMN reviewed_by_label text
    CHECK (
      reviewed_by_label IS NULL
      OR length(btrim(reviewed_by_label)) BETWEEN 1 AND 120
    );

CREATE INDEX game_lineage_import_batch_created_idx
  ON gia.game_lineage_import_batches(created_at DESC);

CREATE INDEX game_lineage_relation_import_batch_idx
  ON gia.game_lineage_relations(import_batch_id)
  WHERE import_batch_id IS NOT NULL;

CREATE TABLE gia.game_lineage_import_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL
    REFERENCES gia.game_lineage_import_batches(id) ON DELETE CASCADE,
  row_number integer NOT NULL CHECK (row_number BETWEEN 1 AND 250),
  source_game_id text CHECK (source_game_id IS NULL OR length(source_game_id) <= 64),
  target_game_id text CHECK (target_game_id IS NULL OR length(target_game_id) <= 64),
  relation_kind text CHECK (relation_kind IS NULL OR length(relation_kind) <= 80),
  evidence_record_id text CHECK (evidence_record_id IS NULL OR length(evidence_record_id) <= 64),
  row_status text NOT NULL CHECK (row_status IN ('created', 'duplicate', 'invalid')),
  relation_id uuid REFERENCES gia.game_lineage_relations(id) ON DELETE SET NULL,
  issue_code text CHECK (issue_code IS NULL OR length(issue_code) <= 80),
  issue_message text CHECK (issue_message IS NULL OR length(issue_message) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_lineage_import_row_result_chk CHECK (
    (row_status = 'created' AND relation_id IS NOT NULL AND issue_code IS NULL)
    OR
    (row_status = 'duplicate' AND issue_code IS NOT NULL)
    OR
    (row_status = 'invalid' AND issue_code IS NOT NULL AND issue_message IS NOT NULL)
  ),
  CONSTRAINT game_lineage_import_row_unique_number UNIQUE (batch_id, row_number)
);

CREATE INDEX game_lineage_import_rows_batch_idx
  ON gia.game_lineage_import_rows(batch_id, row_number);

COMMENT ON COLUMN gia.game_lineage_import_batches.submitted_by_label IS
  'Self-declared operator label; it is not an authenticated user identity.';
COMMENT ON COLUMN gia.game_lineage_relations.reviewed_by_label IS
  'Self-declared reviewer label; individual reviewer authentication is not implemented.';
