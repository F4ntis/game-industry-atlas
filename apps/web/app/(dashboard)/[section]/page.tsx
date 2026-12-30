import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isDatabaseConfigured } from "@gia/database";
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
  type IngestionRunStatus,
} from "@gia/database/operations";
import {
  listCities,
  listCountries,
  listGames,
  listOrganizations,
  type GameDevelopmentStatus,
  type OrganizationDirectoryRole,
} from "@gia/database/directory";
import { SectionPage, type SectionDataState, type SectionQueryFilters, type SectionRecordPage } from "@/components/dashboard/section-page";
import { ReviewInbox } from "@/components/dashboard/review-inbox";
import { sectionConfigs } from "@/lib/sections";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

type SectionPageProps = {
  params: Promise<{ section: string }>;
  searchParams?: Promise<SearchParams>;
};

const gameStatuses = new Set<GameDevelopmentStatus>([
  "rumoured",
  "announced",
  "in_development",
  "early_access",
  "released",
  "cancelled",
  "unknown",
]);

function firstValue(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

function parsePage(value?: string) {
  const page = Number(value ?? "1");
  return Number.isSafeInteger(page) && page >= 1 && page <= 10_000 ? page : 1;
}

function parseCountry(value?: string) {
  const country = value?.trim().toUpperCase();
  return country && /^[A-Z]{2}$/.test(country) ? country : undefined;
}

function parseQuery(value?: string) {
  const query = value?.trim();
  return query ? query.slice(0, 100) : undefined;
}

export function generateStaticParams() {
  return Object.keys(sectionConfigs).map((section) => ({ section }));
}

export async function generateMetadata({ params }: SectionPageProps): Promise<Metadata> {
  const { section } = await params;
  const config = sectionConfigs[section];
  if (!config) return { title: "Not found" };
  return { title: config.title };
}

export default async function SectionRoute({ params, searchParams }: SectionPageProps) {
  const { section } = await params;
  const config = sectionConfigs[section];
  if (!config) notFound();
  if (section === "review-inbox") return <ReviewInbox />;

  const rawFilters = searchParams ? await searchParams : {};
  const rawQuery = firstValue(rawFilters.q);
  const rawCountry = firstValue(rawFilters.country);
  const rawStatus = firstValue(rawFilters.status);
  const rawPlatform = firstValue(rawFilters.platform);
  const filters: SectionQueryFilters = {
    q: parseQuery(rawQuery),
    country: parseCountry(rawCountry),
    status: rawStatus,
    platform: rawPlatform,
  };
  const page = parsePage(firstValue(rawFilters.page));
  let dataState: SectionDataState = "not_configured";
  let recordPage: SectionRecordPage | undefined;

  if (isDatabaseConfigured() && (section === "developers" || section === "publishers")) {
    try {
      const result = await listOrganizations({
        role: section as OrganizationDirectoryRole,
        countryCode: filters.country,
        query: filters.q,
        page,
        pageSize: 20,
      });
      dataState = "connected";
      recordPage = {
        records: result.items.map((organization) => ({
          id: organization.id,
          href: "/" + section + "/" + encodeURIComponent(organization.slug ?? organization.id),
          cells: [
            organization.displayName,
            organization.countryName ?? "Not disclosed",
            organization.cityName ?? "Not disclosed",
            section === "developers"
              ? organization.operatingStatus.replaceAll("_", " ")
              : organization.unitType.replaceAll("_", " "),
            organization.lastVerifiedAt?.slice(0, 10) ?? "Not verified",
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "games") {
    const status = filters.status && gameStatuses.has(filters.status as GameDevelopmentStatus)
      ? filters.status as GameDevelopmentStatus
      : undefined;
    const platform = filters.platform && /^[a-z0-9][a-z0-9._-]{1,79}$/.test(filters.platform)
      ? filters.platform
      : undefined;

    try {
      const result = await listGames({
        status,
        countryCode: filters.country,
        platformKey: platform,
        query: filters.q,
        page,
        pageSize: 20,
      });
      dataState = "connected";
      recordPage = {
        records: result.items.map((game) => ({
          id: game.id,
          href: "/games/" + encodeURIComponent(game.slug ?? game.id),
          cells: [
            game.title,
            game.developers.map((developer) => developer.name).join(", ") || "Not disclosed",
            game.publishers.map((publisher) => publisher.name).join(", ") || "Not disclosed",
            game.platforms.join(", ") || "Not disclosed",
            game.developmentStatus.replaceAll("_", " "),
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "countries") {
    try {
      const result = await listCountries({ query: filters.q, page, pageSize: 20 });
      dataState = "connected";
      recordPage = {
        records: result.items.map((country) => ({
          id: country.isoAlpha2,
          cells: [
            country.nameEn,
            country.isoAlpha2 + " · " + country.isoAlpha3,
            [country.regionName, country.subregionName].filter(Boolean).join(" / ") || "Not classified",
            String(country.cityCount),
            String(country.publicLocationCount),
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "cities") {
    try {
      const result = await listCities({
        countryCode: filters.country,
        query: filters.q,
        page,
        pageSize: 20,
      });
      dataState = "connected";
      recordPage = {
        records: result.items.map((city) => ({
          id: city.id,
          cells: [
            city.name,
            city.countryName + " · " + city.countryCode,
            city.regionName ?? "Not classified",
            String(city.publicLocationCount),
            city.centroidPrecision.replaceAll("_", " "),
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "data-sources") {
    try {
      const result = await listDataSources();
      dataState = "connected";
      recordPage = {
        records: result.map((source) => ({
          id: source.id,
          cells: [
            source.displayName,
            source.sourceCategory.replaceAll("_", " "),
            source.licenseName ?? "Not specified",
            source.redistributionStatus.replaceAll("_", " "),
            source.latestRunAt?.slice(0, 10) ?? "No sync yet",
          ],
        })),
        total: result.length,
        page: 1,
        pageSize: Math.max(1, result.length),
        totalPages: 1,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "data-activity") {
    const runStatuses = new Set<IngestionRunStatus>(["queued", "running", "succeeded", "partial", "failed", "cancelled"]);
    const runStatus = filters.status && runStatuses.has(filters.status as IngestionRunStatus)
      ? filters.status as IngestionRunStatus
      : undefined;
    try {
      const result = await listIngestionActivity({
        status: runStatus,
        query: filters.q,
        page,
        pageSize: 20,
      });
      dataState = "connected";
      recordPage = {
        records: result.items.map((run) => ({
          id: run.id,
          cells: [
            run.connectorKey,
            run.sourceName,
            run.startedAt.slice(0, 10),
            run.status,
            `${run.recordsCreated} created · ${run.recordsUpdated} updated`,
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "franchises") {
    try {
      const result = await listFranchises({ query: filters.q, page, pageSize: 20 });
      dataState = "connected";
      recordPage = {
        records: result.items.map((franchise) => ({
          id: franchise.id,
          cells: [
            franchise.canonicalName,
            franchise.gameCount.toLocaleString("en-US"),
            franchise.relationKinds.map((kind) => kind.replaceAll("_", " ")).join(", ") || "No relations",
            franchise.firstReleaseDate ?? "No sourced date",
            franchise.latestReleaseDate ?? "No sourced date",
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "releases") {
    try {
      const result = await listGameReleaseCalendar({
        query: filters.q,
        status: filters.status,
        page,
        pageSize: 20,
      });
      dataState = "connected";
      recordPage = {
        records: result.items.map((release) => ({
          id: release.id,
          cells: [
            release.gameTitle,
            release.platformName,
            release.releaseDate ?? "Date not announced",
            release.countryName ?? "Global / not specified",
            release.releaseStatus.replaceAll("_", " ") + " · " + release.datePrecision,
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "awards") {
    try {
      const result = await listAwardResults({
        query: filters.q,
        outcome: filters.status,
        page,
        pageSize: 20,
      });
      dataState = "connected";
      recordPage = {
        records: result.items.map((award) => ({
          id: award.id,
          cells: [
            award.programName,
            award.awardYear + " · " + award.editionLabel,
            award.categoryName,
            award.nomineeName + " · " + award.nomineeKind,
            award.outcome.replaceAll("_", " "),
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "recognition") {
    try {
      const result = await listAwardPrograms({ query: filters.q, page, pageSize: 20 });
      dataState = "connected";
      recordPage = {
        records: result.items.map((program) => ({
          id: program.id,
          cells: [
            program.displayName,
            program.organizerName ?? "Not specified",
            program.countryName ?? "International / not specified",
            program.editionCount.toLocaleString("en-US"),
            program.latestAwardYear?.toString() ?? "No editions recorded",
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "stores") {
    try {
      const result = await listStorefronts({ query: filters.q, page, pageSize: 20 });
      dataState = "connected";
      recordPage = {
        records: result.items.map((store) => ({
          id: store.id,
          cells: [
            store.displayName,
            store.storefrontKind.replaceAll("_", " "),
            store.publicRevenueSharePercent
              ? store.publicRevenueSharePercent + "% · " + (store.revenueShareBasis ?? "basis not specified")
              : "No public fee found",
            store.revenueShareRegion ?? "Region not specified",
            store.lastTermsObservedAt?.slice(0, 10) ?? "No public terms observed",
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "financials") {
    try {
      const result = await listFinancialObservations({
        query: filters.q,
        measurementKind: filters.status,
        page,
        pageSize: 20,
      });
      dataState = "connected";
      recordPage = {
        records: result.items.map((observation) => {
          const value = observation.measurementKind === "not_disclosed"
            ? "Not disclosed"
            : observation.measurementKind === "range"
              ? (observation.rangeMin ?? "—") + " – " + (observation.rangeMax ?? "—")
              : observation.valueNumeric ?? "—";
          return {
            id: observation.id,
            cells: [
              observation.entityName,
              observation.metricKey.replaceAll("_", " "),
              [value, observation.currencyCode ?? observation.valueUnit].join(" "),
              observation.periodStart && observation.periodEnd
                ? observation.periodStart + " – " + observation.periodEnd
                : observation.periodEnd ?? observation.periodStart ?? "Period not specified",
              observation.measurementKind.replaceAll("_", " ") + " · " + observation.sourceName,
            ],
          };
        }),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "markets") {
    try {
      const result = await listMarketSecurities({
        query: filters.q,
        listingStatus: filters.status,
        page,
        pageSize: 20,
      });
      dataState = "connected";
      recordPage = {
        records: result.items.map((security) => ({
          id: security.id,
          cells: [
            security.legalName,
            security.ticker,
            security.exchangeName + (security.micCode ? " · " + security.micCode : ""),
            security.currencyCode,
            security.observedValue
              ? security.observationKind + " · " + security.observedValue + " " + (security.observationCurrency ?? security.currencyCode) +
                " · " + (security.feedTiming ?? "timing unknown")
              : "No rights-cleared observation",
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && (section === "newsroom" || section === "updates")) {
    try {
      const result = await listPublishedNews({
        query: filters.q,
        gameOnly: section === "updates",
        page,
        pageSize: 20,
      });
      dataState = "connected";
      recordPage = {
        records: result.items.map((news) => ({
          id: news.id,
          cells: section === "updates"
            ? [
                news.relatedGame ?? "Game not linked",
                news.headline,
                "Source-linked update",
                news.publishedAt?.slice(0, 10) ?? "Publication date not supplied",
                news.sourceName,
              ]
            : [
                news.headline,
                news.sourceName,
                news.relatedGame ?? "Industry-wide",
                news.publishedAt?.slice(0, 10) ?? "Publication date not supplied",
                "Published · rights cleared",
              ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  } else if (isDatabaseConfigured() && section === "reports") {
    try {
      const result = await listPublishedReports({ query: filters.q, page, pageSize: 20 });
      dataState = "connected";
      recordPage = {
        records: result.items.map((report) => ({
          id: report.id,
          cells: [
            report.title,
            report.reportKey,
            report.methodologyVersion,
            report.dataCutoffAt.slice(0, 10),
            "Published",
          ],
        })),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      };
    } catch {
      dataState = "unavailable";
    }
  }

  return (
    <SectionPage
      config={config}
      dataState={dataState}
      recordPage={recordPage}
      filters={filters}
    />
  );
}
