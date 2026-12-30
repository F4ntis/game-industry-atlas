import test from "node:test";
import assert from "node:assert/strict";
import {
  extractOfficialPageMetadata,
  isPublicIpAddress,
  isRobotsPathAllowed,
  parseRobotsTxt,
  validateOfficialPageUrl,
} from "../src/connectors/official-sites/client.ts";
import { normalizeOfficialPage } from "../src/connectors/official-sites/normalize.ts";

test("only pages on the registered clean HTTPS origin are accepted", () => {
  const base = "https://studio.example.com";
  assert.equal(
    validateOfficialPageUrl("https://studio.example.com/about", base),
    "https://studio.example.com/about",
  );
  for (const value of [
    "http://studio.example.com/about",
    "https://other.example.com/about",
    "https://studio.example.com:8443/about",
    "https://user:pass@studio.example.com/about",
    "https://studio.example.com/about?token=secret",
    "https://studio.example.com/about#team",
    "https://127.0.0.1/about",
    "https://studio.local/about",
  ]) {
    assert.throws(() => validateOfficialPageUrl(value, base));
  }
});

test("non-public IP addresses are rejected before HTTPS requests", () => {
  for (const address of [
    "0.0.0.1", "10.0.0.1", "100.64.0.1", "127.0.0.1", "169.254.1.1",
    "172.16.0.1", "192.168.1.1", "198.18.0.1", "203.0.113.1", "224.0.0.1",
    "::1", "fc00::1", "fe80::1", "2001:db8::1", "::ffff:192.168.1.1",
  ]) assert.equal(isPublicIpAddress(address), false, address);
  for (const address of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) {
    assert.equal(isPublicIpAddress(address), true, address);
  }
  assert.equal(isPublicIpAddress("not-an-ip"), false);
});

test("robots.txt allows only paths permitted by the longest matching rule", () => {
  const policy = parseRobotsTxt([
    "User-agent: *",
    "Disallow: /private/",
    "Allow: /private/press-kit/",
    "Disallow: /draft",
    "Crawl-delay: 12",
  ].join("\n"));
  assert.equal(isRobotsPathAllowed(policy, "/about"), true);
  assert.equal(isRobotsPathAllowed(policy, "/private/team"), false);
  assert.equal(isRobotsPathAllowed(policy, "/private/press-kit/logo"), true);
  assert.equal(isRobotsPathAllowed(policy, "/draft"), false);
  assert.equal(policy.crawlDelayMs, 12_000);
});

test("specific robots user-agent groups take precedence over wildcard groups", () => {
  const policy = parseRobotsTxt([
    "User-agent: *",
    "Disallow: /",
    "",
    "User-agent: GAME-INDUSTRY-ATLAS",
    "Allow: /public/",
  ].join("\n"));
  assert.equal(isRobotsPathAllowed(policy, "/public/press"), true);
  assert.equal(isRobotsPathAllowed(policy, "/private"), true);
});

test("HTML metadata extraction keeps short source fields and ignores cross-origin canonical URLs", () => {
  const html = `<!doctype html>
    <html><head>
      <title>Studio &amp; Games</title>
      <meta name="description" content="Official studio page &amp; contact">
      <meta property="article:published_time" content="2026-03-02T10:00:00Z">
      <meta property="article:modified_time" content="2026-03-04T11:30:00Z">
      <link rel="canonical" href="https://attacker.example.com/canonical">
    </head><body><main>Full body content must not be returned.</main></body></html>`;
  const metadata = extractOfficialPageMetadata(html, "https://studio.example.com/about");
  assert.equal(metadata.title, "Studio & Games");
  assert.equal(metadata.description, "Official studio page & contact");
  assert.equal(metadata.canonicalUrl, null);
  assert.equal(metadata.publishedAt, "2026-03-02T10:00:00.000Z");
  assert.equal(metadata.modifiedAt, "2026-03-04T11:30:00.000Z");
  assert.equal(metadata.noindex, false);
  assert.equal("body" in metadata, false);
});

test("noindex pages and malformed or oversized documents are detectable", () => {
  const noindex = extractOfficialPageMetadata(
    '<meta name="robots" content="noindex,follow"><title>Private</title>',
    "https://studio.example.com/private",
  );
  assert.equal(noindex.noindex, true);
  assert.throws(
    () => extractOfficialPageMetadata("x".repeat(513 * 1024), "https://studio.example.com/"),
    /size limit/i,
  );
  assert.throws(() => parseRobotsTxt("x".repeat(65 * 1024)), /too large/i);
});

test("normalization limits fields, validates the content hash and removes unsafe canonical URLs", () => {
  const page = normalizeOfficialPage({
    pageUrl: "https://studio.example.com/games/example",
    canonicalUrl: "https://outside.example.com/games/example",
    title: "  Example   Game  ",
    description: "A  game\npage",
    publishedAt: "2026-12-01",
    modifiedAt: null,
    contentSha256: "a".repeat(64),
    noindex: false,
  });
  assert.equal(page.title, "Example Game");
  assert.equal(page.description, "A game page");
  assert.equal(page.canonicalUrl, null);
  assert.equal(page.publishedAt, "2026-12-01T00:00:00.000Z");
  assert.throws(() => normalizeOfficialPage({
    pageUrl: "https://studio.example.com/",
    canonicalUrl: null,
    title: null,
    description: null,
    publishedAt: null,
    modifiedAt: null,
    contentSha256: "bad",
    noindex: false,
  }));
});
