import type { Pool, PoolClient } from "pg";
import { getDatabasePool } from "./index.ts";

export type ExternalEntityCandidateInput = {
  entityKind: "game" | "organization_unit";
  sourceExternalId: string;
  sourceUrl: string;
  canonicalName: string;
  candidateData: Record<string, unknown>;
  candidateSha256: string;
};

export type ExternalEntityCandidateStageSummary = {
  inserted: number;
  refreshed: number;
  preservedReviewed: number;
  skipped: number;
};

export class ExternalEntityCandidateError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ExternalEntityCandidateError";
    this.code = code;
  }
}

const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const EXTERNAL_ID_PATTERN = /^[1-9][0-9]{0,15}$/;

function validateCandidate(candidate: ExternalEntityCandidateInput) {
  if (!["game", "organization_unit"].includes(candidate.entityKind)) {
    throw new ExternalEntityCandidateError("invalid_entity_kind", "The external entity kind is not supported.");
  }
  if (!EXTERNAL_ID_PATTERN.test(candidate.sourceExternalId)) {
    throw new ExternalEntityCandidateError("invalid_external_id", "The provider ID must be a positive numeric identifier.");
  }
  if (typeof candidate.canonicalName !== "string" || !candidate.canonicalName.trim() || candidate.canonicalName.length > 300) {
    throw new ExternalEntityCandidateError("invalid_name", "The candidate name must contain 1–300 characters.");
  }
  if (!SHA256_PATTERN.test(candidate.candidateSha256)) {
    throw new ExternalEntityCandidateError("invalid_hash", "The candidate hash must be a lowercase SHA-256 digest.");
  }
  if (!candidate.candidateData || typeof candidate.candidateData !== "object" || Array.isArray(candidate.candidateData)) {
    throw new ExternalEntityCandidateError("invalid_candidate_data", "Candidate metadata must be a JSON object.");
  }

  let encoded: string | undefined;
  try {
    encoded = JSON.stringify(candidate.candidateData);
  } catch {
    throw new ExternalEntityCandidateError("invalid_candidate_data", "Candidate metadata must be JSON serializable.");
  }
  if (typeof encoded !== "string") {
    throw new ExternalEntityCandidateError("invalid_candidate_data", "Candidate metadata must serialize to a JSON object.");
  }
  if (Buffer.byteLength(encoded, "utf8") > 16_384) {
    throw new ExternalEntityCandidateError("candidate_data_too_large", "Candidate metadata must be 16 KiB or smaller.");
  }

  let url: URL;
  try {
    url = new URL(candidate.sourceUrl);
  } catch {
    throw new ExternalEntityCandidateError("invalid_source_url", "The provider URL is not valid.");
  }
  const expectedPath = candidate.entityKind === "game" ? "/games/" : "/companies/";
  if (
    url.protocol !== "https:" ||
    url.hostname !== "www.igdb.com" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.startsWith(expectedPath) ||
    !/^[a-z0-9-]+$/.test(url.pathname.slice(expectedPath.length))
  ) {
    throw new ExternalEntityCandidateError("invalid_source_url", "The provider URL must be a canonical IGDB game or company page.");
  }
}

