import { lookup as dnsLookup } from "node:dns";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { createHash } from "node:crypto";

const USER_AGENT = "GAME-INDUSTRY-ATLAS/0.9 (+https://github.com/F4ntis/game-industry-atlas)";
const MAX_HTML_BYTES = 512 * 1024;
const MAX_ROBOTS_BYTES = 64 * 1024;
const REQUEST_TIMEOUT_MS = 12_000;
const MIN_HOST_DELAY_MS = 10_000;

export class OfficialSiteError extends Error {
  readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = "OfficialSiteError";
    this.code = code;
  }
}

function ipv4IsPublic(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = parts as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 168 || (b === 0 && c === 0) || (b === 0 && c === 2))) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

export function isPublicIpAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return ipv4IsPublic(address);
  if (family !== 6) return false;
  const normalized = address.toLowerCase().split("%")[0];
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice(7);
    if (isIP(mapped) === 4) return ipv4IsPublic(mapped);
    return false;
  }
  // Restrict IPv6 to global unicast 2000::/3 and deny special-use/documentation ranges.
  const first = Number.parseInt(normalized.split(":")[0] || "0", 16);
  if (first < 0x2000 || first > 0x3fff) return false;
  if (normalized.startsWith("2001:db8:") || normalized.startsWith("2001:0000:") || normalized.startsWith("2002:")) return false;
  return true;
}

function safeLookup(hostname: string, options: { all?: boolean }, callback: (...args: unknown[]) => void) {
  dnsLookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
    if (error) {
      callback(error);
      return;
    }
    if (!addresses.length || addresses.some((item) => !isPublicIpAddress(item.address))) {
      callback(Object.assign(new Error("Non-public address resolution is blocked"), { code: "EHOSTUNREACH" }));
      return;
    }
    if (options?.all) {
      callback(null, addresses);
      return;
    }
    callback(null, addresses[0].address, addresses[0].family);
  });
}

export function validateOfficialPageUrl(value: string, baseUrl: string): string {
  if (typeof value !== "string" || value.length > 2000) {
    throw new OfficialSiteError("Page URL is invalid or too long", "invalid_url");
  }
  try {
    const url = new URL(value);
    const base = new URL(baseUrl);
    const hostname = url.hostname.toLowerCase();
    if (
      url.protocol !== "https:" ||
      url.origin !== base.origin ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.port ||
      isIP(hostname) !== 0 ||
      !hostname.includes(".") ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      hostname.endsWith(".test") ||
      hostname.endsWith(".invalid")
    ) {
      throw new OfficialSiteError("Only clean HTTPS pages on the registered public source origin are allowed", "url_not_allowed");
    }
    return url.toString();
  } catch (error) {
    if (error instanceof OfficialSiteError) throw error;
    throw new OfficialSiteError("Page URL must be a valid HTTPS URL on the registered source origin", "invalid_url");
  }
}

type TextResponse = { statusCode: number; contentType: string; body: string };

function requestText(urlValue: string, maxBytes: number): Promise<TextResponse> {
  const url = new URL(urlValue);
  if (url.protocol !== "https:" || isIP(url.hostname) !== 0) {
    return Promise.reject(new OfficialSiteError("Only HTTPS hostnames are supported", "url_not_allowed"));
  }
  return new Promise((resolve, reject) => {
    const request = httpsRequest({
      protocol: "https:",
      hostname: url.hostname,
      port: 443,
      path: url.pathname + url.search,
      method: "GET",
      servername: url.hostname,
      lookup: safeLookup as never,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.8",
        "Accept-Encoding": "identity",
        Connection: "close",
      },
    }, (response) => {
      const statusCode = response.statusCode ?? 0;
      const contentType = String(response.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
      const declaredLength = Number(response.headers["content-length"] ?? "0");
      if (declaredLength > maxBytes) {
        response.destroy();
        reject(new OfficialSiteError("The provider response exceeded the size limit", "response_too_large"));
        return;
      }
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      response.on("data", (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        totalBytes += buffer.length;
        if (totalBytes > maxBytes) {
          response.destroy(new OfficialSiteError("The provider response exceeded the size limit", "response_too_large"));
          return;
        }
        chunks.push(buffer);
      });
      response.on("end", () => resolve({
        statusCode,
        contentType,
        body: Buffer.concat(chunks).toString("utf8"),
      }));
      response.on("error", (error) => reject(
        error instanceof OfficialSiteError ? error : new OfficialSiteError("Official website response failed", "response_error"),
      ));
    });
    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(new OfficialSiteError("Official website request timed out", "request_timeout"));
    });
    request.on("error", (error) => reject(
      error instanceof OfficialSiteError ? error : new OfficialSiteError("Official website request failed", "network_error"),
    ));
    request.end();
  });
}

