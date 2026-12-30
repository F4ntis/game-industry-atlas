<p align="center">
  <img src="docs/product/assets/game-industry-atlas-logo.webp" alt="GAME INDUSTRY ATLAS logo" width="112">
</p>

<h1 align="center">GAME INDUSTRY ATLAS</h1>

<p align="center">
  <strong>An open-source intelligence platform for exploring the global video game industry.</strong>
  <br>
  Studios, publishers, games, geography, releases and industry intelligence — connected through source-backed data.
</p>

<p align="center">
  <a href="https://github.com/F4ntis/game-industry-atlas/releases/latest/download/GAME-INDUSTRY-ATLAS-Setup.exe"><img src="https://img.shields.io/badge/Download-Windows%20installer-D92D32?style=for-the-badge&logo=windows&logoColor=white" alt="Download the Windows installer"></a>
  <a href="https://f4ntis.github.io/game-industry-atlas/"><img src="https://img.shields.io/badge/Open-Web%20workspace-20252d?style=for-the-badge&logo=githubpages&logoColor=white" alt="Open the web workspace"></a>
  <a href="https://github.com/F4ntis/game-industry-atlas/releases"><img src="https://img.shields.io/badge/Releases-v0.1.0-20252d?style=for-the-badge&logo=github&logoColor=white" alt="View releases"></a>
</p>

<p align="center">
  <a href="https://github.com/F4ntis/game-industry-atlas/actions/workflows/web-checks.yml"><img src="https://github.com/F4ntis/game-industry-atlas/actions/workflows/web-checks.yml/badge.svg?branch=main" alt="Web checks"></a>
  <a href="https://github.com/F4ntis/game-industry-atlas/actions/workflows/docs-check.yml"><img src="https://github.com/F4ntis/game-industry-atlas/actions/workflows/docs-check.yml/badge.svg?branch=main" alt="Documentation checks"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-AGPL--3.0-blue.svg" alt="AGPL-3.0 license"></a>
  <img src="https://img.shields.io/badge/Platform-Windows%20x64-4776a8" alt="Windows x64">
</p>

---

## Overview

**GAME INDUSTRY ATLAS (GIA)** is an open-source research and discovery platform designed to bring the global games industry into one structured, navigable workspace.

The project connects company and studio directories, game records, release histories, geographic information and industry intelligence. Its goal is not simply to aggregate names and numbers, but to make important information traceable: records are linked to evidence, source permissions and review history.

The platform is being developed as a modular product with a public web workspace, a Windows desktop application and a separately hosted backend for authenticated and data-intensive operations.

## Explore the platform

The product is organised around four connected areas:

| Area | What it covers |
| --- | --- |
| **Industry discovery** | Developers, publishers, countries, cities and a world map of public industry locations. |
| **Games database** | Games, releases, updates, awards, franchises and relationships between titles. |
| **Industry intelligence** | Financial observations, public companies, storefronts, newsroom updates and research reports. |
| **Data operations** | Source registry, discovery connectors, evidence review, publication controls and ingestion activity. |

The public workspace provides the navigation and interactive interface for these modules. The exact records shown depend on the verified data that has been published to the public snapshot.

## How the platform works

GAME INDUSTRY ATLAS ships **two separate products**:

- **Public website:** `site/` is a static HTML/CSS/JavaScript website on GitHub Pages. It reads a public-only JSON snapshot. It has no login, server runtime or direct database access.
- **Windows desktop application:** the Tauri installer opens the separately hosted `apps/web` Next.js application. That server application uses the live API, GitHub OAuth and PostgreSQL/PostGIS. The installer does not contain the GitHub Pages site or its snapshot.

The products share the canonical data model, but have independent interfaces and delivery paths. The Pages snapshot publisher does not refresh, cache or delay desktop data. Desktop pages request current server data when opened; protected changes are validated and audited by the backend.

<p align="center">
  <img src="docs/product/assets/gia-platform-architecture.svg" alt="GAME INDUSTRY ATLAS architecture: static GitHub Pages website and separate live Windows desktop app connect to the governed data platform through different paths" width="100%">
</p>



### Evidence before publication

External discovery does not create public records automatically. Candidate data is staged, linked to evidence and checked by a reviewer. Only approved information with suitable redistribution rights can enter the canonical dataset and public snapshot.

