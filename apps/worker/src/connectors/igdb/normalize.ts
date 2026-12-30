import { createHash } from "node:crypto";
import type { ExternalEntityCandidateInput } from "@gia/database/external-candidates";
import type { IgdbRecord } from "./client.ts";

function textValue(value: unknown, maximum = 300): string | null {
  if (typeof value !== "string") return null;
  const valueTrimmed = value.trim();
  return valueTrimmed && valueTrimmed.length <= maximum ? valueTrimmed : null;
}

function safeId(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

function safeSlug(value: unknown): string | null {
  const slug = textValue(value, 160);
  return slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null;
}

function safeDate(unixSeconds: unknown): string | null {
  if (typeof unixSeconds !== "number" || !Number.isSafeInteger(unixSeconds) || unixSeconds <= 0) return null;
  const date = new Date(unixSeconds * 1000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function safeIgdbPageUrl(value: unknown, entityKind: "game" | "organization_unit", slug: string | null): string | null {
  const expectedPath = entityKind === "game" ? "/games/" : "/companies/";
  if (typeof value === "string") {
    try {
      const url = new URL(value);
      if (
        url.protocol === "https:" &&
        url.hostname === "www.igdb.com" &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash &&
        url.pathname.startsWith(expectedPath) &&
        /^[a-z0-9-]+$/.test(url.pathname.slice(expectedPath.length))
      ) {
        return "https://www.igdb.com" + url.pathname;
      }
    } catch {
      // Use a validated slug below when the provider URL is missing or malformed.
    }
  }
  return slug ? "https://www.igdb.com" + expectedPath + slug : null;
}

function relationRecords(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is Record<string, unknown> =>
    Boolean(row) && typeof row === "object" && !Array.isArray(row),
  );
}

function hashCandidate(value: Record<string, unknown>): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export function normalizeIgdbGames(records: readonly IgdbRecord[]): ExternalEntityCandidateInput[] {
  const byId = new Map<number, ExternalEntityCandidateInput>();
  for (const record of records) {
    const id = safeId(record.id);
    const name = textValue(record.name);
    const slug = safeSlug(record.slug);
    const sourceUrl = safeIgdbPageUrl(record.url, "game", slug);
    if (!id || !name || !sourceUrl) continue;

    const platforms = relationRecords(record.platforms)
      .map((platform) => ({ id: safeId(platform.id), name: textValue(platform.name, 150) }))
      .filter((platform): platform is { id: number; name: string } => platform.id !== null && platform.name !== null)
      .sort((left, right) => left.id - right.id)
      .slice(0, 30);

    const genres = relationRecords(record.genres)
      .map((genre) => ({ id: safeId(genre.id), name: textValue(genre.name, 150) }))
      .filter((genre): genre is { id: number; name: string } => genre.id !== null && genre.name !== null)
      .sort((left, right) => left.id - right.id)
      .slice(0, 30);

    const gameType = record.game_type && typeof record.game_type === "object"
      ? textValue((record.game_type as Record<string, unknown>).name, 100)
      : null;

    const involvedCompanies = relationRecords(record.involved_companies)
      .map((item) => {
        const company = item.company && typeof item.company === "object"
          ? item.company as Record<string, unknown>
          : null;
        return {
          id: company ? safeId(company.id) : null,
          name: company ? textValue(company.name, 250) : null,
          developer: item.developer === true,
          publisher: item.publisher === true,
        };
      })
      .filter((company) => company.id !== null && company.name !== null)
      .sort((left, right) => left.id! - right.id!)
      .slice(0, 50);

    const candidateData: Record<string, unknown> = {
      provider: "IGDB",
      slug,
      firstReleaseDate: safeDate(record.first_release_date),
      gameType,
      platforms,
      genres,
      involvedCompanies,
    };
    const candidate: ExternalEntityCandidateInput = {
      entityKind: "game",
      sourceExternalId: String(id),
      sourceUrl,
      canonicalName: name,
      candidateData,
      candidateSha256: hashCandidate({ entityKind: "game", sourceExternalId: String(id), canonicalName: name, candidateData }),
    };
    byId.set(id, candidate);
  }
  return [...byId.entries()].sort(([left], [right]) => left - right).map(([, candidate]) => candidate);
}

export function normalizeIgdbCompanies(records: readonly IgdbRecord[]): ExternalEntityCandidateInput[] {
  const byId = new Map<number, ExternalEntityCandidateInput>();
  for (const record of records) {
    const id = safeId(record.id);
    const name = textValue(record.name);
    const slug = safeSlug(record.slug);
    const sourceUrl = safeIgdbPageUrl(record.url, "organization_unit", slug);
    if (!id || !name || !sourceUrl) continue;

    const websites = relationRecords(record.websites)
      .map((website) => {
        const rawUrl = textValue(website.url, 1000);
        if (!rawUrl) return null;
        try {
          const url = new URL(rawUrl);
          if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
          url.search = "";
          url.hash = "";
          return url.toString().slice(0, 1000);
        } catch {
          return null;
        }
      })
      .filter((url): url is string => url !== null)
      .sort((left, right) => left.localeCompare(right, "en"))
      .slice(0, 10);

    const candidateData: Record<string, unknown> = {
      provider: "IGDB",
      slug,
      websiteCandidates: websites,
    };
    const candidate: ExternalEntityCandidateInput = {
      entityKind: "organization_unit",
      sourceExternalId: String(id),
      sourceUrl,
      canonicalName: name,
      candidateData,
      candidateSha256: hashCandidate({
        entityKind: "organization_unit",
        sourceExternalId: String(id),
        canonicalName: name,
        candidateData,
      }),
    };
    byId.set(id, candidate);
  }
  return [...byId.entries()].sort(([left], [right]) => left - right).map(([, candidate]) => candidate);
}
