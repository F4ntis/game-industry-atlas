# GitHub Pages workspace

## What is published

The `site/` directory publishes the complete static workspace UI for GAME INDUSTRY ATLAS at:

`https://f4ntis.github.io/game-industry-atlas/`

The root page is the dashboard-style workspace, not a marketing-only landing page. It includes the same product areas as the main application:
- overview dashboard and module navigation;
- interactive MapLibre global basemap and a place for reviewed public location markers;
- developer, publisher, country, city and game directories;
- release calendar, updates, awards and franchises;
- financial insights, public markets, storefronts, newsroom and monthly reports;
- data-source registry and ingestion activity pages;
- global search across module names and published records;
- directory filters, sortable result tables and CSV export for the currently filtered snapshot;
- responsive mobile navigation and keyboard-accessible search controls.

The original product introduction remains available at `/about.html`.

## Static preview and server-backed services

GitHub Pages is a static host. It serves the dashboard interface, CSS, browser-side JavaScript and a versioned JSON snapshot at `site/data/snapshot.json`.

The following features work in the Pages build:
- navigation across all product modules;
- browser-side search of module names and any published studio, publisher, game, country or city records;
- directory filter controls, sortable table columns and CSV export for records included in the static snapshot; CSV values beginning with spreadsheet formula prefixes are neutralized before export;
- interactive map navigation, zoom and rendering of reviewed public locations included in the snapshot; missing, blank, non-finite or out-of-range coordinates are omitted rather than coerced to (0, 0), required source-attribution text must be present, and popup names/locations/source attribution are rendered as text rather than HTML;
- source-status and data-activity views based on the snapshot.

The current snapshot intentionally contains empty organization, game, country, city and map-location arrays. The PostgreSQL database has not yet been populated with reviewed catalogue records. The website displays explicit empty states rather than fabricated records. Search can still find the available modules; record search and CSV export become useful when reviewed records are published into the snapshot.

The planned backend export, module mapping, rights/attribution requirements, versioned schema, last-known-good retention and 30-minute workflow are specified in [Public snapshot export](PUBLIC_SNAPSHOT_EXPORT.md). These are implementation requirements, not a claim that the scheduled exporter is already deployed.

GitHub Pages cannot run the Next.js Node.js server, dynamic API routes, PostgreSQL/PostGIS queries or background workers. Consequently, the Pages build cannot provide live database writes, real-time API results, automated ingestion or the server-backed directory APIs. Those remain in the canonical application and require separate hosting.

The full server-backed application still consists of:
- a Node.js host for the Next.js application and API;
- a managed PostgreSQL instance with PostGIS;
- a worker process for scheduled ingestion;
- secure environment variables, backups and operational monitoring.

When that backend is deployed, the static Pages workspace can consume published JSON snapshots or a separately hosted API. The Pages site itself remains static.

## Desktop installation and offline mode

The static workspace is also an installable Progressive Web App (PWA). The root document links `manifest.webmanifest`; the manifest uses relative `start_url` and `scope` values so it remains inside the project-site path `/game-industry-atlas/`. The service worker is served from the same directory and therefore cannot control unrelated paths on the host.

On desktop, open the deployed Pages URL in Microsoft Edge or Google Chrome and use the browser's **Install this site as an app / Install page as app** command. The installed app opens in a standalone window. The README contains browser-specific menu instructions.

The Pages build stamps the service-worker cache namespace with the deployed commit SHA. A worker installation/update succeeds only after every allowlisted shell resource has been fetched, validated (including the public snapshot) and stored successfully, followed by a completion marker. If Cache Storage is unavailable, an asset fetch fails, the snapshot is invalid/oversized, or a cache write fails, the incomplete cache belonging to the attempted build is deleted and the new worker installation is rejected before `skipWaiting()`; on an update, the previous active worker and its cache remain in control. On first install, the website remains usable online without offline support until a later registration/update succeeds. Activation removes older GIA caches only when the completion marker exists. Navigation, scripts, styles and the JSON snapshot use network-first with the last known-good cached response as an offline fallback; other same-origin public assets use cache-first. Cache quota/write errors must not turn a successful online network response into an application failure. The worker bypasses non-GET requests, Authorization, credentialed requests, `/api/` paths and all cross-origin resources. It never caches third-party map tiles/styles. Offline mode supports the shell and cached public snapshot; sign-in, live backend operations and map tiles still need a network connection.

