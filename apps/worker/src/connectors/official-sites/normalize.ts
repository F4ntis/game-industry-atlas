import type { OfficialPageMetadata } from "./client.ts";

export type NormalizedOfficialPage = OfficialPageMetadata & {
  pageUrl: string;
  contentSha256: string;
};

export function normalizeOfficialPage(
  page: NormalizedOfficialPage,
): {
  pageUrl: string;
  canonicalUrl: string | null;
  title: string | null;
  description: string | null;
  publishedAt: string | null;
  modifiedAt: string | null;
  contentSha256: string;
} {
  const pageUrl = new URL(page.pageUrl);
  if (pageUrl.protocol !== "https:" || pageUrl.username || pageUrl.password || pageUrl.search || pageUrl.hash) {
    throw new Error("Official page URL must be a clean HTTPS URL.");
  }
  if (!/^[a-f0-9]{64}$/.test(page.contentSha256)) throw new Error("Official page content hash is invalid.");
  const clean = (value: string | null, maximum: number): string | null => {
    if (value === null) return null;
    const normalized = value.replace(/\s+/g, " ").trim();
    if (!normalized) return null;
    return normalized.slice(0, maximum);
  };
  const date = (value: string | null): string | null => {
    if (!value) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  };
  let canonicalUrl: string | null = null;
  if (page.canonicalUrl) {
    try {
      const canonical = new URL(page.canonicalUrl);
      if (canonical.protocol === "https:" && canonical.origin === pageUrl.origin &&
          !canonical.username && !canonical.password && !canonical.search && !canonical.hash) {
        canonicalUrl = canonical.toString();
      }
    } catch { /* Invalid canonical URL is omitted. */ }
  }
  return {
    pageUrl: pageUrl.toString(),
    canonicalUrl,
    title: clean(page.title, 300),
    description: clean(page.description, 1000),
    publishedAt: date(page.publishedAt),
    modifiedAt: date(page.modifiedAt),
    contentSha256: page.contentSha256,
  };
}
