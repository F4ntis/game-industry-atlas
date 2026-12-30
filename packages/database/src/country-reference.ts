import type { PoolClient } from "pg";

export type CountryReferenceRecord = {
  iso2: string;
  iso3: string;
  nameEn: string;
  /** Primary continent label supplied by the pinned country dataset. */
  regionName: string;
};

export type CountryReferenceImportInput = {
  sourceVersion: string;
  evidenceUrl: string;
  payloadSha256: string;
  records: CountryReferenceRecord[];
};

export type CountryReferenceImportResult = {
  ingestionRunId: string;
  evidenceRecordId: string;
  recordsSeen: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsSkipped: number;
  fieldEvidenceLinks: number;
};

export class CountryReferenceImportError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "CountryReferenceImportError";
    this.code = code;
  }
}

function normalizeRecords(records: CountryReferenceRecord[]): CountryReferenceRecord[] {
  if (!Array.isArray(records) || records.length < 1 || records.length > 300) {
    throw new CountryReferenceImportError("invalid_dataset_size", "The country dataset must contain between 1 and 300 records.");
  }

  const iso2Seen = new Set<string>();
  const iso3Seen = new Set<string>();
  const normalized = records.map((record) => {
    const iso2 = record.iso2.trim().toUpperCase();
    const iso3 = record.iso3.trim().toUpperCase();
    const nameEn = record.nameEn.trim();
    const regionName = record.regionName.trim();

    if (!/^[A-Z]{2}$/.test(iso2) || !/^[A-Z]{3}$/.test(iso3)) {
      throw new CountryReferenceImportError("invalid_country_code", "Country ISO codes must be uppercase alpha-2 and alpha-3 values.");
    }
    if (!nameEn || nameEn.length > 200) {
      throw new CountryReferenceImportError("invalid_country_name", "Country English names must contain 1–200 characters.");
    }
    if (!regionName || regionName.length > 120) {
      throw new CountryReferenceImportError("invalid_region_name", "Primary continent names must contain 1–120 characters.");
    }
    if (iso2Seen.has(iso2) || iso3Seen.has(iso3)) {
      throw new CountryReferenceImportError("duplicate_country_code", "The country dataset contains duplicate ISO codes.");
    }
    iso2Seen.add(iso2);
    iso3Seen.add(iso3);
    return { iso2, iso3, nameEn, regionName };
  });

  return normalized.sort((a, b) => a.iso2.localeCompare(b.iso2));
}

/**
 * Imports a pinned, rights-cleared country snapshot. The caller owns the transaction.
 * Existing country rows without evidence from this source are never overwritten.
 */
