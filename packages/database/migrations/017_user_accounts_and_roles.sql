-- 017_user_accounts_and_roles.sql
-- GitHub OAuth identities, explicit role assignments and immutable access-control history.

CREATE TABLE gia.app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  github_user_id bigint NOT NULL UNIQUE CHECK (github_user_id > 0),
  github_login text NOT NULL CHECK (length(btrim(github_login)) BETWEEN 1 AND 100),
  display_name text CHECK (display_name IS NULL OR length(display_name) <= 200),
  avatar_url text CHECK (avatar_url IS NULL OR avatar_url ~ '^https://'),
  account_status text NOT NULL DEFAULT 'pending'
    CHECK (account_status IN ('pending', 'active', 'suspended')),
  first_login_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX app_users_status_login_idx
  ON gia.app_users(account_status, github_login);

CREATE TABLE gia.app_roles (
  role_key text PRIMARY KEY CHECK (role_key IN (
    'administrator', 'submitter', 'reviewer', 'publisher', 'source_manager'
  )),
  display_name text NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO gia.app_roles (role_key, display_name, description) VALUES
  ('administrator', 'Administrator', 'Full access, including user and role administration.'),
  ('submitter', 'Data submitter', 'Can stage evidence-backed candidate and field proposals.'),
  ('reviewer', 'Reviewer', 'Can inspect review queues and approve or reject evidence-backed submissions.'),
  ('publisher', 'Publisher', 'Can publish approved canonical drafts and apply independently approved field proposals.'),
  ('source_manager', 'Source manager', 'Can register data sources and review source-policy and activation changes.');

CREATE TABLE gia.app_user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES gia.app_users(id) ON DELETE RESTRICT,
  role_key text NOT NULL REFERENCES gia.app_roles(role_key) ON DELETE RESTRICT,
  granted_by_user_id uuid REFERENCES gia.app_users(id) ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_by_user_id uuid REFERENCES gia.app_users(id) ON DELETE RESTRICT,
  revoked_at timestamptz,
  CHECK (
    (revoked_at IS NULL AND revoked_by_user_id IS NULL)
    OR
    (revoked_at IS NOT NULL AND revoked_by_user_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX app_user_roles_one_active_role_idx
  ON gia.app_user_roles(user_id, role_key)
  WHERE revoked_at IS NULL;
CREATE INDEX app_user_roles_active_user_idx
  ON gia.app_user_roles(user_id, granted_at DESC)
  WHERE revoked_at IS NULL;

CREATE TABLE gia.app_user_role_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL REFERENCES gia.app_users(id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES gia.app_users(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN (
    'account_created', 'role_granted', 'role_revoked', 'account_activated', 'account_suspended', 'bootstrap_administrator'
  )),
  role_key text REFERENCES gia.app_roles(role_key) ON DELETE RESTRICT,
  previous_status text CHECK (previous_status IS NULL OR previous_status IN ('pending', 'active', 'suspended')),
  next_status text CHECK (next_status IS NULL OR next_status IN ('pending', 'active', 'suspended')),
  rationale text NOT NULL CHECK (length(btrim(rationale)) BETWEEN 8 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX app_user_role_events_recent_idx
  ON gia.app_user_role_events(target_user_id, created_at DESC, id);

CREATE OR REPLACE FUNCTION gia.prevent_app_user_role_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'User access audit events are append-only.'
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER app_user_role_events_append_only
BEFORE UPDATE OR DELETE ON gia.app_user_role_events
FOR EACH ROW EXECUTE FUNCTION gia.prevent_app_user_role_event_mutation();
