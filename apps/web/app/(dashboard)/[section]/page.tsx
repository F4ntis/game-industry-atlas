import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isDatabaseConfigured } from "@gia/database";
import { listDataSources, listIngestionActivity, type IngestionRunStatus } from "@gia/database/operations";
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
