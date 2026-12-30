#!/usr/bin/env node
import { closeDatabasePool } from "@gia/database";
import {
  listCities,
  listCountries,
  listGames,
  listMapLocations,
  listOrganizations,
} from "@gia/database/directory";
import {
  listAwardPrograms,
  listAwardResults,
  listDataSources,
  listFinancialObservations,
  listFranchises,
  listGameReleaseCalendar,
  listIngestionActivity,
  listMarketSecurities,
  listPublishedNews,
  listPublishedReports,
  listStorefronts,
} from "@gia/database/operations";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const PAGE_SIZE = 50;
const DEFAULT_MAX_RECORDS = 5000;

function positiveInteger(value, fallback, label) {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(label + " must be a positive safe integer.");
  }
  return parsed;
}

function display(value, fallback = "Not disclosed") {
  return value === null || value === undefined || value === "" ? fallback : String(value);
}

function pageCells(record, cells) {
  return { ...record, cells: cells.map((value) => display(value, "—")) };
}

async function collectPages(listFunction, options = {}, maxRecords = DEFAULT_MAX_RECORDS) {
  const maxPages = Math.max(1, Math.ceil(maxRecords / PAGE_SIZE));
  const items = [];
  let total = 0;
  let totalPages = 1;

  for (let page = 1; page <= totalPages && page <= maxPages; page += 1) {
    const result = await listFunction({ ...options, page, pageSize: PAGE_SIZE });
    if (!Array.isArray(result.items)) throw new Error("A directory query returned an invalid item list.");
    total = Number.isFinite(result.total) ? result.total : total;
    totalPages = Number.isSafeInteger(result.totalPages) ? result.totalPages : page;
    items.push(...result.items);
    if (!result.items.length) break;
  }

  return {
    items: items.slice(0, maxRecords),
    total,
    truncated: total > items.length || totalPages > maxPages,
  };
}

