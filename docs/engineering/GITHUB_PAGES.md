# GitHub Pages workspace

> **Product boundary:** this guide describes only the static website. The Windows desktop application is a separate Tauri product and loads the hosted Next.js runtime described in [DESKTOP_LIVE_RUNTIME.md](./DESKTOP_LIVE_RUNTIME.md). The desktop app does not bundle this directory, read this snapshot or wait for the Pages publishing schedule.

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
- device-local record creation, editing and deletion in the directory modules;
- JSON import and export for moving local records between devices, plus CSV export for the currently filtered table;
- directory filters, sortable columns and global search across published and local records;
- interactive map navigation, zoom and rendering of reviewed public locations included in the snapshot;
- source-status and data-activity views based on the snapshot.

The checked-in `site/data/snapshot.json` is the empty `static-preview` fallback. When `GIA_DATABASE_URL` is configured, the public publisher queries the canonical database and replaces that fallback with a generated `static-published` snapshot. The exporter only calls the public directory and operations services, which apply the project's evidence, publication and redistribution-rights filters. It does not publish discovery candidates or private moderation records.

GitHub Pages cannot run the Next.js Node.js server, dynamic API routes, PostgreSQL/PostGIS queries or background workers. Consequently, the Pages build cannot provide shared database writes, live provider results, authentication, protected moderation, automated ingestion or server-backed publication. Those require separate hosting. Device-local CRUD is deliberately separate from canonical server records.

The full server-backed application still consists of:
- a Node.js host for the Next.js application and API;
- a managed PostgreSQL instance with PostGIS;
- a worker process for scheduled ingestion;
- secure environment variables, backups and operational monitoring.

When that backend is deployed, the static Pages workspace can consume published JSON snapshots or a separately hosted API. The Pages site itself remains static.

## Automatic public snapshot publication

The public client remains a static site: it only downloads `site/data/snapshot.json` and never connects to PostgreSQL. The repository has two publishing paths:

- `.github/workflows/pages.yml` builds a static Pages deployment on website changes. When the `GIA_DATABASE_URL` secret is present it exports a fresh approved snapshot before validation. When the secret is absent, it attempts to retain the last snapshot already published on Pages rather than replacing it with an empty fallback.
- `.github/workflows/publish-public-snapshot.yml` runs on the `*/30 * * * *` schedule and on manual dispatch. It checks the database secret, verifies the migration state, exports the public snapshot, validates it and deploys a new static artifact. Missing configuration or a failed export skips deployment; the last deployed website remains online.

The exporter covers developers, publishers, games, countries, cities, map locations, releases, game-linked updates, award results and programmes, franchises, finance observations, public-company listings, storefronts, published newsroom items, reports, source summaries and public ingestion activity. It records `generatedAt`, `snapshotVersion`, `counts` and `truncated` flags. The default exporter cap is 5,000 rows per paginated collection, with a 500-location map cap; any capped collection is marked in the snapshot metadata. The previous deployed static snapshot is not replaced when a database query, schema check or build fails.

The open web or desktop workspace checks the snapshot on launch, then polls the static JSON every 30 minutes while visible. It also checks after a suspended tab becomes active and provides a **Refresh data** button. If a request fails, the last available snapshot remains in view. Device-local records are kept separately in local storage and are not overwritten by snapshot refreshes.

GitHub Actions cron schedules are not hard real-time timers; GitHub may delay scheduled starts during periods of high load. The configured interval is 30 minutes, but individual deployments may arrive later. See [GitHub's scheduled workflow troubleshooting notes](https://docs.github.com/en/actions/how-tos/troubleshoot-workflows#scheduled-events).

## Desktop installation and offline mode

The static website is an installable Progressive Web App (PWA). The root document links `manifest.webmanifest`; the manifest uses relative `start_url` and `scope` values so it remains inside the project-site path `/game-industry-atlas/`. The service worker is served from the same directory and therefore cannot control unrelated paths on the host.

On desktop, open the deployed Pages URL in Microsoft Edge or Google Chrome and use the browser's **Install this site as an app / Install page as app** command. The installed PWA opens in a standalone browser window.

The service worker caches only same-origin static application files and the public JSON snapshot. User-created records are saved by the browser's local storage API and are not part of the service-worker cache. It bypasses non-GET requests, requests carrying Authorization, credentialed requests and `/api/` paths. It does not cache cross-origin map tiles/styles. Offline mode therefore supports the website shell and last successfully loaded public snapshot; map tiles and any separately hosted services still need a network connection.

The PWA is not the native Windows application. Tauri opens the hosted `apps/web` Next.js runtime, uses its live API and PostgreSQL/PostGIS queries, and has a separate installer/update workflow. The Tauri installer never bundles the Pages site or its snapshot.

## Data snapshot contract

`site/data/snapshot.json` is generated content consumed by `site/assets/app.js`. It must have:
- `schemaVersion: 1`;
- `mode: "static-preview"` for the manually maintained preview file;
- array properties for `organizations`, `games`, `countries`, `cities`, `mapLocations`, `sources` and `activity`.

A future publishing pipeline may replace the static-preview value with a generated snapshot mode only after the records have passed source evidence, review and redistribution-rights checks. The browser only renders points already present in the published snapshot.

## Local preview

From the repository root, copy the existing project logo and serve `site/`:

```bash
mkdir -p site/assets
cp docs/product/assets/game-industry-atlas-logo.webp site/assets/logo.webp
python3 -m http.server 8000 --directory site
```

Open `http://localhost:8000`.

## Deployment workflow

The `.github/workflows/pages.yml` workflow:
1. checks out the repository;
2. copies the existing project logo into the artifact;
3. validates local references, dashboard routes, accessibility basics, CSS, snapshot JSON and sitemap;
4. runs syntax checks on the exporter, workspace, updater and PWA browser scripts;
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
