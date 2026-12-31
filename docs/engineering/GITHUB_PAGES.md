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
- directory filter controls, sortable table columns and CSV export for records included in the static snapshot;
- interactive map navigation, zoom and rendering of reviewed public locations included in the snapshot;
- source-status and data-activity views based on the snapshot.

The current snapshot intentionally contains empty organization, game, country, city and map-location arrays. The PostgreSQL database has not yet been populated with reviewed catalogue records. The website displays explicit empty states rather than fabricated records. Search can still find the available modules; record search and CSV export become useful when reviewed records are published into the snapshot.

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

The Pages build stamps the service-worker cache namespace with the deployed commit SHA. On install, the worker pre-caches the public shell on a best-effort basis; a failed individual download or unavailable Cache Storage does not prevent installation. Navigation, scripts, styles and the JSON snapshot use network-first with the last known-good cached response as an offline fallback; other same-origin public assets use cache-first. Cache quota/write errors must not turn a successful network response into an application failure. The worker bypasses non-GET requests, Authorization, credentialed requests, `/api/` paths and all cross-origin resources. It never caches third-party map tiles/styles. Offline mode supports the shell and cached public snapshot; sign-in, live backend operations and map tiles still need a network connection.

The PWA is not a native Windows `.exe` installer. A signed native package would be a separate Tauri-based distribution project. Before Pages is enabled and deployed, the install link in the README is a target URL rather than a working download.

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