<p align="center">
  <img src="docs/product/assets/gia-evidence-workflow.svg" alt="Five-stage GIA data workflow: discover, document evidence, stage a candidate, review and publish approved data" width="100%">
</p>

## Data quality principles

- **Traceable information.** Important facts should carry provenance, observation or publication dates, verification state and relevant source metadata.
- **Human review.** Automatically discovered entities remain candidates until reviewed; discovery is not treated as approval.
- **No invented values.** Unknown or undisclosed sales, budgets, addresses, awards and financial figures remain unknown.
- **Rights-aware publication.** Data is exposed only when the relevant source policy allows display and redistribution.
- **Auditable changes.** Review and publication actions are designed to retain a history of decisions and field-level evidence.

These rules are part of the product architecture, not just presentation guidelines.

## Download the Windows application

<p><strong>Current published Windows build: v0.1.0.</strong> The live-runtime 1.0.0 candidate is being prepared; do not install it as a production app until the hosted Next.js runtime, OAuth and signed updater are configured and tested.</p>

<a href="https://github.com/F4ntis/game-industry-atlas/releases/latest/download/GAME-INDUSTRY-ATLAS-Setup.exe"><strong>Download the latest GAME-INDUSTRY-ATLAS-Setup.exe</strong></a>

The installer targets Windows 10/11 x64, installs for the current user and uses the Microsoft Edge WebView2 runtime. If WebView2 is missing, its bootstrapper is downloaded during setup. Map styles and tiles require an internet connection.

**Windows security notice:** the published installer is not signed with a commercial code-signing certificate. Windows may display a SmartScreen or unknown-publisher warning. Download it only from the official repository Releases page.

Versions 0.1.x do not contain the updater. The first live-runtime, updater-enabled release is planned as **v1.0.0**. It must open the separately hosted Next.js application rather than the GitHub Pages website. A release must not be published until the production runtime URL and signing keys are configured and tested. See the [one-time updater signing setup](docs/engineering/TAURI_UPDATER_SETUP.md).
### Browser version

