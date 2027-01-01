#!/usr/bin/env node
import assert from "node:assert/strict";
import pg from "pg";

const { Pool } = pg;
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("DATABASE_URL is required for database smoke tests.");
  process.exit(2);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 1,
  connectionTimeoutMillis: 5_000,
  application_name: "gia-database-smoke-test",
});
const client = await pool.connect();

async function insertId(statement, values = []) {
  const result = await client.query(statement, values);
  return result.rows[0].id;
}

try {
  await client.query("BEGIN");

  const extensions = await client.query(
    "SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') AS postgis_enabled, " +
    "PostGIS_Full_Version() AS postgis_version",
  );
  assert.equal(extensions.rows[0].postgis_enabled, true, "PostGIS extension must be enabled");

  const migrations = await client.query(
    "SELECT migration_id FROM gia.schema_migrations ORDER BY migration_id",
  );
  assert.deepEqual(
    migrations.rows.map((row) => row.migration_id),
    ["001_core.sql", "002_industry_intelligence.sql", "003_source_import_candidates.sql", "004_franchise_graph.sql", "005_candidate_publication.sql", "006_country_reference_evidence.sql", "007_game_lineage_relations.sql", "008_news_editorial_events.sql", "009_game_lineage_bulk_import.sql", "010_igdb_discovery_candidates.sql", "011_external_entity_candidate_review_audit.sql", "012_external_entity_candidate_canonical_links.sql", "013_external_entity_candidate_canonical_publication.sql", "014_data_source_policy_governance.sql", "015_official_page_discovery.sql", "016_official_field_proposals.sql", "017_user_accounts_and_roles.sql", "018_news_editorial_actor_identity.sql", "019_wikidata_candidate_review_identity.sql", "020_api_usage_buckets.sql"],
    "Core, source-import, official field proposal, user access, newsroom identity and Wikidata review identity migrations must be applied",
  );

  const { reserveGgDealsUsage } = await import("../src/api-usage.ts");
  const usageSubjectHash = "ab".repeat(32);
  const firstUsageReservation = await reserveGgDealsUsage(6, usageSubjectHash, client);
  const secondUsageReservation = await reserveGgDealsUsage(5, usageSubjectHash, client);
  assert.equal(firstUsageReservation.allowed, true, "The client usage quota must allow its first reservation.");
  assert.equal(firstUsageReservation.remaining.clientMinute, 4, "The first reservation must reduce the client minute quota.");
  assert.equal(secondUsageReservation.allowed, false, "The client usage quota must reject reservations above its minute limit.");
  assert.equal(secondUsageReservation.remaining.clientMinute, 0, "A rejected request must report no remaining client minute quota.");
  assert.ok(secondUsageReservation.retryAfterSeconds > 0, "A rejected usage reservation must provide a retry interval.");

  const igdbSourceLookup = await client.query(
    "SELECT id::text, enabled, redistribution_status, policy_reviewed_at " +
    "FROM gia.data_sources WHERE source_key = 'igdb-api-v4'",
  );
  assert.equal(igdbSourceLookup.rows.length, 1, "The IGDB connector source must be registered by migration 010.");
  assert.equal(igdbSourceLookup.rows[0]?.enabled, false, "IGDB staging must be disabled until an operator reviews its terms.");
  assert.equal(igdbSourceLookup.rows[0]?.redistribution_status, "unknown");
  assert.equal(igdbSourceLookup.rows[0]?.policy_reviewed_at, null);

  const { listDataSources, listIngestionActivity } = await import("../src/operations.ts");

  const {
    SourceGovernanceError,
    listSourceGovernanceSources,
    listSourcePolicyEvents,
    registerDataSourceOnClient,
    reviewDataSourcePolicyOnClient,
    setDataSourceEnabledOnClient,
  } = await import("../src/source-governance.ts");

  const governedSource = await registerDataSourceOnClient(client, {
    sourceKey: "ci-source-governance",
    displayName: "CI Source Governance Fixture",
    sourceCategory: "official_website",
    baseUrl: "https://source.example.invalid",
    termsUrl: null,
    licenseName: null,
    licenseUrl: null,
    accessModel: "public_page",
    rawRetentionMode: "metadata_only",
    attributionRequired: false,
    attributionText: null,
    rateLimitPerMinute: 60,
  }, "CI source registrar", "Register a synthetic provider for governance integration coverage.");
  const newGovernedSource = await client.query(
    "SELECT enabled, redistribution_status, policy_reviewed_at FROM gia.data_sources WHERE id = $1",
    [governedSource.id],
  );
  assert.equal(newGovernedSource.rows[0]?.enabled, false, "New sources must always start disabled.");
  assert.equal(newGovernedSource.rows[0]?.redistribution_status, "unknown", "New sources must always start with unknown redistribution rights.");
  assert.equal(newGovernedSource.rows[0]?.policy_reviewed_at, null, "Registration must not impersonate a policy review.");

  await assert.rejects(
    () => setDataSourceEnabledOnClient(client, governedSource.id, true, "CI source operator", "Attempt activation before a source policy review."),
    (error) => error instanceof SourceGovernanceError && error.code === "source_policy_blocked",
    "Unreviewed sources must not be enabled.",
  );

  await reviewDataSourcePolicyOnClient(client, governedSource.id, {
    redistributionStatus: "allowed",
    termsUrl: "https://source.example.invalid/terms",
    licenseName: "Synthetic fixture policy",
    licenseUrl: null,
    rawRetentionMode: "hash_only",
    attributionRequired: true,
    attributionText: "Synthetic CI attribution text.",
  }, "CI policy reviewer", "Reviewed the synthetic terms fixture and recorded its test-only rights decision.");
  const reviewedGovernedSource = await client.query(
    "SELECT enabled, redistribution_status, policy_reviewed_at, attribution_required, attribution_text " +
    "FROM gia.data_sources WHERE id = $1",
    [governedSource.id],
  );
  assert.equal(reviewedGovernedSource.rows[0]?.enabled, false, "A policy review must not auto-enable a connector.");
  assert.equal(reviewedGovernedSource.rows[0]?.redistribution_status, "allowed");
  assert.ok(reviewedGovernedSource.rows[0]?.policy_reviewed_at);
  assert.equal(reviewedGovernedSource.rows[0]?.attribution_required, true);
  assert.equal(reviewedGovernedSource.rows[0]?.attribution_text, "Synthetic CI attribution text.");

  await assert.rejects(
    () => reviewDataSourcePolicyOnClient(client, governedSource.id, {
      redistributionStatus: "allowed",
      termsUrl: "https://source.example.invalid/terms",
      licenseName: "Synthetic fixture policy",
      licenseUrl: null,
      rawRetentionMode: "hash_only",
      attributionRequired: true,
      attributionText: null,
    }, "CI policy reviewer", "Try to save a policy that requires attribution without supplying its wording."),
    (error) => error instanceof SourceGovernanceError && error.code === "invalid_request",
    "A policy that requires attribution must include its attribution text.",
  );
  await setDataSourceEnabledOnClient(client, governedSource.id, true, "CI source operator", "Enable the source after the reviewed test policy and attribution were recorded.");
  const activeGovernedSource = await client.query(
    "SELECT enabled FROM gia.data_sources WHERE id = $1",
    [governedSource.id],
  );
  assert.equal(activeGovernedSource.rows[0]?.enabled, true);

  await reviewDataSourcePolicyOnClient(client, governedSource.id, {
    redistributionStatus: "prohibited",
    termsUrl: "https://source.example.invalid/terms",
    licenseName: "Synthetic fixture policy",
    licenseUrl: null,
    rawRetentionMode: "none",
    attributionRequired: false,
    attributionText: null,
  }, "CI policy reviewer", "Updated fixture terms prohibit redistribution and require the source to remain inactive.");
  const prohibitedGovernedSource = await client.query(
    "SELECT enabled, redistribution_status FROM gia.data_sources WHERE id = $1",
    [governedSource.id],
  );
  assert.equal(prohibitedGovernedSource.rows[0]?.enabled, false, "A new policy review must revoke previous activation.");
  assert.equal(prohibitedGovernedSource.rows[0]?.redistribution_status, "prohibited");
  await assert.rejects(
    () => setDataSourceEnabledOnClient(client, governedSource.id, true, "CI source operator", "Attempt to activate a source with prohibited redistribution."),
    (error) => error instanceof SourceGovernanceError && error.code === "source_policy_blocked",
    "Prohibited sources must not be enabled.",
  );

  const governedSources = await listSourceGovernanceSources(client);
  assert.ok(governedSources.some((source) => source.id === governedSource.id));
  const policyEvents = await listSourcePolicyEvents(governedSource.id, client);
  assert.deepEqual(
    policyEvents.map((event) => event.action).sort(),
    ["enabled", "policy_reviewed", "policy_reviewed", "registered"].sort(),
    "Source registration, policy review and activation decisions must be audited.",
  );
  const registrationEvent = policyEvents.find((event) => event.action === "registered");
  assert.equal(registrationEvent?.actorLabel, "CI source registrar");
  assert.equal(registrationEvent?.previousState, null);
  assert.equal(policyEvents.length, 4);

  await client.query("SAVEPOINT source_policy_audit_immutable");
  await assert.rejects(
    () => client.query(
      "UPDATE gia.data_source_policy_events SET rationale = 'Tampered audit record' WHERE source_id = $1",
      [governedSource.id],
    ),
    /append-only/i,
    "Source policy audit records must reject updates.",
  );
  await client.query("ROLLBACK TO SAVEPOINT source_policy_audit_immutable");


  const countryId = await insertId(
    "INSERT INTO gia.countries (iso_alpha2, iso_alpha3, name_en, region_name) " +
    "VALUES ('XZ', 'XZZ', 'Synthetic Test Country', 'Test Region') RETURNING iso_alpha2 AS id",
  );

  const sourceId = await insertId(
    "INSERT INTO gia.data_sources (source_key, display_name, source_category, access_model, " +
    "redistribution_status, raw_retention_mode, license_name, license_url, attribution_required, attribution_text) " +
    "VALUES ('ci-smoke-test', 'CI Synthetic Source', 'manual', 'manual_review', 'allowed', 'none', " +
    "'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/', true, 'CI synthetic source attribution') RETURNING id",
  );

  const evidenceId = await insertId(
    "INSERT INTO gia.evidence_records (source_id, evidence_url, evidence_kind, rights_status, factual_note) " +
    "VALUES ($1, 'https://example.invalid/synthetic-source', 'manual_review', 'allowed', " +
    "'Temporary CI-only test evidence') RETURNING id",
    [sourceId],
  );

  const { seedCountryReferenceOnClient } = await import("../src/country-reference.ts");
  const blockedCountryInput = {
    sourceVersion: "fixture-0",
    evidenceUrl: "https://example.invalid/ci-countries/fixture-0",
    payloadSha256: "d".repeat(64),
    records: [{ iso2: "XY", iso3: "XYZ", nameEn: "Synthetic Reference Country", regionName: "Europe" }],
  };
  await assert.rejects(
    () => seedCountryReferenceOnClient(client, sourceId, blockedCountryInput),
    (error) => error?.code === "source_policy_blocked",
    "Country import must reject a disabled or unreviewed source",
  );

  const countrySourceId = await insertId(
    "INSERT INTO gia.data_sources (source_key, display_name, source_category, access_model, " +
    "redistribution_status, raw_retention_mode, license_name, license_url, attribution_required, " +
    "attribution_text, policy_reviewed_at, enabled) " +
    "VALUES ('ci-country-reference', 'CI Country Reference', 'community', 'public_page', " +
    "'allowed', 'hash_only', 'MIT', 'https://opensource.org/license/mit/', true, " +
    "'Synthetic CI attribution', now(), true) RETURNING id",
  );
  const firstCountryImport = await seedCountryReferenceOnClient(client, countrySourceId, {
    sourceVersion: "fixture-1",
    evidenceUrl: "https://example.invalid/ci-countries/fixture-1",
    payloadSha256: "f".repeat(64),
    records: [{ iso2: "XY", iso3: "XYZ", nameEn: "Synthetic Reference Country", regionName: "Europe" }],
  });
  assert.equal(firstCountryImport.recordsCreated, 1);
  assert.equal(firstCountryImport.recordsUpdated, 0);
  assert.equal(firstCountryImport.recordsSkipped, 0);
  assert.equal(firstCountryImport.fieldEvidenceLinks, 4);

  const repeatedCountryImport = await seedCountryReferenceOnClient(client, countrySourceId, {
    sourceVersion: "fixture-1",
    evidenceUrl: "https://example.invalid/ci-countries/fixture-1",
    payloadSha256: "f".repeat(64),
    records: [{ iso2: "XY", iso3: "XYZ", nameEn: "Synthetic Reference Country", regionName: "Europe" }],
  });
  assert.equal(repeatedCountryImport.recordsCreated, 0);
  assert.equal(repeatedCountryImport.recordsUpdated, 0);
  assert.equal(repeatedCountryImport.recordsSkipped, 1);
  assert.equal(repeatedCountryImport.fieldEvidenceLinks, 0);
  assert.equal(repeatedCountryImport.evidenceRecordId, firstCountryImport.evidenceRecordId);

  const changedCountryImport = await seedCountryReferenceOnClient(client, countrySourceId, {
    sourceVersion: "fixture-2",
    evidenceUrl: "https://example.invalid/ci-countries/fixture-2",
    payloadSha256: "e".repeat(64),
    records: [{ iso2: "XY", iso3: "XYZ", nameEn: "Synthetic Updated Country", regionName: "Asia" }],
  });
  assert.equal(changedCountryImport.recordsCreated, 0);
  assert.equal(changedCountryImport.recordsUpdated, 1);
  assert.equal(changedCountryImport.recordsSkipped, 0);
  assert.equal(changedCountryImport.fieldEvidenceLinks, 4);
  const countryImportRow = await client.query(
    "SELECT iso_alpha3, name_en, region_name FROM gia.countries WHERE iso_alpha2 = 'XY'",
  );
  assert.deepEqual(countryImportRow.rows[0], {
    iso_alpha3: "XYZ",
    name_en: "Synthetic Updated Country",
    region_name: "Asia",
  });
  const countryDirectoryCount = await client.query("SELECT count(*)::int AS total FROM gia.countries");
  assert.equal(countryDirectoryCount.rows[0]?.total, 2, "Country importer should add a reference record without a map location");
  const countryEvidenceCount = await client.query(
    "SELECT count(*)::int AS total FROM gia.country_reference_evidence WHERE country_code = 'XY'",
  );
  assert.equal(countryEvidenceCount.rows[0]?.total, 8, "Each source snapshot should retain its field provenance");
  const countryImportRuns = await client.query(
    "SELECT count(*)::int AS total FROM gia.data_ingestion_runs " +
    "WHERE source_id = $1 AND connector_key = 'reference.countries-list' AND status = 'succeeded'",
    [countrySourceId],
  );
  assert.equal(countryImportRuns.rows[0]?.total, 3);

  const ingestionRunId = await insertId(
    "INSERT INTO gia.data_ingestion_runs (source_id, connector_key, run_kind, status, started_at) " +
    "VALUES ($1, 'ci.wikidata', 'manual', 'running', now()) RETURNING id",
    [sourceId],
  );

  const sourceRegistry = await listDataSources(client);
  const syntheticSource = sourceRegistry.find((source) => source.sourceKey === "ci-smoke-test");
  assert.ok(syntheticSource, "Data source registry should include the synthetic source");
  assert.equal(syntheticSource.licenseName, "CC0 1.0");
  assert.equal(syntheticSource.redistributionStatus, "allowed");
  assert.equal(syntheticSource.enabled, false);

  const activityPage = await listIngestionActivity(
    { query: "ci.wikidata", page: 1, pageSize: 5 },
    client,
  );
  assert.equal(activityPage.total, 1, "Ingestion activity should find the synthetic run");
  assert.equal(activityPage.items[0]?.sourceName, "CI Synthetic Source");
  assert.equal(activityPage.items[0]?.status, "running");
  assert.equal(activityPage.items[0]?.recordsSeen, 0);

  const cityId = await insertId(
    "INSERT INTO gia.cities (country_code, name, centroid, centroid_precision) " +
    "VALUES ($1, 'Synthetic Test City', ST_SetSRID(ST_MakePoint(-0.1276, 51.5072), 4326)::geography, 'city') " +
    "RETURNING id",
    [countryId],
  );

  const legalEntityId = await insertId(
    "INSERT INTO gia.legal_entities (legal_name, jurisdiction_country_code, entity_type) " +
    "VALUES ('Synthetic Test Legal Entity Ltd', $1, 'limited_company') RETURNING id",
    [countryId],
  );

  const studioId = await insertId(
    "INSERT INTO gia.organization_units (legal_entity_id, display_name, canonical_slug, unit_type, operating_status, founded_on, website_url, description) " +
    "VALUES ($1, 'Synthetic Test Studio', 'synthetic-test-studio', 'studio', 'active', DATE '2012-04-03', " +
    "'https://studio.example.invalid', 'A synthetic test studio used only by the database smoke suite.') RETURNING id",
    [legalEntityId],
  );

  const parentOrganizationId = await insertId(
    "INSERT INTO gia.organization_units (display_name, canonical_slug, unit_type, operating_status) " +
    "VALUES ('Synthetic Parent Organization', 'synthetic-parent-organization', 'division', 'active') RETURNING id",
  );
  await client.query(
    "UPDATE gia.organization_units SET parent_organization_unit_id = $1 WHERE id = $2",
    [parentOrganizationId, studioId],
  );

  await client.query(
    "INSERT INTO gia.field_evidence (entity_kind, entity_id, field_path, evidence_record_id, confidence, review_status, reviewed_at) " +
    "VALUES ('organization_unit', $1, 'description', $2, 1.0, 'approved', now()), " +
    "('organization_unit', $1, 'website_url', $2, 1.0, 'approved', now()), " +
    "('organization_unit', $1, 'founded_on', $2, 1.0, 'approved', now())",
    [studioId, evidenceId],
  );

  const { stageImportCandidatesOnClient, listImportCandidates, reviewImportCandidate } = await import("../src/import-candidates.ts");
  const wikidataCandidate = {
    sourceExternalId: "Q90000001",
    sourceUrl: "https://www.wikidata.org/entity/Q90000001",
    canonicalName: "Synthetic Wikidata Candidate",
    candidateRoles: ["developer"],
    candidateData: { countryIso2: "PL", countryName: "Poland", inceptionDate: "2012-04-03" },
    candidateSha256: "a".repeat(64),
  };
  const firstStage = await stageImportCandidatesOnClient(
    client, sourceId, ingestionRunId, [wikidataCandidate],
  );
  assert.deepEqual(firstStage, { inserted: 1, refreshed: 0, preservedReviewed: 0 });

  const candidateLookup = await client.query(
    "SELECT id, review_status FROM gia.source_import_candidates " +
    "WHERE source_id = $1 AND source_external_id = $2",
    [sourceId, wikidataCandidate.sourceExternalId],
  );
  assert.equal(candidateLookup.rows.length, 1);
  assert.equal(candidateLookup.rows[0].review_status, "pending");

  const inboxPage = await listImportCandidates(
    { reviewStatus: "pending", query: "Synthetic Wikidata Candidate", page: 1, pageSize: 5 },
    client,
  );
  assert.equal(inboxPage.total, 1, "Review inbox search should find the staged candidate");
  assert.equal(inboxPage.items[0]?.sourceExternalId, wikidataCandidate.sourceExternalId);
  assert.equal(inboxPage.items[0]?.licenseName, "CC0 1.0");
  const reviewResult = await reviewImportCandidate(
    candidateLookup.rows[0].id,
    {
      reviewStatus: "approved",
      reviewerLabel: "ci-wikidata-reviewer",
      reviewNote: "CI reviewer decision",
      resolvedOrganizationUnitId: studioId,
    },
    client,
  );
  assert.ok(reviewResult, "A pending candidate should accept one review decision");
  assert.equal(reviewResult.reviewStatus, "approved");
  assert.equal(reviewResult.resolvedOrganizationUnitId, studioId);
  assert.equal(reviewResult.reviewedByLabel, "ci-wikidata-reviewer");
  const wikidataReviewEvents = await client.query(
    "SELECT from_status, to_status, reviewer_label, review_note FROM gia.source_import_candidate_review_events WHERE candidate_id = $1 ORDER BY created_at",
    [candidateLookup.rows[0].id],
  );
  assert.deepEqual(wikidataReviewEvents.rows, [{
    from_status: "pending",
    to_status: "approved",
    reviewer_label: "ci-wikidata-reviewer",
    review_note: "CI reviewer decision",
  }], "Wikidata candidate decisions must record the authenticated reviewer.");
  await client.query("SAVEPOINT wikidata_review_audit_immutable");
  await assert.rejects(
    () => client.query(
      "UPDATE gia.source_import_candidate_review_events SET review_note = 'Tampered' WHERE candidate_id = $1",
      [candidateLookup.rows[0].id],
    ),
    /append-only/i,
    "Wikidata review audit events must reject updates.",
  );
  await client.query("ROLLBACK TO SAVEPOINT wikidata_review_audit_immutable");

  const { publishApprovedImportCandidateOnClient } = await import("../src/import-candidates.ts");
  await assert.rejects(
    () => publishApprovedImportCandidateOnClient(client, candidateLookup.rows[0].id),
    (error) => error?.code === "source_policy_blocked",
    "Publication must be blocked while the source is disabled and its policy is unreviewed",
  );
  await client.query(
    "UPDATE gia.data_sources SET enabled = true, policy_reviewed_at = now() WHERE id = $1",
    [sourceId],
  );
  const linkedPublication = await publishApprovedImportCandidateOnClient(client, candidateLookup.rows[0].id);
  assert.equal(linkedPublication.action, "linked");
  assert.equal(linkedPublication.organizationUnitId, studioId);
  assert.equal(linkedPublication.publicationStatus, "published");
  const repeatedPublication = await publishApprovedImportCandidateOnClient(client, candidateLookup.rows[0].id);
  assert.deepEqual(repeatedPublication, linkedPublication, "Publication retry must be idempotent");

  const publishedCandidateList = await listImportCandidates(
    { reviewStatus: "approved", query: "Synthetic Wikidata Candidate" },
    client,
  );
  assert.equal(publishedCandidateList.total, 1);
  assert.equal(publishedCandidateList.items[0]?.publicationStatus, "published");
  assert.equal(publishedCandidateList.items[0]?.publishedOrganizationUnitId, studioId);
  assert.equal(publishedCandidateList.items[0]?.sourceEnabled, true);
  assert.equal(publishedCandidateList.items[0]?.sourcePolicyReviewed, true);
  assert.equal(publishedCandidateList.items[0]?.evidenceRightsStatus, "allowed");
  const publishedExternalId = await client.query(
    "SELECT entity_kind, entity_id FROM gia.external_identifiers WHERE namespace = 'wikidata' AND external_id = $1",
    [wikidataCandidate.sourceExternalId],
  );
  assert.equal(publishedExternalId.rows[0]?.entity_kind, "organization_unit");
  assert.equal(publishedExternalId.rows[0]?.entity_id, studioId);
  const publicationAudit = await client.query(
    "SELECT publication_action FROM gia.candidate_publication_events WHERE candidate_id = $1",
    [candidateLookup.rows[0].id],
  );
  assert.equal(publicationAudit.rows[0]?.publication_action, "linked");

  const pendingInboxAfterDecision = await listImportCandidates(
    { reviewStatus: "pending", query: "Synthetic Wikidata Candidate" },
    client,
  );
  assert.equal(pendingInboxAfterDecision.total, 0, "Reviewed candidates must leave the pending inbox");

  const refreshedSourceCandidate = {
    ...wikidataCandidate,
    canonicalName: "Changed Source Label Must Not Replace Reviewed Name",
    candidateSha256: "b".repeat(64),
  };
  const secondStage = await stageImportCandidatesOnClient(
    client, sourceId, ingestionRunId, [refreshedSourceCandidate],
  );
  assert.deepEqual(secondStage, { inserted: 0, refreshed: 0, preservedReviewed: 1 });

  const preservedCandidate = await client.query(
    "SELECT canonical_name, review_status, review_note, resolved_organization_unit_id, candidate_sha256 " +
    "FROM gia.source_import_candidates WHERE id = $1",
    [candidateLookup.rows[0].id],
  );
  assert.equal(preservedCandidate.rows[0].canonical_name, "Synthetic Wikidata Candidate");
  assert.equal(preservedCandidate.rows[0].review_status, "approved");
  assert.equal(preservedCandidate.rows[0].review_note, "CI reviewer decision");
  assert.equal(preservedCandidate.rows[0].resolved_organization_unit_id, studioId);
  assert.equal(preservedCandidate.rows[0].candidate_sha256.trim(), "a".repeat(64));

  const pendingCandidate = {
    ...wikidataCandidate,
    sourceExternalId: "Q90000002",
    sourceUrl: "https://www.wikidata.org/entity/Q90000002",
    canonicalName: "Synthetic Pending Candidate",
    candidateSha256: "c".repeat(64),
  };
  await stageImportCandidatesOnClient(client, sourceId, ingestionRunId, [pendingCandidate]);
  const refreshedPendingCandidate = {
    ...pendingCandidate,
    canonicalName: "Synthetic Pending Candidate Updated",
    candidateSha256: "d".repeat(64),
  };
  const refreshPendingResult = await stageImportCandidatesOnClient(
    client, sourceId, ingestionRunId, [refreshedPendingCandidate],
  );
  assert.deepEqual(refreshPendingResult, { inserted: 0, refreshed: 1, preservedReviewed: 0 });

  const pendingLookup = await client.query(
    "SELECT id, canonical_name, review_status FROM gia.source_import_candidates WHERE source_id = $1 AND source_external_id = $2",
    [sourceId, pendingCandidate.sourceExternalId],
  );
  assert.equal(pendingLookup.rows[0].canonical_name, "Synthetic Pending Candidate Updated");
  assert.equal(pendingLookup.rows[0].review_status, "pending");
  const rejectedResult = await reviewImportCandidate(
    pendingLookup.rows[0].id,
    { reviewStatus: "rejected", reviewerLabel: "ci-wikidata-reviewer", reviewNote: "Synthetic CI rejection test" },
    client,
  );
  assert.equal(rejectedResult?.reviewStatus, "rejected");
  assert.equal(
    await reviewImportCandidate(pendingLookup.rows[0].id, { reviewStatus: "approved", reviewerLabel: "ci-wikidata-reviewer" }, client),
    null,
    "A reviewed candidate must not accept a second decision",
  );

  const createCandidate = {
    ...wikidataCandidate,
    sourceExternalId: "Q90000003",
    sourceUrl: "https://www.wikidata.org/entity/Q90000003",
    canonicalName: "Synthetic Newly Published Studio",
    candidateRoles: ["developer"],
    candidateData: {},
    candidateSha256: "e".repeat(64),
  };
  await stageImportCandidatesOnClient(client, sourceId, ingestionRunId, [createCandidate]);
  const createCandidateRow = await client.query(
    "SELECT id FROM gia.source_import_candidates WHERE source_id = $1 AND source_external_id = $2",
    [sourceId, createCandidate.sourceExternalId],
  );
  await reviewImportCandidate(
    createCandidateRow.rows[0].id,
    { reviewStatus: "approved", reviewerLabel: "ci-wikidata-reviewer", reviewNote: "Synthetic create-publication test" },
    client,
  );
  const createdPublication = await publishApprovedImportCandidateOnClient(client, createCandidateRow.rows[0].id);
  assert.equal(createdPublication.action, "created");
  const createdOrganization = await client.query(
    "SELECT display_name, canonical_slug, unit_type, operating_status, legal_entity_id, website_url, founded_on " +
    "FROM gia.organization_units WHERE id = $1",
    [createdPublication.organizationUnitId],
  );
  assert.equal(createdOrganization.rows[0]?.display_name, createCandidate.canonicalName);
  assert.match(createdOrganization.rows[0]?.canonical_slug ?? "", /-q90000003$/);
  assert.equal(createdOrganization.rows[0]?.unit_type, "other");
  assert.equal(createdOrganization.rows[0]?.operating_status, "unknown");
  assert.equal(createdOrganization.rows[0]?.legal_entity_id, null);
  assert.equal(createdOrganization.rows[0]?.website_url, null);
  assert.equal(createdOrganization.rows[0]?.founded_on, null);
  const createdRoles = await client.query(
    "SELECT role FROM gia.organization_roles WHERE organization_unit_id = $1",
    [createdPublication.organizationUnitId],
  );
  assert.deepEqual(createdRoles.rows.map((row) => row.role), ["developer"]);
  const createdLocationCount = await client.query(
    "SELECT count(*)::int AS total FROM gia.organization_locations WHERE organization_unit_id = $1",
    [createdPublication.organizationUnitId],
  );
  assert.equal(createdLocationCount.rows[0]?.total, 0, "Candidate publication must not infer an office or map point");

  await client.query(
    "INSERT INTO gia.organization_roles (organization_unit_id, role, is_primary) VALUES ($1, 'developer', true) " +
    "ON CONFLICT (organization_unit_id, role) DO NOTHING",
    [studioId],
  );

  const locationId = await insertId(
    "INSERT INTO gia.organization_locations (organization_unit_id, city_id, location_kind, " +
    "coordinates, coordinate_precision, is_public, evidence_record_id) " +
    "VALUES ($1, $2, 'studio', ST_SetSRID(ST_MakePoint(-0.1276, 51.5072), 4326)::geography, " +
    "'city', true, $3) RETURNING id",
    [studioId, cityId, evidenceId],
  );

  await client.query(
    "INSERT INTO gia.field_evidence (entity_kind, entity_id, field_path, evidence_record_id, confidence, review_status) " +
    "VALUES ('location', $1, 'coordinates', $2, 1.0, 'approved')",
    [locationId, evidenceId],
  );

  const gameId = await insertId(
    "INSERT INTO gia.games (canonical_title, canonical_slug, game_type, development_status, first_announced_on, announcement_date_precision, description, official_website_url) " +
    "VALUES ('Synthetic CI Game', 'synthetic-ci-game', 'video_game', 'announced', DATE '2026-01-15', 'day', " +
    "'Synthetic game description for profile integration tests.', 'https://game.example.invalid') RETURNING id",
  );
  const sequelGameId = await insertId(
    "INSERT INTO gia.games (canonical_title, canonical_slug, game_type, development_status) " +
    "VALUES ('Synthetic CI Sequel', 'synthetic-ci-sequel', 'video_game', 'released') RETURNING id",
  );
  const officialSourceId = await insertId(
    "INSERT INTO gia.data_sources (source_key, display_name, source_category, base_url, terms_url, " +
    "access_model, redistribution_status, raw_retention_mode, policy_reviewed_at, enabled) " +
    "VALUES ('ci-official-site', 'CI Official Website', 'official_website', 'https://studio.example.com', " +
    "'https://studio.example.com/terms', 'public_page', 'allowed', 'metadata_only', now(), true) RETURNING id",
  );
  const officialRunId = await insertId(
    "INSERT INTO gia.data_ingestion_runs (source_id, connector_key, run_kind, status, started_at) " +
    "VALUES ($1, 'official.website-pages', 'manual', 'running', now()) RETURNING id",
    [officialSourceId],
  );
  const {
    OfficialPageDiscoveryError,
    stageOfficialPageObservationsOnClient,
    reviewOfficialPageCandidateOnClient,
    listOfficialPageCandidates,
    listOfficialPageCandidateEvents,
  } = await import("../src/official-pages.ts");
  const {
    OfficialFieldProposalError,
    getEligibleOfficialPageSnapshot,
    createOfficialFieldProposal,
    listOfficialFieldProposals,
    listOfficialFieldProposalEvents,
    reviewOfficialFieldProposal,
    applyOfficialFieldProposal,
  } = await import("../src/official-field-proposals.ts");
  const officialPageSnapshot = {
    pageUrl: "https://studio.example.com/about",
    canonicalUrl: "https://studio.example.com/about",
    title: "Synthetic Official Studio Page",
    description: "A test-only official studio description.",
    publishedAt: "2026-03-02T10:00:00Z",
    modifiedAt: "2026-03-04T11:30:00Z",
    contentSha256: "f".repeat(64),
  };
  await assert.rejects(
    () => stageOfficialPageObservationsOnClient(client, sourceId, ingestionRunId, "organization_unit", studioId, [officialPageSnapshot]),
    (error) => error instanceof OfficialPageDiscoveryError && error.code === "source_policy_blocked",
    "Unreviewed manual discovery sources must not stage official website snapshots.",
  );
  await assert.rejects(
    () => stageOfficialPageObservationsOnClient(client, officialSourceId, officialRunId, "organization_unit", studioId, [{
      ...officialPageSnapshot,
      pageUrl: "https://other.example.com/about",
    }]),
    (error) => error instanceof OfficialPageDiscoveryError && error.code === "invalid_observation",
    "Official page observations must remain on the registered source origin.",
  );

  const firstOfficialStage = await stageOfficialPageObservationsOnClient(
    client, officialSourceId, officialRunId, "organization_unit", studioId, [officialPageSnapshot],
  );
  assert.deepEqual(firstOfficialStage, { inserted: 1, refreshed: 0, preservedReviewed: 0 });
  const officialPending = await listOfficialPageCandidates(
    { status: "pending", entityKind: "organization_unit", query: "Synthetic Official Studio Page", page: 1, pageSize: 10 },
    client,
  );
  assert.equal(officialPending.total, 1, "The official page review queue should find its pending metadata snapshot.");
  const officialCandidateId = officialPending.items[0]?.id;
  const officialEvidenceId = officialPending.items[0]?.evidenceRecordId;
  assert.ok(officialCandidateId);
  assert.ok(officialEvidenceId);
  assert.equal(officialPending.items[0]?.evidenceRightsStatus, "unknown");
  const acceptedOfficialCandidate = await reviewOfficialPageCandidateOnClient(
    client, officialCandidateId, "accepted", "CI official-page reviewer",
    "The synthetic official website fixture was checked and its metadata is approved as evidence only.",
  );
  assert.deepEqual(acceptedOfficialCandidate, { id: officialCandidateId, reviewStatus: "accepted" });
  const officialEvidenceRights = await client.query(
    "SELECT rights_status, evidence_kind FROM gia.evidence_records WHERE id = $1::uuid",
    [officialEvidenceId],
  );
  assert.equal(officialEvidenceRights.rows[0]?.rights_status, "allowed");
  assert.equal(officialEvidenceRights.rows[0]?.evidence_kind, "official_page");

  const acceptedOfficialList = await listOfficialPageCandidates(
    { status: "accepted", query: "Synthetic Official Studio Page" },
    client,
  );
  assert.equal(acceptedOfficialList.total, 1);
  assert.equal(acceptedOfficialList.items[0]?.reviewedByLabel, "CI official-page reviewer");
  const repeatedOfficialStage = await stageOfficialPageObservationsOnClient(
    client, officialSourceId, officialRunId, "organization_unit", studioId, [officialPageSnapshot],
  );
  assert.deepEqual(repeatedOfficialStage, { inserted: 0, refreshed: 0, preservedReviewed: 1 });
  const preservedOfficialEvidence = await client.query(
    "SELECT rights_status FROM gia.evidence_records WHERE id = $1::uuid",
    [officialEvidenceId],
  );
  assert.equal(preservedOfficialEvidence.rows[0]?.rights_status, "allowed");
  const unchangedCanonicalStudio = await client.query(
    "SELECT display_name, description FROM gia.organization_units WHERE id = $1::uuid",
    [studioId],
  );
  assert.equal(unchangedCanonicalStudio.rows[0]?.display_name, "Synthetic Test Studio");
  assert.equal(
    unchangedCanonicalStudio.rows[0]?.description,
    "A synthetic test studio used only by the database smoke suite.",
    "Accepting official metadata must not change canonical fields.",
  );

  const eligibleFieldSnapshot = await getEligibleOfficialPageSnapshot(officialCandidateId, client);
  assert.equal(eligibleFieldSnapshot.entityName, "Synthetic Test Studio");
  assert.equal(eligibleFieldSnapshot.fields.some((field) => field.fieldPath === "website_url"), true);
  assert.equal(eligibleFieldSnapshot.fields.some((field) => field.fieldPath === "description"), true);
  assert.equal(eligibleFieldSnapshot.fields.some((field) => field.fieldPath === "founded_on"), false,
    "Official-page metadata must not infer fields it does not explicitly extract.");

  const websiteProposal = await createOfficialFieldProposal({
    candidateId: officialCandidateId,
    fieldPath: "website_url",
    submittedByLabel: "CI field proposal submitter",
    rationale: "The accepted official page supplies the organization's public website URL.",
  }, client);
  assert.equal(websiteProposal.status, "pending_review");
  const stagedWebsiteProposal = await listOfficialFieldProposals(
    { status: "pending_review", entityKind: "organization_unit", query: "Synthetic Test Studio" },
    client,
  );
  assert.equal(stagedWebsiteProposal.total, 1);
  assert.equal(stagedWebsiteProposal.items[0]?.proposedValue, "https://studio.example.com/about");
  assert.equal(stagedWebsiteProposal.items[0]?.currentValue, "https://studio.example.invalid",
    "The proposal must preserve the canonical field value captured at submission.");

  await assert.rejects(
    () => reviewOfficialFieldProposal(
      websiteProposal.id, "approved", "CI field proposal submitter",
      "A submitter must not approve their own field proposal.",
      client,
    ),
    (error) => error instanceof OfficialFieldProposalError && error.code === "independent_actor_required",
    "The workflow must require an independent reviewer.",
  );
  const approvedWebsiteProposal = await reviewOfficialFieldProposal(
    websiteProposal.id,
    "approved",
    "CI field proposal reviewer",
    "The accepted first-party page verifies this organization's public website.",
    client,
  );
  assert.equal(approvedWebsiteProposal.status, "approved");
  const appliedWebsiteProposal = await applyOfficialFieldProposal(
    websiteProposal.id,
    "CI field proposal applier",
    "Apply the separately reviewed official website field update.",
    client,
  );
  assert.equal(appliedWebsiteProposal.status, "applied");
  const updatedStudioWebsite = await client.query(
    "SELECT website_url FROM gia.organization_units WHERE id = $1::uuid",
    [studioId],
  );
  assert.equal(updatedStudioWebsite.rows[0]?.website_url, "https://studio.example.com/about");
  const websiteFieldEvidence = await client.query(
    "SELECT review_status, evidence_record_id FROM gia.field_evidence " +
    "WHERE entity_kind = 'organization_unit' AND entity_id = $1::uuid AND field_path = 'website_url' " +
    "AND evidence_record_id = $2::uuid",
    [studioId, officialEvidenceId],
  );
  assert.equal(websiteFieldEvidence.rows.length, 1);
  assert.equal(websiteFieldEvidence.rows[0]?.review_status, "approved");
  assert.equal(websiteFieldEvidence.rows[0]?.evidence_record_id, officialEvidenceId);
  const websiteChangeEvent = await client.query(
    "SELECT change_kind, field_path, old_value, new_value, source_evidence_id, actor_kind " +
    "FROM gia.entity_change_events WHERE entity_kind = 'organization_unit' AND entity_id = $1::uuid " +
    "AND field_path = 'website_url'",
    [studioId],
  );
  assert.equal(websiteChangeEvent.rows.length, 1);
  assert.equal(websiteChangeEvent.rows[0]?.change_kind, "field_updated");
  assert.equal(websiteChangeEvent.rows[0]?.old_value, "https://studio.example.invalid");
  assert.equal(websiteChangeEvent.rows[0]?.new_value, "https://studio.example.com/about");
  assert.equal(websiteChangeEvent.rows[0]?.source_evidence_id, officialEvidenceId);
  assert.equal(websiteChangeEvent.rows[0]?.actor_kind, "human");
  const websiteProposalEvents = await listOfficialFieldProposalEvents(websiteProposal.id, client);
  assert.deepEqual(
    websiteProposalEvents.map((event) => event.action).sort(),
    ["applied", "approved", "staged"].sort(),
  );
  const appliedWebsiteList = await listOfficialFieldProposals(
    { status: "applied", entityKind: "organization_unit" },
    client,
  );
  assert.equal(appliedWebsiteList.total, 1);
  assert.equal(appliedWebsiteList.items[0]?.appliedByLabel, "CI field proposal applier");
  await client.query("SAVEPOINT official_field_proposal_audit_immutable");
  await assert.rejects(
    () => client.query(
      "UPDATE gia.official_field_proposal_events SET rationale = 'Tampered field proposal audit' WHERE proposal_id = $1::uuid",
      [websiteProposal.id],
    ),
    /append-only/i,
    "Official field proposal event history must reject updates.",
  );
  await client.query("ROLLBACK TO SAVEPOINT official_field_proposal_audit_immutable");

  const staleDescriptionProposal = await createOfficialFieldProposal({
    candidateId: officialCandidateId,
    fieldPath: "description",
    submittedByLabel: "CI stale proposal submitter",
    rationale: "The accepted official page contains a short organization description.",
  }, client);
  await reviewOfficialFieldProposal(
    staleDescriptionProposal.id,
    "approved",
    "CI stale proposal reviewer",
    "The official page description is suitable for a draft field update.",
    client,
  );
  await client.query(
    "UPDATE gia.organization_units SET description = 'A newer human-edited description.' WHERE id = $1::uuid",
    [studioId],
  );
  const staleApply = await applyOfficialFieldProposal(
    staleDescriptionProposal.id,
    "CI stale proposal applier",
    "Attempt the stale proposal to verify optimistic concurrency protection.",
    client,
  );
  assert.equal(staleApply.status, "stale");
  const preservedNewerDescription = await client.query(
    "SELECT description FROM gia.organization_units WHERE id = $1::uuid",
    [studioId],
  );
  assert.equal(
    preservedNewerDescription.rows[0]?.description,
    "A newer human-edited description.",
    "A stale field proposal must never overwrite a newer canonical edit.",
  );
  const staleProposalEvents = await listOfficialFieldProposalEvents(staleDescriptionProposal.id, client);
  assert.deepEqual(
    staleProposalEvents.map((event) => event.action).sort(),
    ["approved", "staged", "stale"].sort(),
  );
  const descriptionEvidenceCount = await client.query(
    "SELECT count(*)::int AS total FROM gia.field_evidence " +
    "WHERE entity_kind = 'organization_unit' AND entity_id = $1::uuid AND field_path = 'description' " +
    "AND evidence_record_id = $2::uuid",
    [studioId, officialEvidenceId],
  );
  assert.equal(descriptionEvidenceCount.rows[0]?.total, 0,
    "A stale proposal must not attach field evidence to the newer description.");
  await client.query(
    "DELETE FROM gia.entity_change_events WHERE entity_kind = 'organization_unit' AND entity_id = $1::uuid " +
    "AND field_path = 'website_url' AND source_evidence_id = $2::uuid",
    [studioId, officialEvidenceId],
  );
  await client.query(
    "DELETE FROM gia.field_evidence WHERE entity_kind = 'organization_unit' AND entity_id = $1::uuid " +
    "AND evidence_record_id = $2::uuid AND field_path = 'website_url'",
    [studioId, officialEvidenceId],
  );
  await client.query(
    "UPDATE gia.organization_units SET website_url = 'https://studio.example.invalid', " +
    "description = 'A synthetic test studio used only by the database smoke suite.' WHERE id = $1::uuid",
    [studioId],
  );

  const changedOfficialSnapshot = {
    ...officialPageSnapshot,
    title: "Updated Synthetic Official Studio Page",
    contentSha256: "e".repeat(64),
  };
  const changedOfficialStage = await stageOfficialPageObservationsOnClient(
    client, officialSourceId, officialRunId, "organization_unit", studioId, [changedOfficialSnapshot],
  );
  assert.deepEqual(changedOfficialStage, { inserted: 1, refreshed: 0, preservedReviewed: 0 });
  const newOfficialPending = await listOfficialPageCandidates(
    { status: "pending", query: "Updated Synthetic Official Studio Page" },
    client,
  );
  assert.equal(newOfficialPending.total, 1, "A new page hash should create a new pending version.");
  assert.equal(newOfficialPending.items[0]?.evidenceRightsStatus, "unknown");
  await reviewOfficialPageCandidateOnClient(
    client,
    newOfficialPending.items[0].id,
    "rejected",
    "CI official-page reviewer",
    "Reject the changed synthetic page snapshot for audit coverage only.",
  );
  const rejectedOfficial = await listOfficialPageCandidates(
    { status: "rejected", query: "Updated Synthetic Official Studio Page" },
    client,
  );
  assert.equal(rejectedOfficial.total, 1);
  assert.equal(rejectedOfficial.items[0]?.evidenceRightsStatus, "unknown");
  const officialEvents = await listOfficialPageCandidateEvents(officialCandidateId, client);
  assert.deepEqual(
    officialEvents.map((event) => event.action).sort(),
    ["accepted", "refreshed", "staged"].sort(),
  );
  assert.equal(officialEvents.find((event) => event.action === "accepted")?.actorLabel, "CI official-page reviewer");
  assert.equal(
    await reviewOfficialPageCandidateOnClient(
      client, officialCandidateId, "rejected", "CI official-page reviewer",
      "A second decision must not replace the first review.",
    ).then(() => false).catch((error) => error?.code === "already_reviewed"),
    true,
    "Official page review decisions must be one-time.",
  );
  await client.query("SAVEPOINT official_page_audit_immutable");
  await assert.rejects(
    () => client.query(
      "UPDATE gia.official_page_candidate_events SET rationale = 'Tampered official page audit' WHERE candidate_id = $1::uuid",
      [officialCandidateId],
    ),
    /append-only/i,
    "Official page event history must reject updates.",
  );
  await client.query("ROLLBACK TO SAVEPOINT official_page_audit_immutable");

  const igdbSourceId = igdbSourceLookup.rows[0].id;
  const { stageExternalEntityCandidatesOnClient } = await import("../src/external-candidates.ts");
  const igdbRunId = await insertId(
    "INSERT INTO gia.data_ingestion_runs (source_id, connector_key, run_kind, status, started_at) " +
    "VALUES ($1, 'igdb.discovery', 'manual', 'running', now()) RETURNING id",
    [igdbSourceId],
  );
  const igdbGameCandidate = {
    entityKind: "game",
    sourceExternalId: "501",
    sourceUrl: "https://www.igdb.com/games/ci-igdb-game",
    canonicalName: "CI IGDB Game",
    candidateData: { provider: "IGDB", slug: "ci-igdb-game", platforms: [{ id: 6, name: "PC" }] },
    candidateSha256: "a".repeat(64),
  };
  const igdbCompanyCandidate = {
    entityKind: "organization_unit",
    sourceExternalId: "901",
    sourceUrl: "https://www.igdb.com/companies/ci-igdb-company",
    canonicalName: "CI IGDB Company",
    candidateData: { provider: "IGDB", slug: "ci-igdb-company", websiteCandidates: ["https://company.example.invalid/"] },
    candidateSha256: "b".repeat(64),
  };
  const igdbNewGameCandidate = {
    entityKind: "game",
    sourceExternalId: "502",
    sourceUrl: "https://www.igdb.com/games/ci-igdb-new-game",
    canonicalName: "CI IGDB New Game",
    candidateData: { provider: "IGDB", slug: "ci-igdb-new-game", unverifiedReleaseDate: "2026-05-01" },
    candidateSha256: "d".repeat(64),
  };
  const igdbNewCompanyCandidate = {
    entityKind: "organization_unit",
    sourceExternalId: "902",
    sourceUrl: "https://www.igdb.com/companies/ci-igdb-new-company",
    canonicalName: "CI IGDB New Company",
    candidateData: { provider: "IGDB", slug: "ci-igdb-new-company", websiteCandidates: ["https://unverified.example.invalid/"] },
    candidateSha256: "e".repeat(64),
  };
  await assert.rejects(
    () => stageExternalEntityCandidatesOnClient(client, igdbSourceId, igdbRunId, [igdbGameCandidate]),
    (error) => error?.code === "source_policy_blocked",
    "IGDB staging must stay blocked until source terms and redistribution policy are reviewed.",
  );
  await client.query(
    "UPDATE gia.data_sources SET enabled = true, redistribution_status = 'allowed', " +
    "policy_reviewed_at = now() WHERE id = $1::uuid",
    [igdbSourceId],
  );
  const firstIgdbStage = await stageExternalEntityCandidatesOnClient(
    client,
    igdbSourceId,
    igdbRunId,
    [igdbGameCandidate, igdbCompanyCandidate, igdbNewGameCandidate, igdbNewCompanyCandidate],
  );
  assert.deepEqual(firstIgdbStage, { inserted: 4, refreshed: 0, preservedReviewed: 0, skipped: 0 });

  const igdbCandidateBeforeReview = await client.query(
    "SELECT id::text, review_status, first_seen_ingestion_run_id::text " +
    "FROM gia.external_entity_candidates WHERE source_id = $1::uuid AND entity_kind = 'game' AND source_external_id = '501'",
    [igdbSourceId],
  );
  assert.equal(igdbCandidateBeforeReview.rows[0]?.review_status, "pending");
  const igdbCandidateId = igdbCandidateBeforeReview.rows[0]?.id;
  await client.query(
    "UPDATE gia.external_entity_candidates SET review_status = 'approved', reviewed_at = now(), " +
    "reviewed_by_label = 'CI first-party reviewer', review_note = 'Synthetic first-party verification completed' " +
    "WHERE id = $1::uuid",
    [igdbCandidateId],
  );
  await client.query(
    "INSERT INTO gia.external_entity_candidate_review_events " +
    "(candidate_id, from_status, to_status, reviewer_label, review_note) " +
    "VALUES ($1::uuid, 'pending', 'approved', 'CI first-party reviewer', 'Synthetic first-party verification completed')",
    [igdbCandidateId],
  );

  const igdbRefreshRunId = await insertId(
    "INSERT INTO gia.data_ingestion_runs (source_id, connector_key, run_kind, status, started_at) " +
    "VALUES ($1, 'igdb.discovery', 'incremental', 'running', now()) RETURNING id",
    [igdbSourceId],
  );
  const refreshedGameCandidate = {
    ...igdbGameCandidate,
    canonicalName: "CI IGDB Game Refreshed",
    candidateData: { provider: "IGDB", slug: "ci-igdb-game", platforms: [{ id: 6, name: "PC" }, { id: 167, name: "PlayStation 5" }] },
    candidateSha256: "c".repeat(64),
  };
  const igdbRefresh = await stageExternalEntityCandidatesOnClient(
    client,
    igdbSourceId,
    igdbRefreshRunId,
    [refreshedGameCandidate],
  );
  assert.deepEqual(igdbRefresh, { inserted: 0, refreshed: 1, preservedReviewed: 1, skipped: 0 });

  const {
    listExternalEntityCandidates,
    reviewExternalEntityCandidateOnClient,
    linkExternalEntityCandidateOnClient,
    searchExternalEntityLinkEvidence,
    searchExternalEntityLinkTargets,
  } = await import("../src/external-candidates.ts");
  const {
    listExternalPublicationCandidates,
    searchExternalPublicationEvidence,
    createExternalCanonicalDraftOnClient,
    listExternalCanonicalDrafts,
    reviewExternalCanonicalDraftOnClient,
    publishExternalCanonicalDraftOnClient,
  } = await import("../src/external-publication.ts");

  const igdbLinkEvidenceSourceId = await insertId(
    "INSERT INTO gia.data_sources (source_key, display_name, source_category, access_model, " +
    "redistribution_status, raw_retention_mode, license_name, policy_reviewed_at, enabled) " +
    "VALUES ('ci-igdb-link-evidence', 'CI Manual Verification Evidence', 'manual', 'manual_review', " +
    "'allowed', 'none', 'CI-only evidence', now(), true) RETURNING id",
  );
  const gameLinkEvidenceId = await insertId(
    "INSERT INTO gia.evidence_records (source_id, evidence_url, evidence_kind, rights_status, factual_note) " +
    "VALUES ($1, 'https://example.invalid/first-party/game-link', 'manual_review', 'allowed', " +
    "'Synthetic manual verification of this IGDB game identifier') RETURNING id",
    [igdbLinkEvidenceSourceId],
  );
  const companyLinkEvidenceId = await insertId(
    "INSERT INTO gia.evidence_records (source_id, evidence_url, evidence_kind, rights_status, factual_note) " +
    "VALUES ($1, 'https://example.invalid/first-party/company-link', 'manual_review', 'allowed', " +
    "'Synthetic manual verification of this IGDB company identifier') RETURNING id",
    [igdbLinkEvidenceSourceId],
  );

  const createPublicationEvidence = async (slug, note) => insertId(
    "INSERT INTO gia.evidence_records (source_id, evidence_url, evidence_kind, rights_status, factual_note) " +
    "VALUES ($1, $2, 'manual_review', 'allowed', $3) RETURNING id",
    [igdbLinkEvidenceSourceId, "https://example.invalid/canonical-publication/" + slug, note],
  );
  const gamePublicationEvidence = {
    canonical_title: await createPublicationEvidence("game-title", "Synthetic first-party evidence for the canonical game title."),
    game_type: await createPublicationEvidence("game-type", "Synthetic first-party evidence for game classification."),
    development_status: await createPublicationEvidence("game-status", "Synthetic first-party evidence for development status."),
    first_announced_on: await createPublicationEvidence("game-announced-on", "Synthetic first-party evidence for the announcement date."),
    announcement_date_precision: await createPublicationEvidence("game-date-precision", "Synthetic evidence for the announcement date precision."),
    description: await createPublicationEvidence("game-description", "Synthetic first-party source supporting the game description."),
    official_website_url: await createPublicationEvidence("game-website", "Synthetic first-party source supporting the official game website."),
  };
  const companyPublicationEvidence = {
    display_name: await createPublicationEvidence("company-name", "Synthetic first-party evidence for the canonical company name."),
    "roles.developer": await createPublicationEvidence("company-developer-role", "Synthetic first-party evidence that this company develops games."),
    "roles.publisher": await createPublicationEvidence("company-publisher-role", "Synthetic first-party evidence that this company publishes games."),
  };

  const newGameCandidateRow = await client.query(
    "SELECT id::text, evidence_record_id::text FROM gia.external_entity_candidates " +
    "WHERE source_id = $1::uuid AND entity_kind = 'game' AND source_external_id = '502'",
    [igdbSourceId],
  );
  const newCompanyCandidateRow = await client.query(
    "SELECT id::text, evidence_record_id::text FROM gia.external_entity_candidates " +
    "WHERE source_id = $1::uuid AND entity_kind = 'organization_unit' AND source_external_id = '902'",
    [igdbSourceId],
  );
  assert.equal(newGameCandidateRow.rows.length, 1);
  assert.equal(newCompanyCandidateRow.rows.length, 1);
  const newGameCandidateId = newGameCandidateRow.rows[0].id;
  const newCompanyCandidateId = newCompanyCandidateRow.rows[0].id;

  await reviewExternalEntityCandidateOnClient(client, {
    candidateId: newGameCandidateId,
    reviewStatus: "approved",
    reviewerLabel: "CI game research reviewer",
    reviewNote: "Synthetic approved unmatched game candidate.",
  });
  await reviewExternalEntityCandidateOnClient(client, {
    candidateId: newCompanyCandidateId,
    reviewStatus: "approved",
    reviewerLabel: "CI company research reviewer",
    reviewNote: "Synthetic approved unmatched company candidate.",
  });

  const publicationEvidenceSearch = await searchExternalPublicationEvidence("canonical-publication/game-title", client);
  assert.equal(publicationEvidenceSearch.length, 1);
  assert.equal(publicationEvidenceSearch[0]?.id, gamePublicationEvidence.canonical_title);

  const publicationCandidates = await listExternalPublicationCandidates({
    entityKind: "game",
    query: "CI IGDB New Game",
    page: 1,
    pageSize: 10,
  }, client);
  assert.equal(publicationCandidates.total, 1);
  assert.equal(publicationCandidates.items[0]?.id, newGameCandidateId);
  assert.equal(publicationCandidates.items[0]?.sourceRedistributionStatus, "allowed");

  const gameDraftData = {
    canonicalTitle: "CI Canonical Publication Game",
    gameType: "video_game",
    developmentStatus: "announced",
    firstAnnouncedOn: "2026-04-15",
    announcementDatePrecision: "day",
    description: "A synthetic first-party verified game for the canonical publication smoke test.",
    officialWebsiteUrl: "https://canonical-game.example.invalid/",
  };
  await assert.rejects(
    () => createExternalCanonicalDraftOnClient(client, {
      candidateId: newGameCandidateId,
      entityKind: "game",
      draftData: gameDraftData,
      fieldEvidence: { canonical_title: gamePublicationEvidence.canonical_title },
      submittedByLabel: "CI game submitter",
    }),
    (error) => error?.code === "missing_field_evidence",
    "Every populated game field must have a separate evidence mapping.",
  );
  await assert.rejects(
    () => createExternalCanonicalDraftOnClient(client, {
      candidateId: newGameCandidateId,
      entityKind: "game",
      draftData: { canonicalTitle: "CI Canonical Publication Game" },
      fieldEvidence: { canonical_title: newGameCandidateRow.rows[0].evidence_record_id },
      submittedByLabel: "CI game submitter",
    }),
    (error) => error?.code === "field_evidence_blocked",
    "An IGDB candidate's own secondary evidence must not support canonical creation.",
  );
  const gameDraft = await createExternalCanonicalDraftOnClient(client, {
    candidateId: newGameCandidateId,
    entityKind: "game",
    draftData: gameDraftData,
    fieldEvidence: gamePublicationEvidence,
    submittedByLabel: "CI game submitter",
  });
  assert.equal(gameDraft.status, "pending_review");
  assert.equal(gameDraft.canonicalName, "CI Canonical Publication Game");
  const pendingPublicationDrafts = await listExternalCanonicalDrafts({ status: "pending_review" }, client);
  assert.ok(pendingPublicationDrafts.some((draft) => draft.id === gameDraft.id));
  await assert.rejects(
    () => reviewExternalCanonicalDraftOnClient(client, {
      draftId: gameDraft.id,
      decision: "approved",
      reviewerLabel: "CI game submitter",
    }),
    (error) => error?.code === "independent_review_required",
    "The publication submitter must not approve their own draft.",
  );
  const approvedGameDraft = await reviewExternalCanonicalDraftOnClient(client, {
    draftId: gameDraft.id,
    decision: "approved",
    reviewerLabel: "CI game independent reviewer",
    reviewNote: "All seven game fields were checked against distinct synthetic first-party evidence.",
  });
  assert.equal(approvedGameDraft.decision, "approved");
  await assert.rejects(
    () => publishExternalCanonicalDraftOnClient(client, {
      draftId: gameDraft.id,
      publisherLabel: "CI game independent reviewer",
    }),
    (error) => error?.code === "independent_publication_required",
    "Publication must be a separate actor decision from submission and review.",
  );
  const publishedGame = await publishExternalCanonicalDraftOnClient(client, {
    draftId: gameDraft.id,
    publisherLabel: "CI game publisher",
  });
  assert.equal(publishedGame.entityKind, "game");
  assert.equal(publishedGame.canonicalName, "CI Canonical Publication Game");
  const publishedGameRecord = await client.query(
    "SELECT canonical_title, game_type, development_status, first_announced_on::text, announcement_date_precision, " +
    "description, official_website_url FROM gia.games WHERE id = $1::uuid",
    [publishedGame.canonicalEntityId],
  );
  assert.equal(publishedGameRecord.rows[0]?.canonical_title, gameDraftData.canonicalTitle);
  assert.equal(publishedGameRecord.rows[0]?.game_type, "video_game");
  assert.equal(publishedGameRecord.rows[0]?.development_status, "announced");
  assert.equal(publishedGameRecord.rows[0]?.first_announced_on, "2026-04-15");
  assert.equal(publishedGameRecord.rows[0]?.announcement_date_precision, "day");
  assert.equal(publishedGameRecord.rows[0]?.description, gameDraftData.description);
  assert.equal(publishedGameRecord.rows[0]?.official_website_url, gameDraftData.officialWebsiteUrl);
  const publishedGameEvidence = await client.query(
    "SELECT field_path, evidence_record_id::text, review_status FROM gia.field_evidence " +
    "WHERE entity_kind = 'game' AND entity_id = $1::uuid ORDER BY field_path",
    [publishedGame.canonicalEntityId],
  );
  assert.equal(publishedGameEvidence.rows.length, 7);
  assert.ok(publishedGameEvidence.rows.every((row) => row.review_status === "approved"));
  const gamePublicationAudit = await client.query(
    "SELECT entity_kind, canonical_entity_id::text, external_identifier_id::text, name_evidence_record_id::text, published_by_label " +
    "FROM gia.external_entity_candidate_publications WHERE candidate_id = $1::uuid",
    [newGameCandidateId],
  );
  assert.equal(gamePublicationAudit.rows.length, 1);
  assert.equal(gamePublicationAudit.rows[0]?.canonical_entity_id, publishedGame.canonicalEntityId);
  assert.equal(gamePublicationAudit.rows[0]?.published_by_label, "CI game publisher");
  const publishedGameAgain = await publishExternalCanonicalDraftOnClient(client, {
    draftId: gameDraft.id,
    publisherLabel: "CI retry publisher",
  });
  assert.equal(publishedGameAgain.canonicalEntityId, publishedGame.canonicalEntityId);
  assert.equal((await listExternalCanonicalDrafts({ status: "published" }, client)).some((draft) => draft.id === gameDraft.id), true);
  assert.equal((await listExternalPublicationCandidates({ entityKind: "game", page: 1, pageSize: 20 }, client)).items.some((item) => item.id === newGameCandidateId), false);

  const companyDraft = await createExternalCanonicalDraftOnClient(client, {
    candidateId: newCompanyCandidateId,
    entityKind: "organization_unit",
    draftData: {
      displayName: "CI Canonical Publication Studio",
      roles: ["developer", "publisher"],
    },
    fieldEvidence: companyPublicationEvidence,
    submittedByLabel: "CI company submitter",
  });
  const approvedCompanyDraft = await reviewExternalCanonicalDraftOnClient(client, {
    draftId: companyDraft.id,
    decision: "approved",
    reviewerLabel: "CI company independent reviewer",
    reviewNote: "The company name and both roles have separate supporting evidence.",
  });
  assert.equal(approvedCompanyDraft.decision, "approved");
  const publishedCompany = await publishExternalCanonicalDraftOnClient(client, {
    draftId: companyDraft.id,
    publisherLabel: "CI company publisher",
  });
  assert.equal(publishedCompany.entityKind, "organization_unit");
  assert.equal(publishedCompany.canonicalName, "CI Canonical Publication Studio");
  const publishedCompanyRoles = await client.query(
    "SELECT role, is_primary FROM gia.organization_roles WHERE organization_unit_id = $1::uuid ORDER BY role",
    [publishedCompany.canonicalEntityId],
  );
  assert.deepEqual(publishedCompanyRoles.rows.map((row) => row.role), ["developer", "publisher"]);
  assert.equal(publishedCompanyRoles.rows.filter((row) => row.is_primary).length, 1);
  const publishedCompanyEvidence = await client.query(
    "SELECT field_path, review_status FROM gia.field_evidence WHERE entity_kind = 'organization_unit' AND entity_id = $1::uuid ORDER BY field_path",
    [publishedCompany.canonicalEntityId],
  );
  assert.equal(publishedCompanyEvidence.rows.length, 3);
  assert.ok(publishedCompanyEvidence.rows.every((row) => row.review_status === "approved"));
  const companyPublicationAudit = await client.query(
    "SELECT entity_kind, canonical_entity_id::text, published_by_label FROM gia.external_entity_candidate_publications WHERE candidate_id = $1::uuid",
    [newCompanyCandidateId],
  );
  assert.equal(companyPublicationAudit.rows.length, 1);
  assert.equal(companyPublicationAudit.rows[0]?.canonical_entity_id, publishedCompany.canonicalEntityId);
  assert.equal(companyPublicationAudit.rows[0]?.published_by_label, "CI company publisher");
  

  const igdbOnlyEvidence = await client.query(
    "SELECT evidence_record_id::text FROM gia.external_entity_candidates WHERE id = $1::uuid",
    [igdbCandidateId],
  );
  await assert.rejects(
    () => linkExternalEntityCandidateOnClient(client, {
      candidateId: igdbCandidateId,
      canonicalEntityId: gameId,
      evidenceRecordId: igdbOnlyEvidence.rows[0].evidence_record_id,
      reviewerLabel: "CI rejected evidence linker",
    }),
    (error) => error?.code === "link_evidence_blocked",
    "The candidate's own IGDB evidence must not be sufficient to link it to a canonical entity.",
  );

  await client.query(
    "UPDATE gia.data_sources SET enabled = false WHERE id = $1::uuid",
    [igdbSourceId],
  );
  await assert.rejects(
    () => linkExternalEntityCandidateOnClient(client, {
      candidateId: igdbCandidateId,
      canonicalEntityId: gameId,
      evidenceRecordId: gameLinkEvidenceId,
      reviewerLabel: "CI disabled source linker",
    }),
    (error) => error?.code === "candidate_source_blocked",
    "Canonical linking must stop if the candidate's provider source is disabled.",
  );
  await client.query(
    "UPDATE gia.data_sources SET enabled = true WHERE id = $1::uuid",
    [igdbSourceId],
  );

  const reviewedGameLink = await linkExternalEntityCandidateOnClient(client, {
    candidateId: igdbCandidateId,
    canonicalEntityId: gameId,
    evidenceRecordId: gameLinkEvidenceId,
    reviewerLabel: "CI canonical linker",
    linkNote: "Matched to the pre-existing CI game using separate manual evidence.",
  });
  assert.equal(reviewedGameLink.entityKind, "game");
  assert.equal(reviewedGameLink.canonicalEntityId, gameId);
  assert.equal(reviewedGameLink.canonicalName, "Synthetic CI Game");

  await assert.rejects(
    () => linkExternalEntityCandidateOnClient(client, {
      candidateId: igdbCandidateId,
      canonicalEntityId: sequelGameId,
      evidenceRecordId: gameLinkEvidenceId,
      reviewerLabel: "CI second linker",
    }),
    (error) => error?.code === "already_linked",
    "An already linked external candidate must not be re-linked.",
  );

  const gameLinkTargets = await searchExternalEntityLinkTargets("game", "Synthetic CI Game", client);
  assert.ok(gameLinkTargets.some((target) => target.id === gameId));
  const linkEvidenceResults = await searchExternalEntityLinkEvidence("first-party/company-link", client);
  assert.equal(linkEvidenceResults.length, 1);
  assert.equal(linkEvidenceResults[0]?.id, companyLinkEvidenceId);

  const igdbExternalIdentifier = await client.query(
    "SELECT namespace, external_id, entity_kind, entity_id::text FROM gia.external_identifiers " +
    "WHERE namespace = 'igdb.game' AND external_id = '501'",
  );
  assert.equal(igdbExternalIdentifier.rows[0]?.entity_kind, "game");
  assert.equal(igdbExternalIdentifier.rows[0]?.entity_id, gameId);

  const gameLinkAudit = await client.query(
    "SELECT entity_kind, canonical_entity_id::text, evidence_record_id::text, reviewer_label " +
    "FROM gia.external_entity_candidate_links WHERE candidate_id = $1::uuid",
    [igdbCandidateId],
  );
  assert.equal(gameLinkAudit.rows.length, 1);
  assert.equal(gameLinkAudit.rows[0]?.canonical_entity_id, gameId);
  assert.equal(gameLinkAudit.rows[0]?.evidence_record_id, gameLinkEvidenceId);
  assert.equal(gameLinkAudit.rows[0]?.reviewer_label, "CI canonical linker");

  const igdbCandidateAfterRefresh = await client.query(
    "SELECT canonical_name, review_status, review_note, resolved_game_id::text, " +
    "first_seen_ingestion_run_id::text, last_seen_ingestion_run_id::text, " +
    "canonical_link_evidence_record_id::text, canonical_linked_by_label, canonical_linked_at " +
    "FROM gia.external_entity_candidates WHERE id = $1::uuid",
    [igdbCandidateId],
  );
  assert.equal(igdbCandidateAfterRefresh.rows[0]?.canonical_name, "CI IGDB Game Refreshed");
  assert.equal(igdbCandidateAfterRefresh.rows[0]?.review_status, "approved");
  assert.equal(igdbCandidateAfterRefresh.rows[0]?.review_note, "Synthetic first-party verification completed");
  assert.equal(igdbCandidateAfterRefresh.rows[0]?.resolved_game_id, gameId);
  assert.equal(igdbCandidateAfterRefresh.rows[0]?.first_seen_ingestion_run_id, igdbRunId);
  assert.equal(igdbCandidateAfterRefresh.rows[0]?.last_seen_ingestion_run_id, igdbRefreshRunId);

  const pendingExternalCandidates = await listExternalEntityCandidates({
    reviewStatus: "pending",
    entityKind: "organization_unit",
    page: 1,
    pageSize: 20,
  }, client);
  assert.equal(pendingExternalCandidates.total, 1, "The company candidate must remain pending until an explicit review.");
  assert.equal(pendingExternalCandidates.items[0]?.canonicalName, "CI IGDB Company");

  const reviewedExternalCompany = await reviewExternalEntityCandidateOnClient(client, {
    candidateId: pendingExternalCandidates.items[0].id,
    reviewStatus: "approved",
    reviewerLabel: "CI external reviewer",
    reviewNote: "Synthetic company candidate reviewed for the external candidate inbox.",
  });
  assert.equal(reviewedExternalCompany.reviewStatus, "approved");
  assert.equal(reviewedExternalCompany.reviewerLabel, "CI external reviewer");
  const companyUnitId = await insertId(
    "INSERT INTO gia.organization_units (display_name, canonical_slug, unit_type, operating_status) " +
    "VALUES ('CI IGDB Link Studio', 'ci-igdb-link-studio', 'studio', 'active') RETURNING id",
  );
  const companyTargets = await searchExternalEntityLinkTargets("organization_unit", "CI IGDB Link Studio", client);
  assert.ok(companyTargets.some((target) => target.id === companyUnitId));

  const reviewedCompanyLink = await linkExternalEntityCandidateOnClient(client, {
    candidateId: pendingExternalCandidates.items[0].id,
    canonicalEntityId: companyUnitId,
    evidenceRecordId: companyLinkEvidenceId,
    reviewerLabel: "CI company linker",
    linkNote: "Matched to an existing studio using separate manual evidence.",
  });
  assert.equal(reviewedCompanyLink.entityKind, "organization_unit");
  assert.equal(reviewedCompanyLink.canonicalEntityId, companyUnitId);
  assert.equal(reviewedCompanyLink.canonicalName, "CI IGDB Link Studio");


  const externalReviewEvents = await client.query(
    "SELECT from_status, to_status, reviewer_label, review_note " +
    "FROM gia.external_entity_candidate_review_events WHERE candidate_id = $1::uuid ORDER BY created_at, id",
    [pendingExternalCandidates.items[0].id],
  );
  assert.equal(externalReviewEvents.rows.length, 1);
  assert.equal(externalReviewEvents.rows[0]?.from_status, "pending");
  assert.equal(externalReviewEvents.rows[0]?.to_status, "approved");
  assert.equal(externalReviewEvents.rows[0]?.reviewer_label, "CI external reviewer");
  const companyLinkRecord = await client.query(
    "SELECT canonical_entity_id::text, reviewer_label, evidence_record_id::text " +
    "FROM gia.external_entity_candidate_links WHERE candidate_id = $1::uuid",
    [pendingExternalCandidates.items[0].id],
  );
  assert.equal(companyLinkRecord.rows.length, 1);
  assert.equal(companyLinkRecord.rows[0]?.canonical_entity_id, companyUnitId);
  assert.equal(companyLinkRecord.rows[0]?.reviewer_label, "CI company linker");
  assert.equal(companyLinkRecord.rows[0]?.evidence_record_id, companyLinkEvidenceId);


  const allExternalCandidates = await listExternalEntityCandidates({ reviewStatus: "all", page: 1, pageSize: 20 }, client);
  assert.equal(allExternalCandidates.total, 4, "Both linked candidates and both newly published candidates should be listed.");
  assert.ok(allExternalCandidates.items.every((item) => item.reviewStatus === "approved"));
  assert.equal(
    allExternalCandidates.items.find((item) => item.entityKind === "game")?.resolvedGameId,
    gameId,
    "The game candidate review link must remain available after refresh.",
  );
  assert.equal(
    allExternalCandidates.items.find((item) => item.entityKind === "game")?.reviewedByLabel,
    "CI first-party reviewer",
  );
  assert.equal(
    allExternalCandidates.items.find((item) => item.entityKind === "game")?.canonicalLinkEvidenceRecordId,
    gameLinkEvidenceId,
  );
  assert.equal(
    allExternalCandidates.items.find((item) => item.entityKind === "game")?.canonicalLinkedByLabel,
    "CI canonical linker",
  );
  assert.equal(
    allExternalCandidates.items.find((item) => item.entityKind === "game")?.canonicalLinkedAt !== null,
    true,
  );
  assert.equal(
    allExternalCandidates.items.find((item) => item.entityKind === "organization_unit")?.resolvedOrganizationUnitId,
    companyUnitId,
  );
  await assert.rejects(
    () => reviewExternalEntityCandidateOnClient(client, {
      candidateId: pendingExternalCandidates.items[0].id,
      reviewStatus: "rejected",
      reviewerLabel: "CI second reviewer",
    }),
    (error) => error?.code === "already_reviewed",
    "A reviewed external candidate must not accept a second decision.",
  );

  const lineageSourceId = await insertId(
    "INSERT INTO gia.data_sources (source_key, display_name, source_category, access_model, " +
    "redistribution_status, raw_retention_mode, license_name, policy_reviewed_at, enabled) " +
    "VALUES ('ci-game-lineage', 'CI Game Lineage Source', 'manual', 'manual_review', " +
    "'allowed', 'none', 'CC0 1.0', now(), true) RETURNING id",
  );
  const lineageEvidenceId = await insertId(
    "INSERT INTO gia.evidence_records (source_id, evidence_url, evidence_kind, rights_status, factual_note) " +
    "VALUES ($1, 'https://example.invalid/synthetic-game-lineage', 'manual_review', 'allowed', " +
    "'Synthetic approved game relationship evidence') RETURNING id",
    [lineageSourceId],
  );
  const restrictedLineageEvidenceId = await insertId(
    "INSERT INTO gia.evidence_records (source_id, evidence_url, evidence_kind, rights_status, factual_note) " +
    "VALUES ($1, 'https://example.invalid/restricted-game-lineage', 'manual_review', 'unknown', " +
    "'Synthetic evidence without redistribution approval') RETURNING id",
    [lineageSourceId],
  );
  await client.query(
    "INSERT INTO gia.game_lineage_relations " +
    "(source_game_id, target_game_id, relation_kind, evidence_record_id, review_status, reviewed_at, review_note) " +
    "VALUES ($1, $2, 'sequel', $3, 'approved', now(), 'Synthetic approved relation for CI')",
    [gameId, sequelGameId, lineageEvidenceId],
  );
  await client.query(
    "INSERT INTO gia.game_lineage_relations " +
    "(source_game_id, target_game_id, relation_kind, evidence_record_id, review_status) " +
    "VALUES ($1, $2, 'remaster', $3, 'pending')",
    [gameId, sequelGameId, lineageEvidenceId],
  );
  await client.query(
    "INSERT INTO gia.game_lineage_relations " +
    "(source_game_id, target_game_id, relation_kind, evidence_record_id, review_status, reviewed_at) " +
    "VALUES ($1, $2, 'spin_off', $3, 'approved', now())",
    [gameId, sequelGameId, restrictedLineageEvidenceId],
  );
  await client.query("SAVEPOINT before_self_relation_check");
  await assert.rejects(
    () => client.query(
      "INSERT INTO gia.game_lineage_relations " +
      "(source_game_id, target_game_id, relation_kind, evidence_record_id, review_status, reviewed_at) " +
      "VALUES ($1, $1, 'other', $2, 'approved', now())",
      [gameId, lineageEvidenceId],
    ),
    (error) => error?.code === "23514",
    "A game cannot be related to itself",
  );
  // PostgreSQL marks the current transaction as failed after the expected constraint error.
  await client.query("ROLLBACK TO SAVEPOINT before_self_relation_check");
  await client.query("RELEASE SAVEPOINT before_self_relation_check");

  const {
    createPendingGameLineageOnClient,
    reviewGameLineageOnClient,
    searchGameLineageGames,
    searchGameLineageEvidence,
    listGameLineageForCuration,
    previewGameLineageImport,
    importGameLineageBatchOnClient,
  } = await import("../src/game-lineage.ts");

  const gameLookup = await searchGameLineageGames("Synthetic CI", client);
  assert.equal(gameLookup.length, 2, "Protected game lookup should find both canonical fixture titles");
  assert.ok(gameLookup.some((game) => game.id === gameId));
  const evidenceLookup = await searchGameLineageEvidence("Synthetic approved game relationship", client);
  assert.equal(evidenceLookup.length, 1, "Evidence lookup should find the source-backed review item");
  assert.equal(evidenceLookup[0]?.rightsStatus, "allowed");
  const pendingCurationItems = await listGameLineageForCuration("pending", client);
  assert.equal(pendingCurationItems.length, 1, "The curation queue should expose only pending relations");
  assert.equal(pendingCurationItems[0]?.relationKind, "remaster");
  const pendingPrequel = await createPendingGameLineageOnClient(client, {
    sourceGameId: gameId,
    targetGameId: sequelGameId,
    relationKind: "prequel",
    evidenceRecordId: lineageEvidenceId,
  });
  assert.equal(pendingPrequel.reviewStatus, "pending");
  const approvedPrequel = await reviewGameLineageOnClient(client, {
    relationId: pendingPrequel.id,
    reviewStatus: "approved",
    reviewerLabel: "CI lineage reviewer",
    reviewNote: "Synthetic approved through the curation service",
  });
  assert.equal(approvedPrequel.reviewStatus, "approved");

  const pendingRemake = await createPendingGameLineageOnClient(client, {
    sourceGameId: gameId,
    targetGameId: sequelGameId,
    relationKind: "remake",
    evidenceRecordId: restrictedLineageEvidenceId,
  });
  assert.equal(pendingRemake.reviewStatus, "pending");
  await client.query("SAVEPOINT before_rights_blocked_lineage_approval");
  await assert.rejects(
    () => reviewGameLineageOnClient(client, {
      relationId: pendingRemake.id,
      reviewStatus: "approved",
      reviewerLabel: "CI lineage reviewer",
      reviewNote: "This must remain blocked because the evidence rights are unknown.",
    }),
    (error) => error?.code === "source_policy_blocked",
    "Lineage approval must re-check the source and evidence rights",
  );
  await client.query("ROLLBACK TO SAVEPOINT before_rights_blocked_lineage_approval");
  await client.query("RELEASE SAVEPOINT before_rights_blocked_lineage_approval");
  const rejectedRemake = await reviewGameLineageOnClient(client, {
    relationId: pendingRemake.id,
    reviewStatus: "rejected",
    reviewerLabel: "CI lineage reviewer",
    reviewNote: "The evidence record has no redistribution permission.",
  });
  assert.equal(rejectedRemake.reviewStatus, "rejected");

  const allCurationItems = await listGameLineageForCuration("all", client);
  assert.equal(allCurationItems.length, 5, "The history view should return pending, approved and rejected relations");
  assert.ok(allCurationItems.some((item) => item.relationKind === "remake" && item.reviewStatus === "rejected"));

  const bulkRows = [
    {
      sourceGameId: sequelGameId,
      targetGameId: gameId,
      relationKind: "sequel",
      evidenceRecordId: lineageEvidenceId,
    },
    {
      sourceGameId: sequelGameId,
      targetGameId: gameId,
      relationKind: "sequel",
      evidenceRecordId: lineageEvidenceId,
    },
    {
      sourceGameId: gameId,
      targetGameId: gameId,
      relationKind: "other",
      evidenceRecordId: lineageEvidenceId,
    },
    {
      sourceGameId: gameId,
      targetGameId: sequelGameId,
      relationKind: "sequel",
      evidenceRecordId: lineageEvidenceId,
    },
  ];
  const bulkPreview = await previewGameLineageImport(bulkRows, client);
  assert.deepEqual(
    { total: bulkPreview.total, ready: bulkPreview.ready, duplicates: bulkPreview.duplicates, invalid: bulkPreview.invalid },
    { total: 4, ready: 1, duplicates: 2, invalid: 1 },
    "Bulk preview must detect valid rows, repeated rows, existing edges and self-relations.",
  );
  assert.equal(bulkPreview.approvalBlocked, 0, "Rights-cleared evidence should be marked approval eligible.");

  const importedBatch = await importGameLineageBatchOnClient(client, {
    batchLabel: "CI verified lineage batch",
    submittedByLabel: "CI import operator",
    rows: bulkRows,
  });
  assert.equal(importedBatch.total, 4);
  assert.equal(importedBatch.created, 1);
  assert.equal(importedBatch.duplicates, 2);
  assert.equal(importedBatch.invalid, 1);

  const batchAudit = await client.query(
    "SELECT row_status, relation_id::text, issue_code FROM gia.game_lineage_import_rows " +
    "WHERE batch_id = $1::uuid ORDER BY row_number",
    [importedBatch.batchId],
  );
  assert.deepEqual(batchAudit.rows.map((row) => row.row_status), ["created", "duplicate", "invalid", "duplicate"]);
  assert.ok(batchAudit.rows[0]?.relation_id, "A created import row must link to its pending relation.");

  const batchMetadata = await client.query(
    "SELECT submitted_by_label, row_count, created_count, duplicate_count, invalid_count " +
    "FROM gia.game_lineage_import_batches WHERE id = $1::uuid",
    [importedBatch.batchId],
  );
  assert.deepEqual(batchMetadata.rows[0], {
    submitted_by_label: "CI import operator",
    row_count: 4,
    created_count: 1,
    duplicate_count: 2,
    invalid_count: 1,
  });

  const importedRelationId = batchAudit.rows[0]?.relation_id;
  assert.ok(importedRelationId);
  const importedPending = await client.query(
    "SELECT review_status, import_batch_id::text FROM gia.game_lineage_relations WHERE id = $1::uuid",
    [importedRelationId],
  );
  assert.equal(importedPending.rows[0]?.review_status, "pending");
  assert.equal(importedPending.rows[0]?.import_batch_id, importedBatch.batchId);

  const approvedImported = await reviewGameLineageOnClient(client, {
    relationId: importedRelationId,
    reviewStatus: "approved",
    reviewerLabel: "CI bulk reviewer",
    reviewNote: "Approved after checking the linked source evidence.",
  });
  assert.equal(approvedImported.reviewStatus, "approved");
  const reviewerAttribution = await client.query(
    "SELECT reviewed_by_label FROM gia.game_lineage_relations WHERE id = $1::uuid",
    [importedRelationId],
  );
  assert.equal(reviewerAttribution.rows[0]?.reviewed_by_label, "CI bulk reviewer");

  const afterBulkHistory = await listGameLineageForCuration("all", client);
  assert.equal(afterBulkHistory.length, 6, "Bulk import should add exactly one new relationship to the review history.");
  assert.ok(afterBulkHistory.some((item) => item.id === importedRelationId && item.reviewedByLabel === "CI bulk reviewer"));

  const platformId = await insertId(
    "INSERT INTO gia.platforms (platform_key, display_name, platform_family) " +
    "VALUES ('ci-test-pc', 'CI Test PC', 'pc') RETURNING id",
  );

  await client.query(
    "INSERT INTO gia.game_releases (game_id, platform_id, region_country_code, release_status, " +
    "date_precision, source_evidence_id) VALUES ($1, $2, $3, 'announced', 'unknown', $4)",
    [gameId, platformId, countryId, evidenceId],
  );

  await client.query(
    "INSERT INTO gia.game_organization_roles (game_id, organization_unit_id, role, source_evidence_id) " +
    "VALUES ($1, $2, 'developer', $3)",
    [gameId, studioId, evidenceId],
  );

  await client.query(
    "INSERT INTO gia.field_evidence (entity_kind, entity_id, field_path, evidence_record_id, confidence, review_status, reviewed_at) " +
    "VALUES ('game', $1, 'canonical_title', $2, 1.0, 'approved', now())",
    [gameId, evidenceId],
  );

  await client.query(
    "INSERT INTO gia.field_evidence (entity_kind, entity_id, field_path, evidence_record_id, confidence, review_status, reviewed_at) " +
    "VALUES ('game', $1, 'description', $2, 1.0, 'approved', now()), " +
    "('game', $1, 'official_website_url', $2, 1.0, 'approved', now()), " +
    "('game', $1, 'first_announced_on', $2, 1.0, 'approved', now())",
    [gameId, evidenceId],
  );

  await client.query(
    "INSERT INTO gia.game_aliases (game_id, alias, language_tag, alias_kind, source_evidence_id) " +
    "VALUES ($1, 'Synthetic Test Alias', 'en', 'alternate_title', $2)",
    [gameId, evidenceId],
  );

  const genreId = await insertId(
    "INSERT INTO gia.genres (genre_key, display_name) VALUES ('ci-test-genre', 'CI Test Genre') RETURNING id",
  );
  await client.query(
    "INSERT INTO gia.game_genres (game_id, genre_id, source_evidence_id) VALUES ($1, $2, $3)",
    [gameId, genreId, evidenceId],
  );

  await client.query(
    "INSERT INTO gia.external_identifiers (entity_kind, entity_id, namespace, external_id, source_id) " +
    "VALUES ('game', $1, 'gia-ci', 'synthetic-game-001', $2)",
    [gameId, sourceId],
  );

  const franchiseId = await insertId(
    "INSERT INTO gia.game_franchises (franchise_key, canonical_name, franchise_kind, source_evidence_id) " +
    "VALUES ('synthetic-ci-franchise', 'Synthetic CI Franchise', 'series', $1) RETURNING id",
    [evidenceId],
  );
  await client.query(
    "INSERT INTO gia.franchise_game_relations (franchise_id, game_id, relation_kind, sequence_order, source_evidence_id) " +
    "VALUES ($1, $2, 'main_entry', 1, $3)",
    [franchiseId, gameId, evidenceId],
  );

  const awardProgramId = await insertId(
    "INSERT INTO gia.award_programs (program_key, display_name) " +
    "VALUES ('ci-test-award', 'Synthetic CI Awards') RETURNING id",
  );

  const awardEditionId = await insertId(
    "INSERT INTO gia.award_editions (award_program_id, edition_label, award_year, source_evidence_id) " +
    "VALUES ($1, '2026', 2026, $2) RETURNING id",
    [awardProgramId, evidenceId],
  );

  const awardCategoryId = await insertId(
    "INSERT INTO gia.award_categories (award_edition_id, category_name) " +
    "VALUES ($1, 'Synthetic Test Category') RETURNING id",
    [awardEditionId],
  );

  await client.query(
    "INSERT INTO gia.award_nominations (award_category_id, game_id, outcome, source_evidence_id) " +
    "VALUES ($1, $2, 'nominee', $3)",
    [awardCategoryId, gameId, evidenceId],
  );

  const storeId = await insertId(
    "INSERT INTO gia.storefronts (store_key, display_name, storefront_kind) " +
    "VALUES ('ci-test-store', 'Synthetic Test Store', 'pc') RETURNING id",
  );

  await client.query(
    "INSERT INTO gia.storefront_terms (storefront_id, terms_kind, revenue_share_percent, " +
    "revenue_share_basis, effective_from, source_evidence_id, public_terms) " +
    "VALUES ($1, 'revenue_share', 12.5, 'net_receipts', DATE '2026-01-01', $2, true)",
    [storeId, evidenceId],
  );

  await client.query(
    "INSERT INTO gia.store_offers (game_id, storefront_id, region_country_code, currency_code, " +
    "list_price_minor, sale_price_minor, availability, observed_at, source_evidence_id) " +
    "VALUES ($1, $2, $3, 'USD', 1999, 1499, 'available', now(), $4)",
    [gameId, storeId, countryId, evidenceId],
  );

  const exchangeId = await insertId(
    "INSERT INTO gia.market_exchanges (mic_code, display_name, country_code) " +
    "VALUES ('XTST', 'Synthetic Test Exchange', $1) RETURNING id",
    [countryId],
  );

  const securityId = await insertId(
    "INSERT INTO gia.listed_securities (legal_entity_id, exchange_id, ticker, currency_code, source_evidence_id) " +
    "VALUES ($1, $2, 'GIA', 'USD', $3) RETURNING id",
    [legalEntityId, exchangeId, evidenceId],
  );

  await client.query(
    "INSERT INTO gia.market_observations (security_id, observed_at, market_timestamp, observation_kind, " +
    "numeric_value, currency_code, feed_timing, source_evidence_id) " +
    "VALUES ($1, now(), now(), 'close', 42.50, 'USD', 'historical', $2)",
    [securityId, evidenceId],
  );

  await client.query(
    "INSERT INTO gia.financial_observations (entity_kind, entity_id, metric_key, measurement_kind, " +
    "value_numeric, value_unit, currency_code, period_start, period_end, source_evidence_id) " +
    "VALUES ('legal_entity', $1, 'revenue', 'actual', 100000, 'currency', 'USD', " +
    "DATE '2026-01-01', DATE '2026-12-31', $2)",
    [legalEntityId, evidenceId],
  );

  const newsroomSourceId = await insertId(
    "INSERT INTO gia.data_sources (source_key, display_name, source_category, access_model, " +
    "redistribution_status, raw_retention_mode, license_name, policy_reviewed_at, enabled) " +
    "VALUES ('ci-newsroom-approved', 'CI Approved Newsroom Source', 'manual', 'manual_review', " +
    "'allowed', 'none', 'CC0 1.0', now(), true) RETURNING id",
  );
  const newsroomEvidenceId = await insertId(
    "INSERT INTO gia.evidence_records (source_id, evidence_url, evidence_kind, rights_status, factual_note) " +
    "VALUES ($1, 'https://example.invalid/synthetic-news-evidence', 'manual_review', 'allowed', " +
    "'Synthetic newsroom article evidence for editorial workflow smoke tests') RETURNING id",
    [newsroomSourceId],
  );

  const blockedNewsSourceId = await insertId(
    "INSERT INTO gia.data_sources (source_key, display_name, source_category, access_model, " +
    "redistribution_status, raw_retention_mode, license_name, enabled) " +
    "VALUES ('ci-newsroom-blocked', 'CI Blocked Newsroom Source', 'manual', 'manual_review', " +
    "'allowed', 'none', 'CC0 1.0', false) RETURNING id",
  );
  const blockedNewsEvidenceId = await insertId(
    "INSERT INTO gia.evidence_records (source_id, evidence_url, evidence_kind, rights_status, factual_note) " +
    "VALUES ($1, 'https://example.invalid/blocked-news-evidence', 'manual_review', 'allowed', " +
    "'Synthetic evidence linked to a disabled, unreviewed newsroom source') RETURNING id",
    [blockedNewsSourceId],
  );
  const {
    createPendingNewsItemOnClient,
    reviewNewsItemOnClient,
    listNewsForEditorial,
    searchNewsEditorialEvidence,
    searchNewsEditorialGames,
  } = await import("../src/newsroom-editorial.ts");

  const newsroomActorId = await insertId(
    "INSERT INTO gia.app_users (github_user_id, github_login, account_status) " +
    "VALUES (9000000017, 'ci-newsroom-actor', 'active') RETURNING id::text AS id",
  );

  const {
    syncGitHubUser,
    getGitHubUserAccess,
    setAppUserRole,
    setAppUserStatus,
  } = await import("../src/user-access.ts");
  const bootstrapAdmin = await syncGitHubUser({
    githubUserId: "9000000018",
    githubLogin: "ci-gia-admin",
    displayName: "CI GIA Administrator",
  }, true, client);
  assert.equal(bootstrapAdmin.accountStatus, "active");
  const bootstrapAccess = await getGitHubUserAccess("9000000018", client);
  assert.deepEqual(bootstrapAccess?.roles, ["administrator"]);

  // A second allowlisted ID must not become an administrator after the first exists.
  const secondBootstrapAttempt = await syncGitHubUser({
    githubUserId: "9000000020",
    githubLogin: "ci-gia-second-bootstrap",
    displayName: "CI GIA Second Bootstrap",
  }, true, client);
  assert.equal(secondBootstrapAttempt.accountStatus, "pending");
  assert.deepEqual((await getGitHubUserAccess("9000000020", client))?.roles, []);

  const pendingAccount = await syncGitHubUser({
    githubUserId: "9000000019",
    githubLogin: "ci-gia-reviewer",
    displayName: "CI GIA Reviewer",
  }, false, client);
  assert.equal(pendingAccount.accountStatus, "pending");
  await assert.rejects(
    () => setAppUserRole({
      targetUserId: pendingAccount.id,
      actorUserId: newsroomActorId,
      roleKey: "reviewer",
      enabled: true,
      rationale: "Non-administrator must not grant roles.",
    }, client),
    (error) => error?.code === "actor_not_administrator",
    "Only an active administrator may grant application roles",
  );
  await setAppUserRole({
    targetUserId: pendingAccount.id,
    actorUserId: bootstrapAdmin.id,
    roleKey: "reviewer",
    enabled: true,
    rationale: "Assign reviewer access for the integration test.",
  }, client);
  await setAppUserRole({
    targetUserId: pendingAccount.id,
    actorUserId: bootstrapAdmin.id,
    roleKey: "publisher",
    enabled: true,
    rationale: "Add publication access for permission coverage.",
  }, client);
  const reviewerAccess = await getGitHubUserAccess("9000000019", client);
  assert.equal(reviewerAccess?.accountStatus, "active");
  assert.deepEqual(reviewerAccess?.roles, ["publisher", "reviewer"]);
  await assert.rejects(
    () => setAppUserRole({
      targetUserId: bootstrapAdmin.id,
      actorUserId: bootstrapAdmin.id,
      roleKey: "administrator",
      enabled: false,
      rationale: "An administrator must not revoke their own last access.",
    }, client),
    (error) => error?.code === "self_admin_revocation",
    "The bootstrap administrator must not be able to revoke their own administrator role",
  );
  await assert.rejects(
    () => setAppUserStatus({
      targetUserId: bootstrapAdmin.id,
      actorUserId: bootstrapAdmin.id,
      accountStatus: "suspended",
      rationale: "An administrator must not suspend their own account.",
    }, client),
    (error) => error?.code === "self_suspension",
    "The bootstrap administrator must not be able to suspend their own account",
  );
  await setAppUserStatus({
    targetUserId: pendingAccount.id,
    actorUserId: bootstrapAdmin.id,
    accountStatus: "suspended",
    rationale: "Suspend the synthetic reviewer for account-state coverage.",
  }, client);
  assert.deepEqual((await getGitHubUserAccess("9000000019", client))?.roles, []);
  await setAppUserStatus({
    targetUserId: pendingAccount.id,
    actorUserId: bootstrapAdmin.id,
    accountStatus: "active",
    rationale: "Reactivate the synthetic reviewer after suspension coverage.",
  }, client);
  assert.deepEqual((await getGitHubUserAccess("9000000019", client))?.roles, ["publisher", "reviewer"]);

  const roleEvents = await client.query(
    "SELECT action, role_key, actor_user_id::text FROM gia.app_user_role_events " +
    "WHERE target_user_id = $1::uuid ORDER BY created_at, id",
    [pendingAccount.id],
  );
  assert.ok(roleEvents.rows.some((event) => event.action === "role_granted" && event.role_key === "reviewer" && event.actor_user_id === bootstrapAdmin.id));
  assert.ok(roleEvents.rows.some((event) => event.action === "role_granted" && event.role_key === "publisher" && event.actor_user_id === bootstrapAdmin.id));
  await client.query("SAVEPOINT app_user_role_audit_immutable");
  await assert.rejects(
    () => client.query(
      "UPDATE gia.app_user_role_events SET rationale = 'Tampered access audit' WHERE target_user_id = $1",
      [pendingAccount.id],
    ),
    /append-only/i,
    "User-role audit events must reject updates.",
  );
  await client.query("ROLLBACK TO SAVEPOINT app_user_role_audit_immutable");

  // Keep the bootstrap ID allowlisted deliberately: after another administrator
  // exists, repeated OAuth sign-in must never restore a revoked administrator role.
  await setAppUserRole({
    targetUserId: pendingAccount.id,
    actorUserId: bootstrapAdmin.id,
    roleKey: "administrator",
    enabled: true,
    rationale: "Create a second administrator for bootstrap-regrant regression coverage.",
  }, client);
  await setAppUserRole({
    targetUserId: bootstrapAdmin.id,
    actorUserId: pendingAccount.id,
    roleKey: "administrator",
    enabled: false,
    rationale: "Revoke the original bootstrap administrator while another administrator remains active.",
  }, client);

  const repeatedBootstrapLogin = await syncGitHubUser({
    githubUserId: "9000000018",
    githubLogin: "ci-gia-admin",
    displayName: "CI GIA Administrator",
  }, true, client);
  assert.equal(repeatedBootstrapLogin.accountStatus, "active");
  assert.deepEqual(
    (await getGitHubUserAccess("9000000018", client))?.roles,
    [],
    "An allowlisted account must not regain administrator after another active administrator exists.",
  );
  assert.deepEqual(
    (await getGitHubUserAccess("9000000019", client))?.roles,
    ["administrator", "publisher", "reviewer"],
  );
  const bootstrapEvents = await client.query(
    "SELECT count(*)::int AS total FROM gia.app_user_role_events " +
    "WHERE target_user_id = $1::uuid AND action = 'bootstrap_administrator'",
    [bootstrapAdmin.id],
  );
  assert.equal(bootstrapEvents.rows[0]?.total, 1, "Repeated sign-in must not create another bootstrap grant event.");
  const secondaryBootstrapEvents = await client.query(
    "SELECT count(*)::int AS total FROM gia.app_user_role_events " +
    "WHERE target_user_id = $1::uuid AND action = 'bootstrap_administrator'",
    [secondBootstrapAttempt.id],
  );
  assert.equal(secondaryBootstrapEvents.rows[0]?.total, 0, "A later allowlisted user must never receive a bootstrap grant.");

  const pendingNewsDraft = await createPendingNewsItemOnClient(client, {
    actorUserId: newsroomActorId,
    evidenceRecordId: newsroomEvidenceId,
    headline: "Synthetic CI headline",
    summary: "A short synthetic editorial summary for the database smoke suite.",
    eventDate: "2026-12-01",
    sourcePublishedAt: "2026-12-01T10:30:00.000Z",
    relatedGameId: gameId,
  });
  const newsId = pendingNewsDraft.id;
  assert.equal(pendingNewsDraft.editorialStatus, "pending_review");
  assert.equal(pendingNewsDraft.canonicalUrl, "https://example.invalid/synthetic-news-evidence");

  const blockedNewsDraft = await createPendingNewsItemOnClient(client, {
    actorUserId: newsroomActorId,
    evidenceRecordId: blockedNewsEvidenceId,
    headline: "Synthetic blocked newsroom draft",
  });
  await assert.rejects(
    () => reviewNewsItemOnClient(client, {
      actorUserId: newsroomActorId,
      newsItemId: blockedNewsDraft.id,
      action: "approve",
      reviewNote: "This source is intentionally disabled/unreviewed in the fixture.",
    }),
    (error) => error?.code === "source_policy_blocked",
    "News approval must be blocked for an unreviewed source policy",
  );
  const rejectedNewsDraft = await reviewNewsItemOnClient(client, {
    actorUserId: newsroomActorId,
    newsItemId: blockedNewsDraft.id,
    action: "reject",
    reviewNote: "The source policy has not been approved for redistribution.",
  });
  assert.equal(rejectedNewsDraft.editorialStatus, "rejected");

  const newsroomEvidenceSearch = await searchNewsEditorialEvidence("Synthetic newsroom article evidence", client);
  assert.equal(newsroomEvidenceSearch.length, 1, "Editorial evidence lookup should find the supporting source record");
  assert.equal(newsroomEvidenceSearch[0]?.rightsStatus, "allowed");
  const newsroomGameSearch = await searchNewsEditorialGames("Synthetic CI Game", client);
  assert.ok(newsroomGameSearch.some((game) => game.id === gameId));
  const pendingNewsItems = await listNewsForEditorial("pending_review", client);
  assert.equal(pendingNewsItems.length, 1, "Only the valid pending newsroom draft should remain in the queue");
  assert.equal(pendingNewsItems[0]?.id, newsId);
  assert.equal(pendingNewsItems[0]?.relatedGameTitle, "Synthetic CI Game");

  const approvedNews = await reviewNewsItemOnClient(client, {
    actorUserId: newsroomActorId,
    newsItemId: newsId,
    action: "approve",
    reviewNote: "Source and evidence rights reviewed for the synthetic CI record.",
  });
  assert.equal(approvedNews.editorialStatus, "approved");
  const publishedNews = await reviewNewsItemOnClient(client, {
    actorUserId: newsroomActorId,
    newsItemId: newsId,
    action: "publish",
    reviewNote: "Publish after final editorial review.",
  });
  assert.equal(publishedNews.editorialStatus, "published");

  const newsroomHistory = await listNewsForEditorial("all", client);
  assert.equal(newsroomHistory.length, 2, "Editorial history should include the published and rejected items");
  const newsroomEditorialEvents = await client.query(
    "SELECT action_kind, from_status, to_status, actor_user_id::text, actor_login FROM gia.news_editorial_events " +
    "WHERE news_item_id = $1 ORDER BY action_kind",
    [newsId],
  );
  assert.ok(newsroomEditorialEvents.rows.every((row) => row.actor_user_id === newsroomActorId));
  assert.ok(newsroomEditorialEvents.rows.every((row) => row.actor_login === "ci-newsroom-actor"));
  assert.deepEqual(
    newsroomEditorialEvents.rows.map((row) => [row.action_kind, row.from_status, row.to_status]),
    [
      ["approved", "pending_review", "approved"],
      ["created", null, "pending_review"],
      ["published", "approved", "published"],
    ],
    "The newsroom audit must record each valid state transition.",
  );

  await client.query(
    "INSERT INTO gia.monthly_industry_reports (report_key, period_start, period_end, data_cutoff_at, " +
    "methodology_version, title, publication_status, approved_at, published_at) " +
    "VALUES ('2026-01', DATE '2026-01-01', DATE '2026-01-31', now(), " +
    "'ci-test-v1', 'Synthetic CI Report', 'published', now(), now())",
  );

  await client.query(
    "INSERT INTO gia.source_checkpoints (source_id, connector_key, next_scheduled_at) " +
    "VALUES ($1, 'ci-smoke-test', now() + interval '1 day')",
    [sourceId],
  );

  await client.query(
    "INSERT INTO gia.entity_change_events (entity_kind, entity_id, change_kind, field_path, " +
    "source_evidence_id, actor_kind) VALUES ('game', $1, 'created', 'canonical_title', $2, 'importer')",
    [gameId, evidenceId],
  );

  const { listCountries, listCities } = await import("../src/directory.ts");
  const countries = await listCountries({ query: "XZZ", page: 1, pageSize: 5 }, client);
  assert.equal(countries.total, 1, "Country directory should search by ISO alpha-3");
  assert.equal(countries.items[0]?.isoAlpha2, countryId);
  assert.equal(countries.items[0]?.cityCount, 1);
  assert.equal(countries.items[0]?.publicLocationCount, 1);
  const cities = await listCities(
    { countryCode: countryId, query: "Synthetic Test City", page: 1, pageSize: 5 },
    client,
  );
  assert.equal(cities.total, 1, "City directory should find a city by country and name");
  assert.equal(cities.items[0]?.countryName, "Synthetic Test Country");
  assert.equal(cities.items[0]?.publicLocationCount, 1);
  const {
    listAwardPrograms,
    listAwardResults,
    listFinancialObservations,
    listFranchises,
    listGameReleaseCalendar,
    listMarketSecurities,
    listPublishedNews,
    listPublishedReports,
    listStorefronts,
  } = await import("../src/operations.ts");

  const awardResults = await listAwardResults({ query: "Synthetic CI Game" }, client);
  assert.equal(awardResults.total, 1, "Award directory should include rights-cleared nominations");
  assert.equal(awardResults.items[0]?.outcome, "nominee");
  assert.equal(awardResults.items[0]?.nomineeName, "Synthetic CI Game");
  const awardPrograms = await listAwardPrograms({ query: "Synthetic CI Awards" }, client);
  assert.equal(awardPrograms.total, 1);
  assert.equal(awardPrograms.items[0]?.editionCount, 1);

  const storefronts = await listStorefronts({ query: "Synthetic Test Store" }, client);
  assert.equal(storefronts.total, 1, "Storefront directory should load registered stores");
  assert.equal(storefronts.items[0]?.publicRevenueSharePercent, "12.50");
  assert.equal(storefronts.items[0]?.revenueShareBasis, "net_receipts");

  const financials = await listFinancialObservations({ query: "revenue" }, client);
  assert.equal(financials.total, 1, "Financial observations should require allowed evidence and redistribution");
  assert.equal(financials.items[0]?.entityName, "Synthetic Test Legal Entity Ltd");
  assert.equal(financials.items[0]?.valueNumeric, "100000.000000");
  assert.equal(financials.items[0]?.currencyCode, "USD");
  assert.equal(financials.items[0]?.sourceUrl, "https://example.invalid/synthetic-source");

  const marketSecurities = await listMarketSecurities({ query: "GIA" }, client);
  assert.equal(marketSecurities.total, 1, "Market securities should be source-backed and rights-cleared");
  assert.equal(marketSecurities.items[0]?.observedValue, "42.50000000");
  assert.equal(marketSecurities.items[0]?.feedTiming, "historical");
  assert.equal(marketSecurities.items[0]?.sourceUrl, "https://example.invalid/synthetic-source");

  const franchises = await listFranchises({ query: "Synthetic CI Franchise" }, client);
  assert.equal(franchises.total, 1, "Franchise directory should require source-backed franchise and relation evidence");
  assert.equal(franchises.items[0]?.gameCount, 1);
  assert.deepEqual(franchises.items[0]?.relationKinds, ["main_entry"]);

  const releases = await listGameReleaseCalendar({ query: "Synthetic CI Game" }, client);
  assert.equal(releases.total, 1, "Release calendar should include source-backed releases");
  assert.equal(releases.items[0]?.platformName, "CI Test PC");
  assert.equal(releases.items[0]?.releaseStatus, "announced");

  const newsroom = await listPublishedNews({ query: "Synthetic CI headline" }, client);
  assert.equal(newsroom.total, 1, "Newsroom should include only published items with allowed evidence and approved sources");
  assert.equal(newsroom.items[0]?.relatedGame, "Synthetic CI Game");
  assert.equal(newsroom.items[0]?.canonicalUrl, "https://example.invalid/synthetic-news-evidence");

  const gameUpdates = await listPublishedNews({ gameOnly: true }, client);
  assert.equal(gameUpdates.total, 1);
  const withdrawnNews = await reviewNewsItemOnClient(client, {
    actorUserId: newsroomActorId,
    newsItemId: newsId,
    action: "withdraw",
    reviewNote: "Synthetic withdrawal test after public listing assertions.",
  });
  assert.equal(withdrawnNews.editorialStatus, "withdrawn");
  assert.equal((await listPublishedNews({}, client)).total, 0, "Withdrawn newsroom items must disappear from the public feed");
  assert.equal((await listNewsForEditorial("withdrawn", client)).length, 1);
  const reports = await listPublishedReports({ query: "Synthetic CI Report" }, client);
  assert.equal(reports.total, 1, "Reports page should show only published reports");
  assert.equal(reports.items[0]?.reportKey, "2026-01");

  const { getOrganizationProfile, getGameProfile } = await import("../src/profiles.ts");
  const unverifiedOrganizationProfile = await getOrganizationProfile("synthetic-test-studio", "developer", client);
  assert.ok(unverifiedOrganizationProfile, "Organization profile should resolve by canonical slug and required role");
  assert.equal(
    unverifiedOrganizationProfile.parentOrganization,
    null,
    "Parent links without approved, rights-cleared field evidence must remain hidden",
  );

  await client.query(
    "INSERT INTO gia.field_evidence (entity_kind, entity_id, field_path, evidence_record_id, confidence, review_status) " +
    "VALUES ('organization_unit', $1, 'parent_organization_unit_id', $2, 1.0, 'pending')",
    [studioId, evidenceId],
  );
  const pendingParentEvidenceProfile = await getOrganizationProfile("synthetic-test-studio", "developer", client);
  assert.ok(pendingParentEvidenceProfile);
  assert.equal(
    pendingParentEvidenceProfile.parentOrganization,
    null,
    "Pending parent field evidence must not publish the parent link",
  );
  await client.query(
    "UPDATE gia.field_evidence SET review_status = 'approved', reviewed_at = now() " +
    "WHERE entity_kind = 'organization_unit' AND entity_id = $1 AND field_path = 'parent_organization_unit_id' " +
    "AND evidence_record_id = $2",
    [studioId, evidenceId],
  );

  const organizationProfile = await getOrganizationProfile("synthetic-test-studio", "developer", client);
  assert.ok(organizationProfile, "Verified organization profile should remain available after parent evidence is attached");
  assert.equal(organizationProfile.parentOrganization?.id, parentOrganizationId);
  assert.equal(organizationProfile.parentOrganization?.name, "Synthetic Parent Organization");
  assert.equal(organizationProfile.parentOrganization?.source.sourceName, "CI Synthetic Source");
  assert.equal(organizationProfile.parentOrganization?.source.evidenceUrl, "https://example.invalid/synthetic-source");
  assert.equal(organizationProfile.parentOrganization?.source.attributionText, "CI synthetic source attribution");

  const genericParentProfile = await getOrganizationProfile("synthetic-parent-organization", undefined, client);
  assert.ok(genericParentProfile, "General organization lookup must resolve a linked organization without a directory role");
  assert.deepEqual(genericParentProfile.roles, []);
  assert.equal(
    await getOrganizationProfile("synthetic-parent-organization", "developer", client),
    null,
    "Developer directory lookup must still exclude organizations without the developer role",
  );
  assert.equal(organizationProfile.displayName, "Synthetic Test Studio");
  assert.equal(organizationProfile.description, "A synthetic test studio used only by the database smoke suite.");
  assert.equal(organizationProfile.websiteUrl, "https://studio.example.invalid/");
  assert.equal(organizationProfile.foundedOn, "2012-04-03");
  assert.ok(organizationProfile.roles.includes("developer"));
  assert.equal(organizationProfile.locations.length, 1, "Only public, rights-cleared, reviewed office locations should appear");
  assert.equal(organizationProfile.locations[0]?.cityName, "Synthetic Test City");
  assert.equal("address" in (organizationProfile.locations[0] ?? {}), false, "Public profile must not expose street addresses");
  assert.equal("coordinates" in (organizationProfile.locations[0] ?? {}), false, "Public profile must not expose exact coordinates");
  assert.equal(
    await getOrganizationProfile("synthetic-test-studio", "publisher", client),
    null,
    "Developer profile route must not expose an organization without the publisher role",
  );
  assert.equal(organizationProfile.gameCredits.length, 1);
  assert.equal(organizationProfile.gameCredits[0]?.gameTitle, "Synthetic CI Game");

  const gameProfile = await getGameProfile("synthetic-ci-game", client);
  assert.ok(gameProfile, "Game profile should resolve by canonical slug");
  assert.equal(gameProfile.title, "Synthetic CI Game");
  assert.equal(gameProfile.description, "Synthetic game description for profile integration tests.");
  assert.equal(gameProfile.officialWebsiteUrl, "https://game.example.invalid/");
  assert.ok(gameProfile.identityVerifiedAt, "Canonical title verification should be tied to approved evidence");
  assert.equal(gameProfile.aliases[0]?.alias, "Synthetic Test Alias");
  assert.equal(gameProfile.genres[0]?.name, "CI Test Genre");
  assert.equal(gameProfile.developersAndPublishers.length, 1);
  assert.equal(gameProfile.releases.length, 1);
  assert.equal(gameProfile.franchises.length, 1);
  assert.equal(gameProfile.lineage.length, 3, "Only approved relations with rights-cleared evidence should be shown");
  const sequelRelation = gameProfile.lineage.find((relation) => relation.relationKind === "sequel" && relation.direction === "outgoing");
  const importedIncomingSequel = gameProfile.lineage.find((relation) => relation.relationKind === "sequel" && relation.direction === "incoming");
  const prequelRelation = gameProfile.lineage.find((relation) => relation.relationKind === "prequel");
  assert.equal(sequelRelation?.relatedGameTitle, "Synthetic CI Sequel");
  assert.equal(sequelRelation?.direction, "outgoing");
  assert.equal(sequelRelation?.source.sourceName, "CI Game Lineage Source");
  assert.equal(importedIncomingSequel?.relatedGameTitle, "Synthetic CI Sequel");

  const sequelProfile = await getGameProfile("synthetic-ci-sequel", client);
  assert.ok(sequelProfile, "Related sequel profile should resolve");
  assert.equal(sequelProfile.lineage.length, 3, "Incoming and outgoing approved relationships should appear on both profiles");
  assert.ok(sequelProfile.lineage.every((relation) => relation.relatedGameTitle === "Synthetic CI Game"));
  assert.equal(sequelProfile.lineage.filter((relation) => relation.direction === "incoming").length, 2);
  assert.equal(sequelProfile.lineage.filter((relation) => relation.direction === "outgoing").length, 1);

  const overviewMetrics = await (await import("../src/operations.ts")).getIndustryOverviewMetrics(client);
  assert.equal(overviewMetrics.organizationsIndexed, 3, "The original studio and both published source candidates should be indexed");
  assert.equal(overviewMetrics.gamesInLibrary, 3, "The lineage fixture and newly published IGDB game add two canonical games");
  assert.equal(overviewMetrics.countriesCovered, 1, "Countries covered counts approved public organization locations, not reference rows");
  assert.equal(overviewMetrics.sourceBackedUpdates30d, 15, "Field-level and entity-creation audit events for both publications must be source-backed");

  const spatial = await client.query(
    "SELECT ST_Distance(location.coordinates, city.centroid) AS distance_meters " +
    "FROM gia.organization_locations AS location " +
    "JOIN gia.cities AS city ON city.id = location.city_id WHERE location.id = $1",
    [locationId],
  );
  assert.equal(Number(spatial.rows[0].distance_meters), 0, "PostGIS geography point query must return zero distance");

  const { listOrganizations, listGames } = await import("../src/directory.ts");
  const organizations = await listOrganizations(
    { role: "developer", countryCode: "XZ", query: "Synthetic Test Studio", page: 1, pageSize: 5 },
    client,
  );
  assert.equal(organizations.total, 1, "Organization directory should find the synthetic developer");
  assert.equal(organizations.items[0]?.displayName, "Synthetic Test Studio");
  assert.equal(organizations.items[0]?.countryCode, "XZ");
  assert.ok(organizations.items[0]?.roles.includes("developer"));

  const games = await listGames(
    {
      status: "announced",
      countryCode: "XZ",
      platformKey: "ci-test-pc",
      query: "Synthetic CI Game",
      page: 1,
      pageSize: 5,
    },
    client,
  );
  assert.equal(games.total, 1, "Game directory filters should find the synthetic game");
  assert.equal(games.items[0]?.title, "Synthetic CI Game");
  assert.ok(games.items[0]?.developers.some((developer) => developer.id === studioId));
  assert.ok(games.items[0]?.platforms.includes("CI Test PC"));

  const { listMapLocations } = await import("../src/directory.ts");
  const mapLocations = await listMapLocations(
    {
      role: "developer",
      countryCode: "XZ",
      query: "Synthetic Test Studio",
      bounds: { west: -1, south: 50, east: 1, north: 52 },
      limit: 25,
    },
    client,
  );
  assert.equal(mapLocations.items.length, 1, "Map directory should return the approved, public, rights-cleared studio location");
  assert.equal(mapLocations.truncated, false);
  assert.equal(mapLocations.items[0]?.displayName, "Synthetic Test Studio");
  assert.equal(mapLocations.items[0]?.sourceName, "CI Synthetic Source");
  assert.equal(mapLocations.items[0]?.longitude, -0.1276);
  assert.equal(mapLocations.items[0]?.latitude, 51.5072);

  const counts = await client.query(
    "SELECT " +
    "(SELECT count(*) FROM gia.legal_entities WHERE id = $1) AS legal_entities, " +
    "(SELECT count(*) FROM gia.organization_units WHERE id = $2) AS organizations, " +
    "(SELECT count(*) FROM gia.games WHERE id = $3) AS games, " +
    "(SELECT count(*) FROM gia.award_nominations WHERE award_category_id = $4) AS awards, " +
    "(SELECT count(*) FROM gia.storefront_terms WHERE storefront_id = $5) AS store_terms, " +
    "(SELECT count(*) FROM gia.market_observations WHERE security_id = $6) AS market_observations, " +
    "(SELECT count(*) FROM gia.financial_observations WHERE entity_id = $1) AS financial_observations, " +
    "(SELECT count(*) FROM gia.news_items WHERE id = $7) AS news",
    [legalEntityId, studioId, gameId, awardCategoryId, storeId, securityId, newsId],
  );

  for (const value of Object.values(counts.rows[0])) {
    assert.equal(Number(value), 1, "Each synthetic relation should be visible inside its transaction");
  }

  console.log("Database smoke test passed: source evidence, organizations, geography, games, awards, stores, markets, finance and newsroom.");
  console.log("PostGIS: " + extensions.rows[0].postgis_version);
} finally {
  await client.query("ROLLBACK").catch(() => undefined);
  client.release();
  await pool.end();
}