type RobotsRule = { allow: boolean; path: string };

export type RobotsPolicy = { rules: RobotsRule[]; crawlDelayMs: number };

export function parseRobotsTxt(text: string, userAgent = "GAME-INDUSTRY-ATLAS"): RobotsPolicy {
  if (typeof text !== "string" || Buffer.byteLength(text, "utf8") > MAX_ROBOTS_BYTES) {
    throw new OfficialSiteError("robots.txt is invalid or too large", "robots_invalid");
  }
  const groups: Array<{ agents: string[]; rules: RobotsRule[]; crawlDelayMs: number }> = [];
  let current: { agents: string[]; rules: RobotsRule[]; crawlDelayMs: number } | null = null;
  let hasDirective = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split("#", 1)[0].trim();
    if (!line) continue;
    const separator = line.indexOf(":");
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (key === "user-agent") {
      if (!current || hasDirective) {
        current = { agents: [], rules: [], crawlDelayMs: MIN_HOST_DELAY_MS };
        groups.push(current);
        hasDirective = false;
      }
      current.agents.push(value.toLowerCase());
      continue;
    }
    if (!current) continue;
    if (key === "allow" || key === "disallow") {
      if (value) current.rules.push({ allow: key === "allow", path: value });
      hasDirective = true;
    } else if (key === "crawl-delay") {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0 && seconds <= 86_400) {
        current.crawlDelayMs = Math.max(current.crawlDelayMs, seconds * 1000);
      }
      hasDirective = true;
    }
  }

  const agent = userAgent.toLowerCase();
  const exact = groups.filter((group) => group.agents.some((value) => value !== "*" && agent.includes(value)));
  const selected = exact.length ? exact : groups.filter((group) => group.agents.includes("*"));
  return {
    rules: selected.flatMap((group) => group.rules),
    crawlDelayMs: Math.max(MIN_HOST_DELAY_MS, ...selected.map((group) => group.crawlDelayMs), 0),
  };
}

function robotsPatternMatches(rule: string, path: string): boolean {
  const escaped = rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\$$/, "$");
  try {
    return new RegExp("^" + escaped).test(path);
  } catch {
    return false;
  }
}

export function isRobotsPathAllowed(policy: RobotsPolicy, pathname: string): boolean {
  let best: RobotsRule | null = null;
  for (const rule of policy.rules) {
    if (!robotsPatternMatches(rule.path, pathname)) continue;
    if (!best || rule.path.length > best.path.length ||
        (rule.path.length === best.path.length && rule.allow)) best = rule;
  }
  return best?.allow ?? true;
}

function decodeHtml(value: string): string {
  const named: Record<string, string> = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    copy: "©", reg: "®", ndash: "–", mdash: "—",
  };
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const point = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
    }
    if (entity.startsWith("#")) {
      const point = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
    }
    return named[entity.toLowerCase()] ?? whole;
  });
}

function cleanText(value: string, maximum: number): string | null {
  const clean = decodeHtml(value.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return null;
  return clean.slice(0, maximum);
}

function attribute(tag: string, name: string): string | null {
  const expression = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i");
  const match = tag.match(expression);
  return match ? decodeHtml(match[1] ?? match[2] ?? match[3] ?? "") : null;
}

function metaContent(html: string, names: string[]): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const wanted of names) {
    for (const tag of tags) {
      const key = (attribute(tag, "property") ?? attribute(tag, "name") ?? attribute(tag, "itemprop") ?? "").toLowerCase();
      if (key === wanted.toLowerCase()) return attribute(tag, "content");
    }
  }
  return null;
}

function validDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export type OfficialPageMetadata = {
  title: string | null;
  description: string | null;
  canonicalUrl: string | null;
  publishedAt: string | null;
  modifiedAt: string | null;
  noindex: boolean;
};