The same public workspace is available at [f4ntis.github.io/game-industry-atlas](https://f4ntis.github.io/game-industry-atlas/). It can also be installed as a desktop PWA through Microsoft Edge or Google Chrome.

### Static website data refresh

This section applies **only to the GitHub Pages website**. Its checked-in `site/data/snapshot.json` is a static preview. When `GIA_DATABASE_URL` is configured, GitHub Actions exports a rights-cleared public snapshot on the 30-minute schedule and during normal site deployments. GitHub Pages never connects directly to PostgreSQL. GitHub Actions cron timing is best-effort, not a real-time guarantee.

The Windows application does not read this snapshot. It uses the hosted Next.js API and database through the separately configured `GIA_DESKTOP_APP_URL`. A website snapshot refresh cannot make desktop records stale or delay a desktop query.

### Local workspace features

Device-local create/edit/delete and JSON portability belong to the static website workspace. They do not provide shared persistence. The Windows application uses authenticated server operations and stores canonical changes in PostgreSQL; authorized users see the shared records through the backend.

## Current availability and scope

The products are intentionally separate. GitHub Pages serves static files; the Windows application opens the hosted Next.js runtime and uses its live API.

| Component | Current state |
| --- | --- |
| Public web workspace | Static GitHub Pages site with its own public-only JSON snapshot and device-local editing tools. |
| Windows desktop app | Tauri shell configured to open the separately hosted Next.js application; it does not bundle `site/` or the Pages snapshot. |
| Next.js runtime and API | Server-rendered, authenticated application with dynamic data access. Production hosting must be configured at the HTTPS URL in `GIA_DESKTOP_APP_URL`. |
| PostgreSQL / PostGIS | Schema, migrations and integration tests are included. A production database must be provisioned and populated with approved records. |
| GitHub OAuth and roles | Implemented in the Next.js runtime; production OAuth credentials and callback URL must be configured. |
| Discovery worker | Connector and review foundations exist; provider credentials, source approvals and worker scheduling require separate configuration. |
| Protected review and publishing tools | Available only through the authenticated server application, never through the static Pages website. |

The public website is not a fallback runtime for Windows. The desktop client requires the configured HTTPS server and does not silently switch to a stale snapshot when the backend is offline. The current public Windows release remains `desktop-v0.1.0`; the new live-runtime installer is not ready to publish until its production host, OAuth configuration and updater signing have been verified.

## Technology

| Layer | Technologies |
| --- | --- |
| Public workspace | HTML, CSS, JavaScript, MapLibre GL JS |
| Desktop distribution | Tauri 2, Rust, Windows WebView2, NSIS |
| Server application | Next.js, TypeScript, Auth.js |
| Database | PostgreSQL 18, PostGIS 3.7 |
| Discovery and ingestion | Node.js worker, IGDB and Wikidata connector foundations |
| Automation | GitHub Actions, repository validation and integration tests |

## Run the project locally

### Requirements

- Node.js **22.18 or newer**
- Docker Desktop with Docker Compose
- Git

### Start the web application

```bash
git clone https://github.com/F4ntis/game-industry-atlas.git
cd game-industry-atlas

cp .env.example .env.local
docker compose up -d database

npm ci
npm run db:migrate
npm run db:status
npm run db:test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The database health endpoint is available at [http://localhost:3000/api/health](http://localhost:3000/api/health).

The country reference import is optional and requires a separate source-policy review. Its first invocation registers the dataset in a disabled state; it does not approve or activate its own source. Read [Country reference data](docs/engineering/COUNTRY_REFERENCE_DATA.md) and [Data licensing policy](DATA_LICENSES.md) before enabling it.

### Build the Windows desktop application

The desktop build requires Windows 10/11 x64, Node.js 22.18+, Rust stable 1.92+ and Microsoft C++ Build Tools / Windows SDK.

```powershell
npm ci
npm run desktop:dev
```

Create the installer:

```powershell
npm run desktop:build
```

The NSIS setup executable is generated under:

`apps/desktop/src-tauri/target/release/bundle/nsis/`

See the [Windows desktop application guide](docs/engineering/WINDOWS_DESKTOP_APP.md) for build details, WebView2 requirements and release procedures. For signing keys and the in-app updater, read the [Tauri updater setup](docs/engineering/TAURI_UPDATER_SETUP.md).

### Useful checks

```bash
npm run validate:docs
npm run validate:app
npm run lint
npm run typecheck
npm run db:migrate
npm run db:test
npm run wikidata:test
npm run official-sites:test
npm run build
```

## Repository structure

```text
apps/
  web/                    Next.js application and API
  worker/                 Discovery and ingestion worker
  desktop/                Tauri Windows desktop wrapper
packages/
  database/               PostgreSQL/PostGIS schema, migrations and queries
site/                     Static public website for GitHub Pages only
docs/
  architecture/           Architecture decisions
  engineering/            Implementation and operational guides
  product/                Product specification, plans and visual assets
scripts/                  Validation scripts
.github/workflows/        CI, Pages deployment and Windows release workflows
```

## Documentation

- [Version 1.0 release criteria](docs/product/V1.0_RELEASE_CRITERIA.md)
- [Product specification](docs/product/GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md)
- [Product and GitHub Pages delivery plan](docs/product/GITHUB_PAGES_PRODUCT_PLAN.md)
- [Architecture decisions](docs/architecture/README.md)
- [Database foundation](docs/engineering/DATABASE_FOUNDATION.md)
- [Windows desktop application](docs/engineering/WINDOWS_DESKTOP_APP.md)
- [Live desktop runtime deployment](docs/engineering/DESKTOP_LIVE_RUNTIME.md)
- [GitHub Pages deployment](docs/engineering/GITHUB_PAGES.md)
- [Authentication and application roles](docs/engineering/AUTHENTICATION_AND_ACCESS.md)
- [Source governance](docs/engineering/SOURCE_GOVERNANCE.md)
- [IGDB discovery](docs/engineering/IGDB_DISCOVERY.md)
- [Wikidata discovery](docs/engineering/WIKIDATA_DISCOVERY.md)
- [World map](docs/engineering/WORLD_MAP.md)
- [Data licensing policy](DATA_LICENSES.md)
- [Asset register](ASSET_REGISTER.md)

## Licence and third-party assets

The application code is licensed under [GNU AGPL-3.0-only](LICENSE).

The code licence does not automatically grant rights to third-party datasets, company logos, game artwork, screenshots, news content, market feeds, map tiles or external services. Their licences, attribution and redistribution conditions must be assessed separately. See [DATA_LICENSES.md](DATA_LICENSES.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Contributing

Contributions are welcome. Before opening a pull request, read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md). Changes should be developed on feature branches and submitted through pull requests with the relevant checks passing.