export async function stageExternalEntityCandidatesOnClient(
  client: PoolClient,
  sourceId: string,
  ingestionRunId: string,
  candidates: readonly ExternalEntityCandidateInput[],
): Promise<ExternalEntityCandidateStageSummary> {
  const summary: ExternalEntityCandidateStageSummary = {
    inserted: 0,
    refreshed: 0,
    preservedReviewed: 0,
    skipped: 0,
  };

  if (!candidates.length) return summary;
  if (candidates.length > 500) {
    throw new ExternalEntityCandidateError("batch_too_large", "A staging page cannot contain more than 500 candidates.");
  }

  const sourceResult = await client.query<{
    redistribution_status: "allowed" | "conditional" | "prohibited" | "unknown";
    enabled: boolean;
    policy_reviewed_at: Date | null;
  }>(
    "SELECT redistribution_status, enabled, policy_reviewed_at FROM gia.data_sources " +
    "WHERE id = $1::uuid FOR KEY SHARE",
    [sourceId],
  );
  const source = sourceResult.rows[0];
  if (!source || !source.enabled || source.policy_reviewed_at === null ||
      !["allowed", "conditional"].includes(source.redistribution_status)) {
    throw new ExternalEntityCandidateError(
      "source_policy_blocked",
      "IGDB staging requires an enabled source with a reviewed allowed or conditional redistribution policy.",
    );
  }

  const run = await client.query<{ id: string }>(
    "SELECT id FROM gia.data_ingestion_runs WHERE id = $1::uuid AND source_id = $2::uuid AND status = 'running' FOR KEY SHARE",
    [ingestionRunId, sourceId],
  );
  if (!run.rows[0]) {
    throw new ExternalEntityCandidateError("ingestion_run_not_found", "The active ingestion run was not found for this source.");
  }

  for (const candidate of candidates) {
    validateCandidate(candidate);
    const evidenceExternalId = candidate.entityKind + ":" + candidate.sourceExternalId;
    const sourceUrl = candidate.sourceUrl;
    const evidenceNote = "IGDB discovery candidate. Treat all fields as unverified research hints; confirm material facts with first-party sources.";
    const evidence = await client.query<{ id: string }>(
      "INSERT INTO gia.evidence_records " +
      "(source_id, evidence_url, source_external_id, evidence_kind, rights_status, payload_sha256, factual_note, observed_at) " +
      "VALUES ($1::uuid, $2, $3, 'reputable_secondary', $4, $5, $6, now()) " +
      "ON CONFLICT (source_id, source_external_id) WHERE source_external_id IS NOT NULL " +
      "DO UPDATE SET evidence_url = EXCLUDED.evidence_url, rights_status = EXCLUDED.rights_status, " +
      "payload_sha256 = EXCLUDED.payload_sha256, factual_note = EXCLUDED.factual_note, observed_at = now() " +
      "RETURNING id::text",
      [
        sourceId,
        sourceUrl,
        evidenceExternalId,
        source.redistribution_status,
        candidate.candidateSha256,
        evidenceNote,
      ],
    );
    const evidenceRecordId = evidence.rows[0]?.id;
    if (!evidenceRecordId) {
      throw new ExternalEntityCandidateError("evidence_write_failed", "The candidate evidence record could not be saved.");
    }

    const existing = await client.query<{ id: string; review_status: string }>(
      "SELECT id::text, review_status FROM gia.external_entity_candidates " +
      "WHERE source_id = $1::uuid AND entity_kind = $2 AND source_external_id = $3 FOR UPDATE",
      [sourceId, candidate.entityKind, candidate.sourceExternalId],
    );

    if (existing.rows[0]) {
      await client.query(
        "UPDATE gia.external_entity_candidates SET source_url = $2, canonical_name = $3, " +
        "candidate_data = $4::jsonb, candidate_sha256 = $5, evidence_record_id = $6::uuid, " +
        "last_seen_ingestion_run_id = $7::uuid, last_seen_at = now(), updated_at = now() WHERE id = $1::uuid",
        [
          existing.rows[0].id,
          sourceUrl,
          candidate.canonicalName.trim(),
          JSON.stringify(candidate.candidateData),
          candidate.candidateSha256,
          evidenceRecordId,
          ingestionRunId,
        ],
      );
      summary.refreshed += 1;
      if (existing.rows[0].review_status !== "pending") summary.preservedReviewed += 1;
      continue;
    }

    await client.query(
      "INSERT INTO gia.external_entity_candidates " +
      "(source_id, entity_kind, source_external_id, source_url, canonical_name, candidate_data, " +
      "candidate_sha256, evidence_record_id, first_seen_ingestion_run_id, last_seen_ingestion_run_id) " +
      "VALUES ($1::uuid, $2, $3, $4, $5, $6::jsonb, $7, $8::uuid, $9::uuid, $9::uuid)",
      [
        sourceId,
        candidate.entityKind,
        candidate.sourceExternalId,
        sourceUrl,
        candidate.canonicalName.trim(),
        JSON.stringify(candidate.candidateData),
        candidate.candidateSha256,
        evidenceRecordId,
        ingestionRunId,
      ],
    );
    summary.inserted += 1;
  }

  return summary;
}

export async function stageExternalEntityCandidates(
  sourceId: string,
  ingestionRunId: string,
  candidates: readonly ExternalEntityCandidateInput[],
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await stageExternalEntityCandidatesOnClient(client, sourceId, ingestionRunId, candidates);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