The PWA is not a native Windows `.exe` installer. A signed native package would be a separate Tauri-based distribution project. Before Pages is enabled and deployed, the install link in the README is a target URL rather than a working download.

## Data snapshot contract

The static file is site/data/snapshot.json and is consumed by the browser and the Service Worker.

The contract requires:
- schemaVersion: 1;
- mode: static-preview for the manually maintained preview or mode: published for a backend export;
- arrays for organizations, games, countries, cities, mapLocations, sources and activity;
- generatedAt: null or a valid timestamp for static-preview; a UTC ISO-8601 timestamp is mandatory for published;
- an uncompressed size no larger than 10 MiB.

The overview displays the validated `generatedAt` timestamp in the visitor's local time only for a published snapshot; the original UTC timestamp remains available in the time element's title. A published snapshot is labelled stale after 90 minutes without a new export. A timestamp more than five minutes in the future is flagged as a clock mismatch, not reported as fresh. The page schedules a single rerender at the next freshness transition while it remains open. A static preview is labelled as unpublished, and a failed snapshot load is labelled unavailable. No static snapshot is described as live.

The browser loader and Service Worker validate the mode, schema and required arrays. The Service Worker streams and validates the snapshot before placing it in Cache Storage; an invalid HTTP 200, unsupported schema, malformed JSON or oversized payload does not replace the last known-good cached copy. The static-site validator enforces the same mode and size contract. The browser also validates coordinates and required source attribution before map rendering and uses text-only DOM popups for source names and attribution. Directory CSV export neutralizes formula-leading cells after optional whitespace/BOM and escapes CSV quotes.

A future exporter may create mode: published only after records pass field-level evidence, source policy, rights-to-redistribution and attribution checks. The browser renders only public fields included in the published snapshot.

## Automatic snapshot refresh — not configured

The current Pages workflow has no schedule/cron trigger and no backend snapshot-export endpoint. The repository therefore does not refresh all static data every 30 minutes yet. It builds and deploys the checked-in static snapshot; the current file is intentionally an empty static-preview.

The target refresh interval is 30 minutes after a backend exporter is available. The exporter must return only allowlisted public fields from approved, rights-cleared records. The GitHub Actions workflow must fetch to a temporary file, validate schema and size, check publication timestamp and attribution, then atomically use the new file in the Pages artifact. If the API is unavailable, the response is malformed, the snapshot is oversized or the rights check fails, the workflow must fail before deployment and retain the last successful Pages release.

Before adding a schedule, configure a dedicated snapshot-export credential in GitHub Actions and a matching read-only backend endpoint. Do not reuse the administrator OAuth token, provider keys or a moderation secret. Add tests for invalid token, revoked rights, missing attribution, timeout, empty result, 5xx, wrong schema, stale timestamp and size overflow. schedule: cron: */30 * * * * is a possible trigger once those prerequisites are implemented; GitHub Actions cron timing is best-effort, not a real-time SLA.

The 30-minute schedule describes how often GIA attempts to rebuild the snapshot, not how often upstream sources publish new facts. The UI displays validated generatedAt and data freshness and must never label a static snapshot as live. The exporter, dedicated read-only credential, scheduled workflow, publication tests and operational monitoring remain unimplemented until their deployment prerequisites exist.

## Local preview

From the repository root, copy the existing project logo and serve `site/`:

```bash
mkdir -p site/assets
cp docs/product/assets/game-industry-atlas-logo.webp site/assets/logo.webp
python3 -m http.server 8000 --directory site
```

Open `http://localhost:8000`.

## Browser regression tests

The static workspace has two complementary test layers:

