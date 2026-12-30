-- 007_game_lineage_relations.sql
-- Directed, evidence-backed relationships between canonical game records.

CREATE TABLE gia.game_lineage_relations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_game_id uuid NOT NULL REFERENCES gia.games(id) ON DELETE CASCADE,
  target_game_id uuid NOT NULL REFERENCES gia.games(id) ON DELETE CASCADE,
  relation_kind text NOT NULL CHECK (
    relation_kind IN (
      'sequel', 'prequel', 'spin_off', 'remake', 'remaster',
      'expansion', 'crossover', 'spiritual_successor', 'same_universe', 'other'
    )
  ),
  evidence_record_id uuid NOT NULL REFERENCES gia.evidence_records(id) ON DELETE RESTRICT,
  review_status text NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'approved', 'rejected')),
  review_note text CHECK (review_note IS NULL OR length(review_note) <= 1000),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_lineage_no_self_relation_chk CHECK (source_game_id <> target_game_id),
  CONSTRAINT game_lineage_review_state_chk CHECK (
    (review_status = 'pending' AND reviewed_at IS NULL)
    OR (review_status IN ('approved', 'rejected') AND reviewed_at IS NOT NULL)
  ),
  CONSTRAINT game_lineage_unique_relation UNIQUE (source_game_id, target_game_id, relation_kind)
);

COMMENT ON COLUMN gia.game_lineage_relations.relation_kind IS
  'Describes the target game relative to the source game; e.g. target=sequel of source.';

CREATE INDEX game_lineage_source_approved_idx
  ON gia.game_lineage_relations(source_game_id, relation_kind)
  WHERE review_status = 'approved';
CREATE INDEX game_lineage_target_approved_idx
  ON gia.game_lineage_relations(target_game_id, relation_kind)
  WHERE review_status = 'approved';
CREATE INDEX game_lineage_evidence_idx
  ON gia.game_lineage_relations(evidence_record_id);