function mergeOrganizations(developers, publishers) {
  const merged = new Map();
  for (const organization of [...developers, ...publishers]) {
    const existing = merged.get(organization.id);
    if (!existing) {
      merged.set(organization.id, { ...organization, roles: [...new Set(organization.roles || [])] });
      continue;
    }
    existing.roles = [...new Set([...(existing.roles || []), ...(organization.roles || [])])];
  }
  return [...merged.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

function sourceStatus(source) {
  const policyCleared = source.redistributionStatus === "allowed"
    && Boolean(source.policyReviewedAt)
    && (!source.attributionRequired || Boolean(source.attributionText?.trim()));
  if (source.enabled && policyCleared) return "active";
  if (!policyCleared) return "review_required";
  return "not_configured";
}

async function buildSnapshot() {
  const maxRecords = positiveInteger(process.env.SNAPSHOT_MAX_RECORDS, DEFAULT_MAX_RECORDS, "SNAPSHOT_MAX_RECORDS");
  if (maxRecords > 10000) throw new Error("SNAPSHOT_MAX_RECORDS cannot exceed 10000 per collection.");
  const truncated = {};

  const [developerResult, publisherResult] = await Promise.all([
    collectPages((filters) => listOrganizations({ ...filters, role: "developer" }), {}, maxRecords),
    collectPages((filters) => listOrganizations({ ...filters, role: "publisher" }), {}, maxRecords),
  ]);
  const organizations = mergeOrganizations(developerResult.items, publisherResult.items);
  truncated.organizations = developerResult.truncated || publisherResult.truncated;

  const gamesResult = await collectPages(listGames, {}, maxRecords);
  const countriesResult = await collectPages(listCountries, {}, 1000);
  const citiesResult = await collectPages(listCities, {}, maxRecords);
  const mapResult = await listMapLocations({ limit: 5000 });

  const releaseResult = await collectPages(listGameReleaseCalendar, {}, maxRecords);
  const awardResult = await collectPages(listAwardResults, {}, maxRecords);
  const awardProgramsResult = await collectPages(listAwardPrograms, {}, maxRecords);
  const franchiseResult = await collectPages(listFranchises, {}, maxRecords);
  const financialResult = await collectPages(listFinancialObservations, {}, maxRecords);
  const marketResult = await collectPages(listMarketSecurities, {}, maxRecords);
  const storefrontResult = await collectPages(listStorefronts, {}, maxRecords);
  const newsResult = await collectPages(listPublishedNews, {}, maxRecords);
  const reportResult = await collectPages(listPublishedReports, {}, maxRecords);
  const sourceRows = await listDataSources();
  const activityResult = await collectPages(listIngestionActivity, {}, 500);
  const publicSourceKeys = new Set(sourceRows
    .filter((source) => source.enabled
      && source.redistributionStatus === "allowed"
      && Boolean(source.policyReviewedAt)
      && (!source.attributionRequired || Boolean(source.attributionText?.trim())))
    .map((source) => source.sourceKey));
  const publicActivity = activityResult.items
    .filter((row) => publicSourceKeys.has(row.sourceKey))
    .map((row) => ({
      id: row.id,
      source: row.sourceName,
      connector: row.connectorKey,
      startedAt: row.startedAt,
      finishedAt: row.finishedAt,
      recordsSeen: row.recordsSeen,
      recordsCreated: row.recordsCreated,
      recordsUpdated: row.recordsUpdated,
      status: row.status,
      pagesRead: row.pagesRead,
    }));

  const generatedAt = new Date().toISOString();
  const snapshot = {
    schemaVersion: 1,
    mode: "static-published",
    generatedAt,
    snapshotVersion: generatedAt.replace(/[-:.TZ]/g, ""),
    refreshIntervalMinutes: 30,
    notice: "Public snapshot generated from canonical records. Only approved, rights-cleared public information is included.",
    dataStatus: "published",
    organizations,
    games: gamesResult.items,
    countries: countriesResult.items.map((row) => pageCells(row, [
      row.nameEn,
      row.isoAlpha2,
      [row.regionName, row.subregionName].filter(Boolean).join(" / "),
      row.cityCount,
      row.publicLocationCount,
    ])),
    cities: citiesResult.items.map((row) => pageCells(row, [
      row.name,
      row.countryName + " · " + row.countryCode,
      row.regionName,
      row.publicLocationCount,
      row.centroidPrecision,
    ])),
    mapLocations: mapResult.items,
    releases: releaseResult.items.map((row) => pageCells(row, [
      row.gameTitle, row.platformName, row.releaseDate, row.countryName, row.datePrecision,
    ])),
    updates: newsResult.items
      .filter((row) => Boolean(row.relatedGame))
      .map((row) => pageCells(row, [
        row.relatedGame, row.headline, row.summary, row.publishedAt || row.eventDate, row.sourceName,
      ])),
    awards: awardResult.items.map((row) => pageCells(row, [
      row.programName, row.editionLabel, row.categoryName, row.nomineeName, row.outcome,
    ])),
    franchises: franchiseResult.items.map((row) => pageCells(row, [
      row.canonicalName, row.gameCount, (row.relationKinds || []).join(", "),
      row.firstReleaseDate, row.latestReleaseDate,
    ])),
    financials: financialResult.items.map((row) => pageCells(row, [
      row.entityName, row.metricKey,
      row.valueNumeric !== null
        ? [row.valueNumeric, row.currencyCode, row.valueUnit].filter(Boolean).join(" ")
        : row.rangeMin !== null || row.rangeMax !== null
          ? [row.rangeMin, row.rangeMax].filter(Boolean).join("–") + " " + row.valueUnit
          : row.measurementKind,
      [row.periodStart, row.periodEnd].filter(Boolean).join(" – "),
      row.sourceName,
    ])),
    markets: marketResult.items.map((row) => pageCells(row, [
      row.legalName, row.ticker, row.exchangeName, row.currencyCode, row.listingStatus,
    ])),
    stores: storefrontResult.items.map((row) => pageCells(row, [
      row.displayName, row.storefrontKind,
      row.publicRevenueSharePercent === null ? "Not disclosed" : row.publicRevenueSharePercent + "%",
      row.revenueShareRegion, row.lastTermsObservedAt,
    ])),
    newsroom: newsResult.items.map((row) => pageCells(row, [
      row.headline, row.summary, row.relatedGame || "Industry", row.publishedAt || row.eventDate, row.sourceName,
    ])),
    reports: reportResult.items.map((row) => pageCells(row, [
      row.title, row.periodStart + " – " + row.periodEnd,
      row.methodologyVersion, row.dataCutoffAt, "Published",
    ])),
    recognition: awardProgramsResult.items.map((row) => pageCells(row, [
      row.displayName, row.latestAwardYear, row.organizerName, row.editionCount, row.websiteUrl,
    ])),
    sources: sourceRows.map((row) => ({
      key: row.sourceKey,
      name: row.displayName,
      category: row.sourceCategory,
      status: sourceStatus(row),
      rights: row.redistributionStatus,
      lastSyncAt: row.latestRunAt,
      baseUrl: row.baseUrl,
      termsUrl: row.termsUrl,
      licence: row.licenseName,
      licenceUrl: row.licenseUrl,
      attributionRequired: row.attributionRequired,
      attributionText: row.attributionText,
      policyReviewedAt: row.policyReviewedAt,
    })),
    activity: publicActivity,
    truncated: {
      ...truncated,
      games: gamesResult.truncated,
      countries: countriesResult.truncated,
      cities: citiesResult.truncated,
      mapLocations: mapResult.truncated,
      releases: releaseResult.truncated,
      updates: newsResult.truncated,
      awards: awardResult.truncated,
      franchises: franchiseResult.truncated,
      financials: financialResult.truncated,
      markets: marketResult.truncated,
      stores: storefrontResult.truncated,
      newsroom: newsResult.truncated,
      reports: reportResult.truncated,
      recognition: awardProgramsResult.truncated,
      sources: sourceRows.length >= 100,
      activity: activityResult.truncated,
    },
    counts: {
      organizations: organizations.length,
      games: gamesResult.items.length,
      countries: countriesResult.items.length,
      cities: citiesResult.items.length,
      mapLocations: mapResult.items.length,
      releases: releaseResult.items.length,
      updates: newsResult.items.filter((row) => Boolean(row.relatedGame)).length,
      awards: awardResult.items.length,
      franchises: franchiseResult.items.length,
      financials: financialResult.items.length,
      markets: marketResult.items.length,
      stores: storefrontResult.items.length,
      newsroom: newsResult.items.length,
      reports: reportResult.items.length,
      recognition: awardProgramsResult.items.length,
      sources: sourceRows.length,
      activity: publicActivity.length,
    },
  };

  for (const key of ["organizations", "games", "countries", "cities", "mapLocations", "sources", "activity"]) {
    if (!Array.isArray(snapshot[key])) throw new Error("Public snapshot schema validation failed for " + key);
  }
  return snapshot;
}

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL is required. The previous published snapshot will be preserved.");
  }

  const outputPath = resolve(process.env.SNAPSHOT_OUTPUT || "site/data/snapshot.json");
  const temporaryPath = outputPath + ".tmp";
  await mkdir(dirname(outputPath), { recursive: true });

  try {
    const snapshot = await buildSnapshot();
    const serialized = JSON.stringify(snapshot, null, 2) + "\n";
    JSON.parse(serialized);
    await writeFile(temporaryPath, serialized, "utf8");
    await rename(temporaryPath, outputPath);

    const rowCount = Object.values(snapshot.counts).reduce((sum, count) => sum + count, 0);
    console.log(JSON.stringify({
      status: "published-snapshot-ready",
      generatedAt: snapshot.generatedAt,
      snapshotVersion: snapshot.snapshotVersion,
      totalRows: rowCount,
      counts: snapshot.counts,
      truncated: snapshot.truncated,
      outputPath,
    }, null, 2));
  } finally {
    await closeDatabasePool();
  }
}

main().catch(async (error) => {
  console.error("Public snapshot export failed:", error instanceof Error ? error.message : String(error));
  try {
    await closeDatabasePool();
  } catch {
    // Preserve the original export failure.
  }
  process.exitCode = 1;
});
