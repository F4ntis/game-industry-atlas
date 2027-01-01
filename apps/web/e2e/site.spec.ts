import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const moduleRoutes = [
  ["explore", "Explore map"],
  ["developers", "Developers"],
  ["publishers", "Publishers"],
  ["countries", "Countries"],
  ["cities", "Cities"],
  ["games", "Games library"],
  ["releases", "Release calendar"],
  ["updates", "Game updates"],
  ["awards", "Awards"],
  ["franchises", "Franchises"],
  ["financials", "Financial insights"],
  ["markets", "Public companies"],
  ["stores", "Stores & distribution"],
  ["newsroom", "Newsroom"],
  ["reports", "Monthly reports"],
  ["data-sources", "Data sources"],
  ["data-activity", "Data activity"],
  ["recognition", "Recognition"],
] as const;

function previewSnapshot(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    generatedAt: null,
    mode: "static-preview",
    organizations: [],
    games: [],
    countries: [],
    cities: [],
    mapLocations: [],
    sources: [],
    activity: [],
    ...overrides,
  };
}

test.beforeEach(async ({ page }) => {
  // The static site must remain usable when the optional MapLibre CDN is unavailable.
  await page.route("https://cdn.jsdelivr.net/**", (route) => route.abort());
});

test("loads the overview, identifies preview data and degrades cleanly without MapLibre", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Industry overview" })).toBeVisible();
  const projectLogo = page.locator("#sidebar .brand img");
  await expect(projectLogo).toBeVisible();
  await expect(projectLogo).toHaveJSProperty("naturalWidth", 128);
  await expect(page.getByText("Static preview · no published timestamp")).toBeVisible();
  await expect(page.getByText("No live API")).toBeVisible();
  await expect(page.locator("#overview-map-error"))
    .toContainText("MapLibre could not be loaded from the CDN");
  await expect(page.getByText("No ingestion runs recorded")).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test("keyboard users can skip directly to the main content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");

  const skipLink = page.getByRole("link", { name: "Skip to content" });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeInViewport();

  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
  await expect(page).not.toHaveURL(/#main$/);
  await expect(page.locator(".page-title")).toHaveText("Industry overview");
});

test("reduced-motion preference disables non-essential interface animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const transitionDuration = await page.locator(".module-card").first()
    .evaluate((element) => getComputedStyle(element).transitionDuration);
  const animationDuration = await page.locator(".module-card").first()
    .evaluate((element) => getComputedStyle(element).animationDuration);

  expect(transitionDuration.split(",").every((value) => Number.parseFloat(value) <= 0.01)).toBe(true);
  expect(animationDuration.split(",").every((value) => Number.parseFloat(value) <= 0.01)).toBe(true);
});

test("all 18 public modules and the about page render without uncaught browser errors", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Industry overview" })).toBeVisible();

  for (const [slug, title] of moduleRoutes) {
    await page.evaluate((route) => {
      window.location.hash = `#/${route}`;
    }, slug);
    await expect(page.locator(".page-title"), `route ${slug}`).toHaveText(title);
    await expect(page.locator("#sidebar .nav-link[aria-current='page']")).toBeVisible();
  }

  await page.evaluate(() => {
    window.location.hash = "#/about";
  });
  await expect(page.locator(".page-title")).toHaveText("The industry. Mapped.");
  expect(pageErrors).toEqual([]);
});

test("module search supports keyboard navigation and Escape dismissal", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search atlas modules" });

  await search.fill("release calendar");
  await expect(page.getByRole("option")).toHaveCount(1);
  await search.press("Enter");
  await expect(page).toHaveURL(/#\/releases$/);
  await expect(page.locator(".page-title")).toHaveText("Release calendar");

  await search.fill("developer");
  await expect(page.locator("#search-results")).toHaveClass(/is-open/);
  await search.press("Escape");
  await expect(page.locator("#search-results")).not.toHaveClass(/is-open/);
});

