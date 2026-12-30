-- 006_country_reference_evidence.sql
-- Field-level provenance for the ISO country reference directory.

CREATE TABLE gia.country_reference_evidence (
  country_code varchar(2) NOT NULL
    REFERENCES gia.countries(iso_alpha2) ON DELETE CASCADE,
  field_path text NOT NULL
    CHECK (field_path IN ('iso_alpha2', 'iso_alpha3', 'name_en', 'region_name')),
  evidence_record_id uuid NOT NULL
    REFERENCES gia.evidence_records(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (country_code, field_path, evidence_record_id)
);

CREATE INDEX country_reference_evidence_evidence_idx
  ON gia.country_reference_evidence(evidence_record_id, country_code);