export function extractOfficialPageMetadata(html: string, pageUrl: string): OfficialPageMetadata {
  if (typeof html !== "string" || Buffer.byteLength(html, "utf8") > MAX_HTML_BYTES) {
    throw new OfficialSiteError("HTML document is invalid or too large", "response_too_large");
  }
  const titleTag = html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1] ?? null;
  const title = cleanText(
    metaContent(html, ["og:title", "twitter:title"]) ?? titleTag ?? "",
    300,
  );
  const description = cleanText(
    metaContent(html, ["description", "og:description", "twitter:description"]) ?? "",
    1000,
  );
  const canonicalTag = (html.match(/<link\b[^>]*>/gi) ?? []).find((tag) =>
    (attribute(tag, "rel") ?? "").toLowerCase().split(/\s+/).includes("canonical")
  );
  let canonicalUrl: string | null = null;
  const href = canonicalTag ? attribute(canonicalTag, "href") : null;
  if (href) {
    try {
      const candidate = new URL(href, pageUrl);
      if (candidate.protocol === "https:" && candidate.origin === new URL(pageUrl).origin &&
          !candidate.username && !candidate.password && !candidate.search && !candidate.hash) {
        canonicalUrl = candidate.toString();
      }
    } catch { /* Invalid canonical links are ignored. */ }
  }
  const publishedAt = validDate(metaContent(html, [
    "article:published_time", "datepublished", "datepublishedtime", "publishdate",
  ]));
  const modifiedAt = validDate(metaContent(html, [
    "article:modified_time", "datemodified", "last-modified",
  ]));
  const robots = (metaContent(html, ["robots", "googlebot"]) ?? "").toLowerCase();
  return {
    title,
    description,
    canonicalUrl,
    publishedAt,
    modifiedAt,
    noindex: /(?:^|[,\s])noindex(?:$|[,\s])/.test(robots),
  };
}

async function fetchRobotsPolicy(sourceBaseUrl: string): Promise<RobotsPolicy> {
  const robotsUrl = new URL("/robots.txt", sourceBaseUrl).toString();
  const response = await requestText(robotsUrl, MAX_ROBOTS_BYTES);
  if (response.statusCode !== 200 || !["text/plain", "application/octet-stream"].includes(response.contentType)) {
    throw new OfficialSiteError("robots.txt could not be verified; page requests were not attempted", "robots_unavailable");
  }
  return parseRobotsTxt(response.body);
}

async function fetchPageWithPolicy(
  page: string,
  policy: RobotsPolicy,
): Promise<OfficialPageMetadata & { pageUrl: string; contentSha256: string }> {
  const pathname = new URL(page).pathname;
  if (!isRobotsPathAllowed(policy, pathname)) {
    throw new OfficialSiteError("robots.txt does not allow this page", "robots_disallowed");
  }

  await new Promise<void>((resolve) => setTimeout(resolve, policy.crawlDelayMs));
  const response = await requestText(page, MAX_HTML_BYTES);
  if (response.statusCode !== 200) {
    throw new OfficialSiteError("Official website returned a non-success status", "http_status");
  }
  if (!["text/html", "application/xhtml+xml"].includes(response.contentType)) {
    throw new OfficialSiteError("Only HTML pages are supported; binary assets are not fetched", "unsupported_content_type");
  }
  const metadata = extractOfficialPageMetadata(response.body, page);
  if (metadata.noindex) {
    throw new OfficialSiteError("The page declares noindex and was not staged", "page_noindex");
  }
  return {
    pageUrl: page,
    ...metadata,
    contentSha256: createHash("sha256").update(response.body, "utf8").digest("hex"),
  };
}

export async function fetchOfficialPagesMetadata(
  pageUrls: string[],
  sourceBaseUrl: string,
): Promise<Array<OfficialPageMetadata & { pageUrl: string; contentSha256: string }>> {
  if (!Array.isArray(pageUrls) || pageUrls.length < 1 || pageUrls.length > 10) {
    throw new OfficialSiteError("A discovery run must contain between 1 and 10 explicit page URLs", "invalid_request");
  }
  const pages = pageUrls.map((value) => validateOfficialPageUrl(value, sourceBaseUrl));
  if (new Set(pages).size !== pages.length) {
    throw new OfficialSiteError("A discovery run cannot contain duplicate page URLs", "invalid_request");
  }

  // Fetch robots.txt once, then observe each permitted page in sequence. The
  // crawl delay is applied before every page request, not just the first one.
  const policy = await fetchRobotsPolicy(sourceBaseUrl);
  const observations = [];
  for (const page of pages) {
    observations.push(await fetchPageWithPolicy(page, policy));
  }
  return observations;
}

export async function fetchOfficialPageMetadata(
  pageUrl: string,
  sourceBaseUrl: string,
): Promise<OfficialPageMetadata & { pageUrl: string; contentSha256: string }> {
  const results = await fetchOfficialPagesMetadata([pageUrl], sourceBaseUrl);
  return results[0];
}