test("global search finds published records and opens the filtered directory", async ({ page }) => {
  await page.route("**/data/snapshot.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(previewSnapshot({
        organizations: [{
          id: "org-alpha",
          displayName: "Alpha Studio",
          roles: ["developer"],
          countryName: "Poland",
          cityName: "Krakow",
          operatingStatus: "active",
          lastVerifiedAt: "2026-12-31",
        }],
      })),
    }),
  );

  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search atlas modules" });
  await search.fill("Alpha Studio");

  const result = page.getByRole("option").filter({ hasText: "Alpha Studio" });
  await expect(result).toHaveCount(1);
  await expect(result).toContainText("STU");
  await expect(result).toContainText("Studio");
  await result.click();

  await expect(page).toHaveURL(/#\/developers\?q=Alpha\+Studio$/);
  await expect(page.locator(".page-title")).toHaveText("Developers");
  await expect(page.locator(".data-table tbody tr")).toHaveCount(1);
  await expect(page.locator(".data-table tbody td").first()).toHaveText("Alpha Studio");
});

test("mobile navigation opens, closes after route selection and has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const toggle = page.getByRole("button", { name: "Open navigation" });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#sidebar")).toHaveClass(/is-open/);

  await page.locator("#sidebar").getByRole("link", { name: "Developers" }).click();
  await expect(page.locator(".page-title")).toHaveText("Developers");
  await expect(page.getByRole("button", { name: "Open navigation" }))
    .toHaveAttribute("aria-expanded", "false");

  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(
    dimensions.scrollWidth,
    `mobile page overflowed by ${dimensions.scrollWidth - dimensions.clientWidth}px`,
  ).toBeLessThanOrEqual(dimensions.clientWidth + 1);
});

test("directory filters persist in the URL and clear deterministically", async ({ page }) => {
  await page.goto("/#/developers");

  await page.getByRole("searchbox", { name: "Search records" }).fill("Studio");
  await page.getByRole("textbox", { name: "ISO country code" }).fill("pl");
  await page.getByRole("button", { name: "Apply filters" }).click();

  await expect(page).toHaveURL(/#\/developers\?q=Studio&country=PL$/);
  await expect(page.getByRole("searchbox", { name: "Search records" })).toHaveValue("Studio");
  await expect(page.getByRole("textbox", { name: "ISO country code" })).toHaveValue("PL");

  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page).toHaveURL(/#\/developers$/);
  await expect(page.getByRole("searchbox", { name: "Search records" })).toHaveValue("");
});

test("invalid snapshot schema fails closed and is labelled unavailable", async ({ page }) => {
  await page.route("**/data/snapshot.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(previewSnapshot({ schemaVersion: 99 })),
    }),
  );

  await page.goto("/");
  await expect(page.getByText("Snapshot unavailable")).toBeVisible();
  await expect(page.getByText("Static preview · no published timestamp")).toHaveCount(0);
});

test("directory snapshot values are rendered as text and cannot inject HTML", async ({ page }) => {
  const maliciousName = '<img src=x onerror="window.__giaXss=true">';
  await page.addInitScript(() => {
    (window as Window & { __giaXss?: boolean }).__giaXss = false;
  });
  await page.route("**/data/snapshot.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(previewSnapshot({
        organizations: [{
          id: "org-test-1",
          displayName: maliciousName,
          roles: ["developer"],
          countryName: "Poland",
          cityName: "Warsaw",
          operatingStatus: "active",
          lastVerifiedAt: "2026-12-31",
        }],
      })),
    }),
  );

  await page.goto("/#/developers");
  const table = page.locator(".data-table");
  await expect(table).toBeVisible();
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await expect(table.locator("tbody td").first()).toHaveText(maliciousName);
  await expect(table.locator("img, svg, script")).toHaveCount(0);
  expect(await page.evaluate(() =>
    (window as Window & { __giaXss?: boolean }).__giaXss,
  )).toBe(false);
});

