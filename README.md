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
  <a href="https://github.com/F4ntis/game-industry-atlas/releases"><img src="https://img.shields.io/badge/Releases-v0.4.0-20252d?style=for-the-badge&logo=github&logoColor=white" alt="View releases"></a>
</p>

<p align="center">
  <a href="https://github.com/F4ntis/game-industry-atlas/actions/workflows/web-checks.yml"><img src="https://github.com/F4ntis/game-industry-atlas/actions/workflows/web-checks.yml/badge.svg?branch=main" alt="Web checks"></a>
  <a href="https://github.com/F4ntis/game-industry-atlas/actions/workflows/docs-check.yml"><img src="https://github.com/F4ntis/game-industry-atlas/actions/workflows/docs-check.yml/badge.svg?branch=main" alt="Documentation checks"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-AGPL--3.0-blue.svg" alt="AGPL-3.0 license"></a>
  <img src="https://img.shields.io/badge/Platform-Windows%20x64-4776a8" alt="Windows x64">
</p>

---

## Overview

**GAME INDUSTRY ATLAS (GIA)** is an open-source research and discovery workspace for mapping, exploring and understanding the global video game industry.

It brings together game studios, publishers, games, releases, public industry locations and selected market and financial research. The project is designed around traceable records: important claims should link to their sources, carry clear dates and respect source permissions instead of presenting unverified estimates as facts.

GIA is split into distinct products: a fully static GitHub Pages website, a Windows desktop client, a separate native Rust migration prototype and a separately hosted API/database. The website and desktop clients do not share a bundled data store; both desktop clients request current published data through the dedicated backend.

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

GitHub Pages is a fully static public website backed by its own published snapshot. The currently published Windows v0.4.0 application is the dedicated Tauri client. The Tauri source now prepares a 0.4.1 build with the GIA graphic icon and a read-only SEC EDGAR Financial data view, but that installer has not been published yet. A separate eframe/egui native Rust client is being developed as a migration prototype, not as the shipping application. Both desktop clients use the hosted GIA API rather than the Pages snapshot. The server runtime owns authentication, database operations, provider credentials and controlled publication.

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

<blockquote>
  <strong>GAME INDUSTRY ATLAS Desktop v0.4.0</strong><br>
  Windows 10/11 · 64-bit · NSIS installer · Per-user installation
  <br><br>
  <a href="https://github.com/F4ntis/game-industry-atlas/releases/latest/download/GAME-INDUSTRY-ATLAS-Setup.exe"><strong>Download GAME-INDUSTRY-ATLAS-Setup.exe</strong></a>
  · <a href="https://github.com/F4ntis/game-industry-atlas/releases/tag/desktop-v0.4.0">Release notes and assets</a>
</blockquote>

1. Download `GAME-INDUSTRY-ATLAS-Setup.exe` using the link above.
2. Run the installer and follow the setup steps.
3. The application installs for the current Windows user by default; administrator privileges are not normally required.
4. Launch **GAME INDUSTRY ATLAS** from the Windows Start menu.

The installer includes the dedicated Tauri interface and uses the Microsoft Edge WebView2 runtime. On first launch, enter the HTTPS address of the separately hosted GIA backend in Connection settings. Live catalogue and price data require that backend and an internet connection; the desktop app does not bundle the GitHub Pages snapshot or provider credentials. The SEC EDGAR view and GIA desktop icon/shortcut updates are prepared in the 0.4.1 source but are not part of the currently downloadable 0.4.0 release.

**Windows security notice:** this release is not signed with a commercial code-signing certificate. Windows may display a SmartScreen or unknown-publisher warning. Download the installer only from the official repository release linked above.

To update the application, run the installer from a newer release. Version 0.4.0 does not include automatic in-app updates.

### Browser version

