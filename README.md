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

GIA separates public browsing from protected data operations. The web and Windows clients use a public-only snapshot; the server runtime handles authentication, database operations and controlled publication.

<p align="center">
  <img src="docs/product/assets/gia-platform-architecture.svg" alt="GAME INDUSTRY ATLAS platform architecture: public web and Windows clients, server runtime, source connectors and the public snapshot boundary" width="100%">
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

<p><strong>Current published Windows build: v0.1.0.</strong> The updater-enabled 1.0.0 bootstrap build is prepared in this branch; it is prepared in the repository but cannot be released until the updater signing variable and secret are configured.</p>

<a href="https://github.com/F4ntis/game-industry-atlas/releases/latest/download/GAME-INDUSTRY-ATLAS-Setup.exe"><strong>Download the latest GAME-INDUSTRY-ATLAS-Setup.exe</strong></a>

The installer targets Windows 10/11 x64, installs for the current user and uses the Microsoft Edge WebView2 runtime. If WebView2 is missing, its bootstrapper is downloaded during setup. Map styles and tiles require an internet connection.

**Windows security notice:** the published installer is not signed with a commercial code-signing certificate. Windows may display a SmartScreen or unknown-publisher warning. Download it only from the official repository Releases page.

Versions 0.1.x do not contain the updater. The first updater-enabled release will be **v1.0.0**. Install that bootstrap version once using its setup executable; later signed versions can be checked, downloaded, signature-verified and installed from inside the application without manually downloading each installer. See the [one-time updater signing setup](docs/engineering/TAURI_UPDATER_SETUP.md).
### Browser version

The same public workspace is available at [f4ntis.github.io/game-industry-atlas](https://f4ntis.github.io/game-industry-atlas/). It can also be installed as a desktop PWA through Microsoft Edge or Google Chrome.

### Static data refresh

The web and desktop clients read a versioned JSON snapshot; they do not query PostgreSQL directly. GitHub Actions runs the public snapshot publisher on a 30-minute cron schedule and also refreshes the snapshot during a normal site deployment when the database connection is configured. The exporter uses the canonical database query services, includes only published or rights-cleared fields, records a generation timestamp and truncation metadata, and replaces the file atomically. The open page checks for a newer snapshot every 30 minutes and also provides a manual **Refresh data** control.

Set the repository Actions secret `GIA_DATABASE_URL` to enable data publication. If the secret is missing, the database is unavailable, or validation fails, the workflow skips deployment and preserves the last published Pages version. GitHub Actions cron scheduling can be delayed during platform load, so the 30-minute value is the configured interval rather than a hard real-time guarantee.

### Local workspace features

The public browser and Windows clients support a device-local workspace: add, edit and delete records in the catalogue modules, search and filter local entries, sort directory columns, and export CSV or a complete JSON backup. JSON files can be imported on another installation to move data between devices. Studio and city coordinates can be shown on the map when provided.

Local records are stored in the browser or desktop WebView storage. They are **not synchronized between devices, sent to a server, or automatically published as verified public facts**. Clearing browser/app data without first exporting a backup can remove those local records.

## Current availability and scope

The repository is versioned **1.0.0**. Production and release activation gates are listed in the [1.0.0 release checklist](docs/engineering/RELEASE_1_0_CHECKLIST.md); the published Windows binary and public data publisher do not become 1.0.0 automatically when the source manifests are bumped.


The following distinction is important: the repository contains server-side application and data-management foundations, but the public GitHub Pages and Windows builds are static clients.

| Component | Current state |
| --- | --- |
| Public web workspace | Published on GitHub Pages; 1.0.0 code changes are awaiting merge and deployment. |
| Windows desktop app | Code/package version 1.0.0 is prepared; the published installer remains v0.1.0 until the updater signing variable and secret are configured. |
| Public data snapshot | GitHub Pages serves a static JSON snapshot. A scheduled workflow exports a rights-cleared snapshot every 30 minutes when `GIA_DATABASE_URL` is configured; the checked-in fallback remains `static-preview`. |
| Device-local workspace | Add, edit and delete records, filter and sort directories, and import/export JSON backups. Local data stays on this device and is not published or synchronized. |
| Next.js API and authentication | Application code is in the repository; production hosting and connection to the public clients are separate deployment work. |
| PostgreSQL / PostGIS | Database schema, migrations and integration tests are included; production data is not bundled with the desktop app. |
| Discovery worker | Connector and review foundations are included; provider credentials, source approvals and worker hosting must be configured separately. |
| Protected review and publishing tools | Require the separately hosted, authenticated backend. They are not available as offline desktop features. |

**The desktop installer does not contain a private database, production API, provider credentials or the ingestion worker.** It does not simulate server functionality. The checked-in fallback snapshot is intentionally empty rather than populated with unverified sample companies, games or financial figures. Automated discovery still stages candidates for review; it does not bypass evidence, editorial or redistribution-rights approval.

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
site/                     Public static workspace for GitHub Pages and desktop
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
