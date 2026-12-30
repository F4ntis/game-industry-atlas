-- 014_data_source_policy_governance.sql
-- Auditable human review and activation controls for registered data sources.

CREATE TABLE gia.data_source_policy_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES gia.data_sources(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (
    action IN ('registered', 'legacy_backfill', 'policy_reviewed', 'enabled', 'disabled')
  ),
  actor_label text NOT NULL CHECK (length(btrim(actor_label)) BETWEEN 1 AND 120),
  rationale text NOT NULL CHECK (length(btrim(rationale)) BETWEEN 8 AND 2000),
  previous_state jsonb CHECK (previous_state IS NULL OR jsonb_typeof(previous_state) = 'object'),
  next_state jsonb NOT NULL CHECK (jsonb_typeof(next_state) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX data_source_policy_events_source_recent_idx
  ON gia.data_source_policy_events(source_id, created_at DESC, id);

-- Preserve the current policy snapshot while explicitly marking that older
-- source registrations do not have a known human actor in the prior schema.
INSERT INTO gia.data_source_policy_events (
  source_id, action, actor_label, rationale, previous_state, next_state
)
SELECT
  source.id,
  'legacy_backfill',
  'migration:014',
  'Legacy source snapshot. Original registration actor and policy-change history were not retained before migration 014.',
  NULL,
  jsonb_build_object(
    'sourceKey', source.source_key,
    'displayName', source.display_name,
    'sourceCategory', source.source_category,
    'baseUrl', source.base_url,
    'termsUrl', source.terms_url,
    'licenseName', source.license_name,
    'licenseUrl', source.license_url,
    'accessModel', source.access_model,
    'redistributionStatus', source.redistribution_status,
    'rawRetentionMode', source.raw_retention_mode,
    'attributionRequired', source.attribution_required,
    'attributionText', source.attribution_text,
    'rateLimitPerMinute', source.rate_limit_per_minute,
    'policyReviewedAt', source.policy_reviewed_at,
    'enabled', source.enabled
  )
FROM gia.data_sources source;

CREATE OR REPLACE FUNCTION gia.prevent_data_source_policy_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Data-source policy events are append-only.'
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER data_source_policy_events_append_only
BEFORE UPDATE OR DELETE ON gia.data_source_policy_events
FOR EACH ROW EXECUTE FUNCTION gia.prevent_data_source_policy_event_mutation();