The same public workspace is available at [f4ntis.github.io/game-industry-atlas](https://f4ntis.github.io/game-industry-atlas/). It can also be installed as a desktop PWA through Microsoft Edge or Google Chrome.

## Current availability and scope

The GitHub Pages website and Windows desktop application are separate products. Pages remains a static website backed by its own published snapshot. The Tauri client requests live published catalogue, official-retail price and (in the upcoming 0.4.1 build) read-only SEC research through the separately hosted GIA backend. The native Rust client is a separate migration prototype. Neither desktop application bundles the website snapshot, database, backend runtime or provider credentials.

| Component | Current state |
| --- | --- |
| Public web workspace | Published on GitHub Pages. |
| Windows desktop app | The published Tauri client is **v0.4.0** ([GitHub Release](https://github.com/F4ntis/game-industry-atlas/releases/tag/desktop-v0.4.0)). The source prepares v0.4.1 with the GIA graphic icon, first-install shortcut handling and read-only SEC EDGAR research; that newer installer is not published yet. |
| Native Rust desktop prototype | Separate eframe/egui client under `apps/desktop/native-rust/`, with live catalogues, local saved records, official-retail price comparison and read-only SEC research. It remains a migration prototype and is not the shipping Windows release. |
| Public data snapshot | Uses `static-preview` mode. Catalogue arrays remain empty until reviewed records are approved for publication. |
| Next.js API and authentication | Application code is in the repository; the desktop client uses read-only desktop API routes. Production hosting and connection settings still need deployment. |
| PostgreSQL / PostGIS | Database schema, migrations and integration tests are included; production data is not bundled with the desktop app. |
| Discovery worker | Connector and review foundations are included; provider credentials, source approvals and worker hosting must be configured separately. |
| Protected review and publishing tools | Require the separately hosted, authenticated backend. They are not available as offline desktop features. |

**The desktop installer does not contain a private database, production API, provider credentials or the ingestion worker.** It does not simulate server functionality. The current public snapshot is intentionally empty rather than populated with unverified sample companies, games or financial figures.

## Technology

| Layer | Technologies |
| --- | --- |
| Public workspace | HTML, CSS, JavaScript, MapLibre GL JS |
| Desktop distribution | Shipping client: Tauri 2, Rust, Windows WebView2, NSIS; migration prototype: native Rust with eframe/egui |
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

See the [Windows desktop application guide](docs/engineering/WINDOWS_DESKTOP_APP.md) for build details, WebView2 requirements and release procedures.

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
  web/                    Next.js application and server-side API
  worker/                 Discovery and ingestion worker
  desktop/                Tauri Windows client and parallel native Rust migration target
packages/
  database/               PostgreSQL/PostGIS schema, migrations and queries
site/                     Separate static public website and GitHub Pages workspace
docs/
  architecture/           Architecture decisions
  engineering/            Implementation and operational guides
  product/                Product specification, plans and visual assets
scripts/                  Validation scripts
.github/workflows/        CI, Pages deployment and Windows release workflows
```

## Documentation

- [Product specification](docs/product/GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md)
- [Product and GitHub Pages delivery plan](docs/product/GITHUB_PAGES_PRODUCT_PLAN.md)
- [GitHub Pages website specification](docs/product/GITHUB_PAGES_WEBSITE_SPEC.md)
- [Architecture decisions](docs/architecture/README.md)
- [Database foundation](docs/engineering/DATABASE_FOUNDATION.md)
- [Windows desktop application](docs/engineering/WINDOWS_DESKTOP_APP.md)
- [Nadrzędny plan hardeningu i rozwoju (od uruchomienia lokalnego do wydania)](docs/engineering/PLAN_TWARDENIA_I_ROZWOJU.md)
- [GG.deals price integration](docs/engineering/GG_DEALS_PRICING.md)
- [GitHub Pages deployment](docs/engineering/GITHUB_PAGES.md)
- [Public snapshot export and 30-minute refresh plan](docs/engineering/PUBLIC_SNAPSHOT_EXPORT.md)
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