test("directory sorting and CSV export work with formula-safe cell values", async ({ page }) => {
  const formulaCell = '=HYPERLINK("https://example.test","open")';
  await page.route("**/data/snapshot.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(previewSnapshot({
        organizations: [
          {
            id: "org-zeta",
            displayName: formulaCell,
            roles: ["developer"],
            countryName: "Poland",
            cityName: "Warsaw",
            operatingStatus: "active",
            lastVerifiedAt: "2026-12-31",
          },
          {
            id: "org-alpha",
            displayName: "Alpha Studio",
            roles: ["developer"],
            countryName: "Poland",
            cityName: "Krakow",
            operatingStatus: "active",
            lastVerifiedAt: "2026-12-30",
          },
        ],
      })),
    }),
  );

  await page.goto("/#/developers");
  const table = page.locator(".data-table");
  await expect(table.locator("tbody tr")).toHaveCount(2);

  const sortByName = page.getByRole("button", { name: "Sort by Studio / organization" });
  await sortByName.click();
  await expect(table.locator("thead th").first()).toHaveAttribute("aria-sort", "ascending");
  await expect(table.locator("tbody tr").first().locator("td").first()).toHaveText(formulaCell);

  await sortByName.click();
  await expect(table.locator("thead th").first()).toHaveAttribute("aria-sort", "descending");
  await expect(table.locator("tbody tr").first().locator("td").first()).toHaveText("Alpha Studio");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export CSV" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("game-industry-atlas-developers.csv");

  const stream = await download.createReadStream();
  if (!stream) throw new Error("The browser did not provide the CSV download stream.");
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const csv = Buffer.concat(chunks).toString("utf8");

  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain("'=HYPERLINK(");
  expect(csv).toContain('""https://example.test""');
  expect(csv).toContain('"Alpha Studio"');
});

test("published snapshots older than 90 minutes are visibly marked stale", async ({ page }) => {
  const staleTimestamp = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  await page.route("**/data/snapshot.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(previewSnapshot({
        mode: "published",
        generatedAt: staleTimestamp,
      })),
    }),
  );

  await page.goto("/");
  await expect(page.locator(".page-actions")).toContainText("Stale · last update");
  await expect(page.locator(".page-actions time")).toHaveAttribute("datetime", staleTimestamp);
});

test("overview and representative directories meet WCAG 2.2 AA automated checks", async ({ page }) => {
  const routes = [
    { path: "/", heading: "Industry overview" },
    { path: "/#/developers", heading: "Developers" },
    { path: "/#/data-sources", heading: "Data sources" },
  ];

  for (const route of routes) {
    await page.goto(route.path);
    await expect(page.locator(".page-title")).toHaveText(route.heading);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    const violations = results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      description: violation.description,
      nodes: violation.nodes.map((node) => ({
        target: node.target,
        failureSummary: node.failureSummary,
      })),
    }));

    expect(violations, `Accessibility violations on ${route.path}`).toEqual([]);
  }
});

test("unknown routes show a recoverable not-found page", async ({ page }) => {
  await page.goto("/#/not-a-real-module");
  await expect(page.getByRole("heading", { name: "Module not found" })).toBeVisible();
  await page.getByRole("link", { name: "Return to overview" }).click();
  await expect(page.locator(".page-title")).toHaveText("Industry overview");
});

test("the app shell and last known-good snapshot remain usable after the browser goes offline", async ({ page, context }) => {
  await page.goto("/");
  expect(await page.evaluate(() => window.isSecureContext)).toBe(true);
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return Boolean(registration?.active);
  });

  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  const precache = await page.evaluate(async () => {
    const cacheName = (await caches.keys()).find((name) => name.startsWith("gia-pages-"));
    if (!cacheName) return { found: false };
    const cache = await caches.open(cacheName);
    const paths = (await cache.keys()).map((request) => new URL(request.url).pathname);
    return {
      found: true,
      complete: paths.some((path) => path.endsWith("/__gia_precache_complete__")),
      logo: paths.some((path) => path.endsWith("/assets/logo.webp")),
      snapshot: paths.some((path) => path.endsWith("/data/snapshot.json")),
      index: paths.some((path) => path.endsWith("/index.html")),
    };
  });
  expect(precache).toEqual({
    found: true,
    complete: true,
    logo: true,
    snapshot: true,
    index: true,
  });

  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: "Industry overview" })).toBeVisible();
  await expect(page.getByText("Static preview · no published timestamp")).toBeVisible();
  expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
});