- `scripts/test_site_runtime.test.mjs` tests the snapshot loader and Service Worker failure paths with deterministic browser API mocks. It covers bounded JSON/UTF-8 reading, cache quota errors, incomplete precache, offline fallback, coordinate/attribution validation, stale timestamps and CSV formula handling.
- `apps/web/e2e/site.spec.ts` runs in real Chromium through Playwright. It checks all 18 module routes, overview and empty states, the generated project logo, missing MapLibre CDN fallback, keyboard search and Escape, skip-to-content focus transfer without triggering the hash router, reduced-motion preferences, mobile navigation and horizontal overflow, directory filter URLs, live table sorting and a downloaded formula-safe CSV, invalid snapshot handling, XSS-safe table rendering, stale status, WCAG 2.2 AA automated checks on overview/developer/source-registry pages, and offline shell recovery through a real Service Worker.

Run locally from the repository root:

```bash
npm ci
npx playwright install chromium
npm run test:e2e --workspace @gia/web
```

The E2E runner starts a small local static-file server rooted at `site/`; it does not start Next.js or require a database. Because the Pages workflow generates `site/assets/logo.webp` just before packaging, the local server maps that one exact public path to the original source logo in `docs/product/assets/`, while keeping all other file reads inside the static-site root and checking symlink resolution. MapLibre CDN requests are blocked in the deterministic UI tests to verify that the rest of the website remains usable when the optional map library cannot load. The browser test server binds only to `127.0.0.1`, which Chromium treats as a secure context. The production PWA loader gates registration on `window.isSecureContext`: secure HTTPS deployments and trusted localhost test/development contexts are allowed, while remote insecure HTTP origins are not. Browser document navigations and some same-origin app-shell subresources use `credentials="include"` by default. The worker allows that browser default only for same-origin document navigations and paths explicitly listed in `APP_SHELL` (including CSS, JavaScript, logo, manifest and the validated snapshot). Other credentialed resources, API routes, authorization-bearing requests and cross-origin requests remain outside the cache. The offline test uses a real Chromium Service Worker and Cache Storage.

The `.github/workflows/web-checks.yml` workflow installs Chromium and runs these browser tests with the existing web/database test suite. A failing run uploads the Playwright HTML report, traces and screenshots as an Actions artifact. The Pages packaging workflow remains separate and continues to validate the static artifact before deployment.

## Deployment workflow

The `.github/workflows/pages.yml` workflow:
1. checks out the repository;
2. copies the existing project logo into the artifact;
3. validates local references, dashboard routes, accessibility basics, CSS, snapshot JSON and sitemap;
4. runs `node --check` on the browser application and the client-side search/sort/export layer;
5. uploads `site/` as a Pages artifact;
6. checks whether a Pages site is configured, warning and skipping deployment when it is not;
7. deploys on pushes or manual workflow runs from `main` when Pages is enabled, never on pull requests.

The workflow uses pinned official GitHub Pages Actions and least-privilege job permissions. Before deployment it checks the repository's Pages REST endpoint: an enabled site proceeds to configuration and deployment, a missing site (HTTP 404) produces a clear Actions warning and skips only the deploy steps, and other API failures still fail the job. The static-site build and artifact validation remain independent of whether Pages has been enabled.

## First-time repository setting

GitHub Pages must be enabled once by a repository administrator. Open **Settings → Pages → Build and deployment** and select **GitHub Actions** as the publishing source. Until this setting exists, the workflow still validates and uploads the static-site artifact, emits a warning, and skips the deployment steps instead of reporting a failed release.

The workflow does not set `enablement: true` on `actions/configure-pages`: the official action requires a token other than the default `GITHUB_TOKEN` to create the Pages site. The connected GitHub integration used for repository changes does not expose the repository-administration permission or a suitable deployment secret, so the one-time setting must be made by a repository administrator.

After the setting is saved, run **Actions → Publish project website → Run workflow** on `main`, or push a later change to one of the watched paths. The preflight will detect the existing Pages site and continue through configuration and deployment. The deployment URL is shown in the Actions run and the `github-pages` environment.

## Ownership and limitations

The site is static and contains no credentials, secrets or private source data. The logo is copied from the repository's existing asset. The project code remains AGPL-3.0-only; third-party map/data licences remain separate.
