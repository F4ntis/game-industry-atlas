CREATE TABLE gia.api_usage_buckets (
  scope_key text NOT NULL
    CHECK (scope_key IN ('global-minute', 'global-hour', 'client-minute', 'client-hour')),
  subject_hash char(64) NOT NULL
    CHECK (subject_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL,
  units integer NOT NULL CHECK (units >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope_key, subject_hash, window_started_at)
);

CREATE INDEX api_usage_buckets_expiry_idx
  ON gia.api_usage_buckets(window_started_at);
