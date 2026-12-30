-- 018_news_editorial_actor_identity.sql
-- Persist verified application identities on all new newsroom audit events.

ALTER TABLE gia.news_editorial_events
  ADD COLUMN actor_user_id uuid REFERENCES gia.app_users(id) ON DELETE RESTRICT,
  ADD COLUMN actor_login text CHECK (actor_login IS NULL OR length(btrim(actor_login)) BETWEEN 1 AND 100);

CREATE INDEX news_editorial_actor_recent_idx
  ON gia.news_editorial_events(actor_user_id, created_at DESC)
  WHERE actor_user_id IS NOT NULL;
