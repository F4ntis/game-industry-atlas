import { Pool, type PoolClient } from "pg";
import { getDatabasePool } from "./index.ts";

export type CandidateRole = "developer" | "publisher";

export type SourceImportCandidate = {
  sourceExternalId: string;
  sourceUrl: string;
  canonicalName: string;
  candidateRoles: CandidateRole[];
  candidateData: Record<string, string | string[] | null>;
  candidateSha256: string;
};

export type StageImportResult = {
  inserted: number;
  refreshed: number;
  preservedReviewed: number;
};

type CandidateInputRow = {
  inserted: boolean;
  review_status: "pending" | "approved" | "rejected" | "duplicate";
};

function validateCandidate(candidate: SourceImportCandidate): void {
  if (!/^Q[1-9][0-9]*$/.test(candidate.sourceExternalId)) {
    throw new Error("Candidate source identifier must be a Wikidata QID");
  }
  if (candidate.sourceUrl !== "https://www.wikidata.org/entity/" + candidate.sourceExternalId) {
    throw new Error("Candidate source URL must match its Wikidata QID");
  }
  if (!candidate.canonicalName.trim() || candidate.canonicalName.length > 300) {
    throw new Error("Candidate name must contain 1 to 300 characters");
  }
  if (
    !candidate.candidateRoles.length ||
    candidate.candidateRoles.length > 2 ||
    candidate.candidateRoles.some((role) => role !== "developer" && role !== "publisher")
  ) {
    throw new Error("Candidate roles must contain developer and/or publisher");
  }
  if (!/^[a-f0-9]{64}$/.test(candidate.candidateSha256)) {
    throw new Error("Candidate SHA-256 is invalid");
  }
  if (
    candidate.candidateData === null ||
    typeof candidate.candidateData !== "object" ||
    Array.isArray(candidate.candidateData)
  ) {
    throw new Error("Candidate data must be a JSON object");
  }
  if (Buffer.byteLength(JSON.stringify(candidate.candidateData), "utf8") > 8192) {
    throw new Error("Normalized candidate data exceeds the 8 KiB limit");
  }
}

export async function stageImportCandidatesOnClient(
  client: PoolClient,
  sourceId: string,
  ingestionRunId: string,
  candidates: SourceImportCandidate[],
): Promise<StageImportResult> {
  if (!sourceId || !ingestionRunId) {
    throw new Error("Source and ingestion run IDs are required");
  }
  if (candidates.length > 1000) {
    throw new Error("A single staging batch is limited to 1,000 candidates");
  }
  if (!candidates.length) {
    return { inserted: 0, refreshed: 0, preservedReviewed: 0 };
  }

  const seen = new Set<string>();
  for (const candidate of candidates) {
    validateCandidate(candidate);
    if (seen.has(candidate.sourceExternalId)) {
      throw new Error("A staging batch cannot contain duplicate Wikidata QIDs");
    }
    seen.add(candidate.sourceExternalId);
  }

  const payload = JSON.stringify(candidates.map((candidate) => ({
    source_external_id: candidate.sourceExternalId,
    source_url: candidate.sourceUrl,
    canonical_name: candidate.canonicalName,
    candidate_roles: [...new Set(candidate.candidateRoles)].sort(),
    candidate_data: candidate.candidateData,
    candidate_sha256: candidate.candidateSha256,
  })));

  const result = await client.query<CandidateInputRow>(
    "WITH candidate_input AS (" +
      "SELECT * FROM jsonb_to_recordset($3::jsonb) AS candidate(" +
      "source_external_id text, source_url text, canonical_name text, " +
      "candidate_roles text[], candidate_data jsonb, candidate_sha256 char(64))" +
    "), evidence_upsert AS (" +
      "INSERT INTO gia.evidence_records (" +
      "source_id, evidence_url, source_external_id, evidence_kind, rights_status, payload_sha256, factual_note" +
      ") " +
      "SELECT $1::uuid, candidate.source_url, candidate.source_external_id, " +
      "'other', 'allowed', candidate.candidate_sha256, " +
      "'Wikidata structured-data candidate; review required before canonical publication.' " +
      "FROM candidate_input AS candidate " +
      "ON CONFLICT (source_id, source_external_id) WHERE source_external_id IS NOT NULL " +
      "DO UPDATE SET evidence_url = EXCLUDED.evidence_url, " +
      "rights_status = EXCLUDED.rights_status, payload_sha256 = EXCLUDED.payload_sha256, " +
      "factual_note = EXCLUDED.factual_note, observed_at = now() " +
      "RETURNING id, source_external_id" +
    "), staged AS (" +
      "INSERT INTO gia.source_import_candidates (" +
      "source_id, entity_kind, source_external_id, source_url, canonical_name, candidate_roles, " +
      "candidate_data, candidate_sha256, evidence_record_id, " +
      "first_seen_ingestion_run_id, last_seen_ingestion_run_id" +
      ") " +
      "SELECT $1::uuid, 'organization', candidate.source_external_id, candidate.source_url, " +
      "candidate.canonical_name, candidate.candidate_roles, candidate.candidate_data, " +
      "candidate.candidate_sha256, evidence.id, $2::uuid, $2::uuid " +
      "FROM candidate_input AS candidate " +
      "JOIN evidence_upsert AS evidence USING (source_external_id) " +
      "ON CONFLICT (source_id, entity_kind, source_external_id) DO UPDATE SET " +
      "source_url = CASE WHEN source_import_candidates.review_status = 'pending' " +
      "THEN EXCLUDED.source_url ELSE source_import_candidates.source_url END, " +
      "canonical_name = CASE WHEN source_import_candidates.review_status = 'pending' " +
      "THEN EXCLUDED.canonical_name ELSE source_import_candidates.canonical_name END, " +
      "candidate_roles = CASE WHEN source_import_candidates.review_status = 'pending' " +
      "THEN EXCLUDED.candidate_roles ELSE source_import_candidates.candidate_roles END, " +
      "candidate_data = CASE WHEN source_import_candidates.review_status = 'pending' " +
      "THEN EXCLUDED.candidate_data ELSE source_import_candidates.candidate_data END, " +
      "candidate_sha256 = CASE WHEN source_import_candidates.review_status = 'pending' " +
      "THEN EXCLUDED.candidate_sha256 ELSE source_import_candidates.candidate_sha256 END, " +
      "evidence_record_id = EXCLUDED.evidence_record_id, " +
      "last_seen_ingestion_run_id = EXCLUDED.last_seen_ingestion_run_id, " +
      "last_seen_at = now(), updated_at = now() " +
      "RETURNING (xmax = 0) AS inserted, review_status" +
    ") " +
    "SELECT inserted, review_status FROM staged",
    [sourceId, ingestionRunId, payload],
  );

  const inserted = result.rows.filter((row) => row.inserted).length;
  const preservedReviewed = result.rows.filter(
    (row) => !row.inserted && row.review_status !== "pending",
  ).length;

  return {
    inserted,
    refreshed: result.rows.length - inserted - preservedReviewed,
    preservedReviewed,
  };
}

export async function stageImportCandidates(
  sourceId: string,
  ingestionRunId: string,
  candidates: SourceImportCandidate[],
  pool: Pool = getDatabasePool(),
): Promise<StageImportResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await stageImportCandidatesOnClient(client, sourceId, ingestionRunId, candidates);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