export async function seedCountryReferenceOnClient(
  client: PoolClient,
  sourceId: string,
  input: CountryReferenceImportInput,
): Promise<CountryReferenceImportResult> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sourceId)) {
    throw new CountryReferenceImportError("invalid_source_id", "Source ID must be a UUID.");
  }
  if (!/^[0-9A-Za-z][0-9A-Za-z._+-]{0,40}$/.test(input.sourceVersion)) {
    throw new CountryReferenceImportError("invalid_source_version", "Source version is invalid.");
  }
  if (!/^https:\/\//i.test(input.evidenceUrl)) {
    throw new CountryReferenceImportError("invalid_evidence_url", "Evidence URL must use HTTPS.");
  }
  if (!/^[a-f0-9]{64}$/.test(input.payloadSha256)) {
    throw new CountryReferenceImportError("invalid_payload_hash", "Dataset payload hash must be a lowercase SHA-256 value.");
  }

  const records = normalizeRecords(input.records);
  const sourceResult = await client.query<{
    enabled: boolean;
    redistribution_status: string;
    policy_reviewed_at: Date | null;
    license_name: string | null;
    attribution_required: boolean;
    attribution_text: string | null;
  }>(
    "SELECT enabled, redistribution_status, policy_reviewed_at, license_name, " +
    "attribution_required, attribution_text FROM gia.data_sources WHERE id = $1::uuid FOR UPDATE",
    [sourceId],
  );
  const source = sourceResult.rows[0];
  if (!source) {
    throw new CountryReferenceImportError("source_not_found", "The country reference source is not registered.");
  }
  if (
    !source.enabled ||
    source.redistribution_status !== "allowed" ||
    source.policy_reviewed_at === null ||
    source.license_name?.trim().toUpperCase() !== "MIT" ||
    (source.attribution_required && !source.attribution_text?.trim())
  ) {
    throw new CountryReferenceImportError(
      "source_policy_blocked",
      "Country import requires an enabled, reviewed MIT source policy that explicitly allows redistribution and satisfies attribution.",
    );
  }

  const evidenceExternalId = "countries-list@" + input.sourceVersion + "#" + input.payloadSha256.slice(0, 12);
  const priorEvidence = await client.query<{ id: string }>(
    "SELECT id FROM gia.evidence_records WHERE source_id = $1::uuid " +
    "AND source_external_id = $2 AND evidence_url = $3 AND payload_sha256 = $4 LIMIT 1",
    [sourceId, evidenceExternalId, input.evidenceUrl, input.payloadSha256],
  );
  let evidenceRecordId = priorEvidence.rows[0]?.id;
  if (!evidenceRecordId) {
    const evidence = await client.query<{ id: string }>(
      "INSERT INTO gia.evidence_records " +
      "(source_id, evidence_url, source_external_id, evidence_kind, rights_status, payload_sha256, factual_note) " +
      "VALUES ($1::uuid, $2, $3, 'other', 'allowed', $4, $5) RETURNING id",
      [
        sourceId,
        input.evidenceUrl,
        evidenceExternalId,
        input.payloadSha256,
        "Pinned countries-list " + input.sourceVersion +
        " snapshot: ISO alpha-2/alpha-3 identifiers, English names and primary continent labels. " +
        "No subregions, borders, coordinates, population or city locations are included.",
      ],
    );
    evidenceRecordId = evidence.rows[0].id;
  }

  const currentCount = await client.query<{ total: string }>(
    "SELECT count(*)::text AS total FROM gia.countries",
  );
  const runKind = Number(currentCount.rows[0]?.total ?? 0) === 0 ? "initial" : "manual";
  const run = await client.query<{ id: string }>(
    "INSERT INTO gia.data_ingestion_runs " +
    "(source_id, connector_key, run_kind, status, started_at) " +
    "VALUES ($1::uuid, 'reference.countries-list', $2, 'running', now()) RETURNING id",
    [sourceId, runKind],
  );
  const ingestionRunId = run.rows[0].id;

  let recordsCreated = 0;
  let recordsUpdated = 0;
  let recordsSkipped = 0;
  let fieldEvidenceLinks = 0;

  for (const record of records) {
    const existing = await client.query<{
      iso_alpha3: string;
      name_en: string;
      region_name: string | null;
    }>(
      "SELECT iso_alpha3, name_en, region_name FROM gia.countries " +
      "WHERE iso_alpha2 = $1 FOR UPDATE",
      [record.iso2],
    );

    if (!existing.rows[0]) {
      await client.query(
        "INSERT INTO gia.countries (iso_alpha2, iso_alpha3, name_en, region_name) " +
        "VALUES ($1, $2, $3, $4)",
        [record.iso2, record.iso3, record.nameEn, record.regionName],
      );
      recordsCreated += 1;
    } else {
      const current = existing.rows[0];
      const sameValues =
        current.iso_alpha3 === record.iso3 &&
        current.name_en === record.nameEn &&
        current.region_name === record.regionName;

      const ownedEvidence = await client.query<{ managed: boolean }>(
        "SELECT EXISTS (" +
        "SELECT 1 FROM gia.country_reference_evidence link " +
        "JOIN gia.evidence_records evidence ON evidence.id = link.evidence_record_id " +
        "WHERE link.country_code = $1 AND evidence.source_id = $2::uuid) AS managed",
        [record.iso2, sourceId],
      );
      if (!sameValues && !ownedEvidence.rows[0]?.managed) {
        throw new CountryReferenceImportError(
          "country_conflict",
          "Country " + record.iso2 + " already has different values from another source. Reconcile its provenance before importing this dataset.",
        );
      }

      if (!sameValues) {
        await client.query(
          "UPDATE gia.countries SET iso_alpha3 = $2, name_en = $3, region_name = $4, updated_at = now() " +
          "WHERE iso_alpha2 = $1",
          [record.iso2, record.iso3, record.nameEn, record.regionName],
        );
        recordsUpdated += 1;
      } else {
        recordsSkipped += 1;
      }
    }

    const links = await client.query(
      "INSERT INTO gia.country_reference_evidence (country_code, field_path, evidence_record_id) " +
      "VALUES ($1, 'iso_alpha2', $2::uuid), ($1, 'iso_alpha3', $2::uuid), " +
      "($1, 'name_en', $2::uuid), ($1, 'region_name', $2::uuid) " +
      "ON CONFLICT DO NOTHING",
      [record.iso2, evidenceRecordId],
    );
    fieldEvidenceLinks += links.rowCount ?? 0;
  }

  const cursorState = JSON.stringify({
    sourceVersion: input.sourceVersion,
    payloadSha256: input.payloadSha256,
    lastCountryCode: records.at(-1)?.iso2 ?? null,
  });
  await client.query(
    "UPDATE gia.data_ingestion_runs SET status = 'succeeded', pages_read = 1, " +
    "records_seen = $2, records_created = $3, records_updated = $4, records_skipped = $5, " +
    "records_failed = 0, finished_at = now(), cursor_after = $6::jsonb " +
    "WHERE id = $1::uuid",
    [ingestionRunId, records.length, recordsCreated, recordsUpdated, recordsSkipped, cursorState],
  );
  await client.query(
    "INSERT INTO gia.source_checkpoints " +
    "(source_id, connector_key, cursor_state, last_attempted_at, last_succeeded_at, consecutive_failures) " +
    "VALUES ($1::uuid, 'reference.countries-list', $2::jsonb, now(), now(), 0) " +
    "ON CONFLICT (source_id, connector_key) DO UPDATE SET cursor_state = EXCLUDED.cursor_state, " +
    "last_attempted_at = now(), last_succeeded_at = now(), consecutive_failures = 0, " +
    "pause_reason = NULL, updated_at = now()",
    [sourceId, cursorState],
  );

  return {
    ingestionRunId,
    evidenceRecordId,
    recordsSeen: records.length,
    recordsCreated,
    recordsUpdated,
    recordsSkipped,
    fieldEvidenceLinks,
  };
}
