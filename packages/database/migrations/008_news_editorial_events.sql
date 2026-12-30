-- 008_news_editorial_events.sql
-- Auditable human editorial decisions for source-backed newsroom items.

CREATE TABLE gia.news_editorial_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  news_item_id uuid NOT NULL
    REFERENCES gia.news_items(id) ON DELETE RESTRICT,
  action_kind text NOT NULL
    CHECK (action_kind IN ('created', 'approved', 'rejected', 'published', 'withdrawn')),
  from_status text
    CHECK (from_status IS NULL OR from_status IN ('pending_review', 'approved', 'published', 'rejected', 'withdrawn')),
  to_status text NOT NULL
    CHECK (to_status IN ('pending_review', 'approved', 'published', 'rejected', 'withdrawn')),
  evidence_record_id uuid NOT NULL
    REFERENCES gia.evidence_records(id) ON DELETE RESTRICT,
  review_note text
    CHECK (review_note IS NULL OR length(review_note) <= 1000),
  actor_kind text NOT NULL DEFAULT 'human'
    CHECK (actor_kind IN ('human', 'system')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT news_editorial_created_state_chk CHECK (
    (action_kind = 'created' AND from_status IS NULL AND to_status = 'pending_review')
    OR
    (action_kind = 'approved' AND from_status = 'pending_review' AND to_status = 'approved')
    OR
    (action_kind = 'rejected' AND from_status IN ('pending_review', 'approved') AND to_status = 'rejected')
    OR
    (action_kind = 'published' AND from_status = 'approved' AND to_status = 'published')
    OR
    (action_kind = 'withdrawn' AND from_status = 'published' AND to_status = 'withdrawn')
  )
);

CREATE INDEX news_editorial_events_item_idx
  ON gia.news_editorial_events(news_item_id, created_at DESC);

CREATE INDEX news_editorial_events_action_idx
  ON gia.news_editorial_events(action_kind, created_at DESC);
