-- 004_franchise_graph.sql
-- Source-backed game franchises and explicit game-to-franchise relationships.

CREATE TABLE gia.game_franchises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_key text NOT NULL UNIQUE
    CHECK (franchise_key ~ '^[a-z0-9][a-z0-9._-]{1,99}$'),
  canonical_name text NOT NULL
    CHECK (length(trim(canonical_name)) BETWEEN 1 AND 240),
  franchise_kind text NOT NULL DEFAULT 'series'
    CHECK (franchise_kind IN ('series', 'shared_universe', 'collection', 'other')),
  parent_franchise_id uuid REFERENCES gia.game_franchises(id) ON DELETE SET NULL,
  description text CHECK (description IS NULL OR length(description) <= 3000),
  official_website_url text
    CHECK (official_website_url IS NULL OR official_website_url ~ '^https?://'),
  source_evidence_id uuid NOT NULL REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (parent_franchise_id IS NULL OR parent_franchise_id <> id)
);

CREATE INDEX game_franchises_name_idx
  ON gia.game_franchises(lower(canonical_name));

CREATE TABLE gia.franchise_game_relations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id uuid NOT NULL REFERENCES gia.game_franchises(id) ON DELETE CASCADE,
  game_id uuid NOT NULL REFERENCES gia.games(id) ON DELETE CASCADE,
  relation_kind text NOT NULL
    CHECK (relation_kind IN (
      'main_entry', 'sequel', 'prequel', 'spin_off', 'remake',
      'remaster', 'expansion', 'collection', 'crossover', 'other'
    )),
  sequence_order integer CHECK (sequence_order IS NULL OR sequence_order > 0),
  source_evidence_id uuid NOT NULL REFERENCES gia.evidence_records(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (franchise_id, game_id, relation_kind)
);

CREATE INDEX franchise_game_relations_franchise_idx
  ON gia.franchise_game_relations(franchise_id, sequence_order, game_id);

CREATE INDEX franchise_game_relations_game_idx
  ON gia.franchise_game_relations(game_id, franchise_id);
