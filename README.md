# GAME INDUSTRY ATLAS

> The open global gaming industry intelligence platform.

![GAME INDUSTRY ATLAS logo](docs/product/assets/game-industry-atlas-logo.webp)

**An open-source global gaming industry intelligence platform for exploring studios, publishers, games, storefronts, awards, financial disclosures and industry history.**

**Current milestone: source-backed discovery, GitHub sign-in, role-based access and conflict-safe first-party field review.** The worker now includes an IGDB v4 game/company discovery connector and a protected review inbox for its evidence-linked research candidates; candidate decisions are audited and never auto-publish canonical entities. The dashboard includes PostgreSQL-backed directories, a rights-gated MapLibre world map, an organization candidate inbox, game-lineage curation and a manual newsroom editorial workflow. Wikidata discoveries remain staged for human review; no worker auto-publishes organizations, offices, map points or news.

**GitHub Pages deployment target:** [f4ntis.github.io/game-industry-atlas](https://f4ntis.github.io/game-industry-atlas/) — the complete static dashboard workspace with module navigation, client-side search, directory filters and an interactive map. The build and artifact validation pass in Actions; the first deployment still requires the one-time repository setting described in [GitHub Pages deployment](docs/engineering/GITHUB_PAGES.md). The original presentation page is available at [about.html](https://f4ntis.github.io/game-industry-atlas/about.html). The live Next.js API, PostgreSQL/PostGIS and background worker require separate server hosting.

## Download and install on Windows

**[Download GAME INDUSTRY ATLAS for Windows (.exe)](https://github.com/F4ntis/game-industry-atlas/releases/latest/download/GAME-INDUSTRY-ATLAS-Setup.exe)**

1. Download the installer from the official GitHub Releases page.
2. Run `GAME-INDUSTRY-ATLAS-Setup.exe`.
3. Follow the installer. By default, it installs for the current Windows user and does not require administrator privileges.
4. Open **GAME INDUSTRY ATLAS** from the Windows Start menu.

To update the app, download and run the installer from the latest release again. The initial version does not yet include automatic in-app updates.

The installer targets 64-bit Windows and handles the Microsoft Edge WebView2 runtime if it is missing. Its first installation may need an internet connection to download that runtime. Map styles and tiles also require internet access.

**Note:** the desktop app bundles the public workspace. Live database queries, GitHub sign-in and protected moderation workflows require the separately hosted backend. The current public data snapshot is intentionally empty until verified records are published. Windows may show an unknown-publisher warning because the release is not yet signed with a commercial code-signing certificate. Use only the installer linked from the official repository.

The browser-based [PWA version](https://f4ntis.github.io/game-industry-atlas/) is also available for Edge and Chrome. See the [Windows desktop app guide](docs/engineering/WINDOWS_DESKTOP_APP.md) for technical details and developer commands.

## Project principles

- **Source-backed information:** important facts require provenance, observation time, verification state and applicable rights metadata.
- **No fabricated values:** unavailable sales, budgets, addresses, awards or fees remain unknown / not disclosed.
- **Modular monolith first:** a Next.js web application plus a separately running worker; no premature microservices.
- **Incremental ingestion:** rate limits, checkpoints, retries, deduplication and review queues.
- **Open development:** public issues, pull requests, documentation and reproducible local setup.
- **Separate rights:** application code, datasets, logos, game artwork, map tiles and third-party libraries have separate licence obligations.

## Current application status

Implemented:
- responsive dark dashboard, sidebar, mobile navigation and global section search (`Ctrl/Cmd + K`);
- overview dashboard and module routes with honest empty states;
- Next.js App Router, TypeScript, Tailwind CSS 4 and Lucide icons;
- PostgreSQL 18 / PostGIS 3.7 migration foundation and checksum-based migration runner;
- source registry, evidence model, companies/studios, locations, games and releases schema;
- schema foundations for awards, storefronts, commercial terms, offers, listed securities, market observations, financial observations, newsroom and monthly reports;
- read-only organization, game, country and city directories with search, ISO filtering and server-side pagination;
- source-gated franchise graph, release calendar, awards archive, storefront terms, financial observations, listed securities, published newsroom, game updates and monthly report archive;
- organization and game detail profiles linked from directory rows, with source evidence, credits, releases, franchises, approved sequel/prequel/remake/remaster lineage and city-level public locations;
- protected game-lineage review page with game/evidence search, pending moderation and source-rights approval checks;
- protected external entity review page for IGDB game/company candidates with search, rights/evidence metadata, duplicate detection decisions and reviewer audit history;
- evidence-backed one-time links from approved IGDB candidates to existing canonical games/companies, with first-party/manual verification, external ID registration and field-level provenance; candidate metadata is never copied automatically;
- protected canonical publication workspace for unmatched approved IGDB candidates, with manually written game/company fields, separate evidence for every populated field, independent review and a distinct publication step;
- protected JSON bulk import for up to 250 evidence-backed game relationships, with preview, duplicate/invalid-row reporting, batch audit records and pending-only staging;
- country/city reference statistics use the map's same evidence and redistribution gates for public locations;
- PostgreSQL-backed source registry and ingestion activity dashboard, with read-only APIs and sensitive diagnostic fields excluded;
- protected source-governance workspace for disabled-by-default source registration, terms review, redistribution and retention policy, separate connector activation and immutable audit events;
- manually invoked official-site metadata discovery for existing game/studio records, with exact-origin HTTPS/robots/DNS protections, metadata-only page snapshots and a protected review queue; accepted snapshots can be converted into field-level proposals, independently reviewed and separately applied with source-rights rechecks and stale-field conflict protection;
- Industry intelligence query services keep measurement types, market-feed timing and source/licence requirements explicit;
- Developers, Publishers and Games Library pages connected to PostgreSQL when configured;
- interactive MapLibre world map with viewport loading, cluster expansion and developer/publisher filters;
- PostGIS map-location API gated by approved coordinate evidence and source redistribution rights;
- database health endpoint at `/api/health`;
- PostgreSQL/PostGIS integration smoke tests in GitHub Actions;
- Wikidata WDQS v2 discovery worker with QID pagination, retry limits, deterministic normalization, evidence-linked candidate staging and review-decision preservation;
- IGDB v4 game/company discovery with server-side OAuth, bounded ID pagination, retry/rate-limit controls, metadata minimization and rights-gated staging into a separate candidate table;
- protected organization review inbox with source/evidence details, filtering, pagination and one-time pending-candidate decisions;
- separate transactional publication of approved candidates, with rights checks, Wikidata identifier linking, minimal canonical organization creation and an audit trail;
- optional, source-approved ISO country reference import from a pinned MIT dataset, with versioned evidence, field provenance and safe repeat imports.

Not yet implemented: scheduled official-site crawling, URL/sitemap discovery and automatic canonical field imports (manual metadata-only snapshots and independently reviewed field proposals are implemented), official awards/store/finance/news collectors, a licensed market-data provider, production tile hosting with an SLA, additional connector scheduling, team-scoped permissions, SSO beyond GitHub, scheduled newsroom collectors, automated monthly report generation and production backups.

## Run locally

Requirements: Node.js 22.18+ and Docker Compose.

```bash
cp .env.example .env.local
docker compose up -d database
npm ci
npm run db:migrate
npm run db:status
npm run db:test
npm run db:seed:countries  # optional; requires manual source-policy approval
npm run wikidata:test
npm run wikidata:preview -- --limit 100 --pages 1
npm run dev
```

The first `npm run db:seed:countries` invocation only registers the country dataset as disabled. Inspect `DATA_LICENSES.md`, review the upstream MIT licence and data-use conditions, then explicitly approve the source row before rerunning the import. The script never enables its own source. See [country reference data](docs/engineering/COUNTRY_REFERENCE_DATA.md).

Open http://localhost:3000. The database health endpoint is http://localhost:3000/api/health. The world map uses the OpenFreeMap dark style by default; change `NEXT_PUBLIC_MAP_STYLE_URL` in `.env.local` to use another compatible style URL. Protected moderation tools require a GitHub OAuth application, `AUTH_SECRET`, a configured PostgreSQL database and an administrator bootstrap GitHub ID. See [authentication and application access](docs/engineering/AUTHENTICATION_AND_ACCESS.md), [candidate review](docs/engineering/CANDIDATE_REVIEW.md) and [newsroom editorial workflow](docs/engineering/NEWSROOM_EDITORIAL.md).

The workspace lockfile is committed. Use `npm ci` for a reproducible installation.

Useful checks:

```bash
npm run validate:docs
npm run validate:app
npm run lint
npm run typecheck
npm run db:migrate
npm run db:test
npm run wikidata:test
npm run build
```

## Repository structure

```text
apps/web/                 # Next.js dashboard application
packages/database/        # PostgreSQL/PostGIS client, migrations and smoke tests
apps/worker/              # Wikidata discovery worker and source connectors
packages/                 # shared domain packages
scripts/                  # repository validation scripts
docs/product/             # PRD and product documentation
docs/architecture/        # architecture decisions
docs/engineering/         # implementation and validation status
.github/workflows/        # CI workflows
```

## Documentation

- [Full product specification](docs/product/GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md)
- [Pre-implementation audit](docs/product/AUDYT_PRZED_IMPLEMENTACJĄ.md)
- [Database foundation](docs/engineering/DATABASE_FOUNDATION.md)
- [Wikidata discovery and candidate review](docs/engineering/WIKIDATA_DISCOVERY.md)
- [IGDB game and company discovery](docs/engineering/IGDB_DISCOVERY.md)
- [Source governance and policy review](docs/engineering/SOURCE_GOVERNANCE.md)
- [Official website metadata discovery](docs/engineering/OFFICIAL_SITE_DISCOVERY.md)
- [Official-page field proposals and conflict-safe canonical updates](docs/engineering/OFFICIAL_FIELD_PROPOSALS.md)
- [GitHub OAuth and application roles](docs/engineering/AUTHENTICATION_AND_ACCESS.md)
- [Evidence-backed canonical entity linking](docs/engineering/CANONICAL_ENTITY_LINKING.md)
- [Evidence-backed canonical creation and publication](docs/engineering/CANONICAL_ENTITY_PUBLICATION.md)
- [Protected candidate review inbox](docs/engineering/CANDIDATE_REVIEW.md)
- [Operations dashboard and ingestion monitoring](docs/engineering/OPERATIONS_DASHBOARD.md)
- [Industry intelligence dashboard modules](docs/engineering/INDUSTRY_MODULES.md)
- [Organization and game detail profiles](docs/engineering/ENTITY_PROFILES.md)
- [Newsroom editorial workflow](docs/engineering/NEWSROOM_EDITORIAL.md)
- [Directory API](docs/engineering/DIRECTORY_API.md)
- [Interactive world map](docs/engineering/WORLD_MAP.md)
- [GitHub Pages product and delivery plan](docs/product/GITHUB_PAGES_PRODUCT_PLAN.md)
- [Windows desktop app and installer](docs/engineering/WINDOWS_DESKTOP_APP.md)
- [GitHub Pages website and deployment](docs/engineering/GITHUB_PAGES.md)
- [Implementation status](docs/engineering/IMPLEMENTATION_STATUS.md)
- [Architecture decisions](docs/architecture/README.md)
- [Asset register](ASSET_REGISTER.md)
- [Data licensing policy](DATA_LICENSES.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## Runtime and dependencies

The web workspace pins Next.js 16.5.2, React 19.3.1, Tailwind CSS 4.3.5, Lucide React 1.96.0 and MapLibre GL JS 6.23.1. The database workspace uses node-postgres 8.23.1. The schema targets PostgreSQL 18 and PostGIS 3.7. Graphile Worker will be introduced in a later milestone, after the ingestion requirements and queue policies are implemented.

## Repository description

Open-source global gaming industry intelligence platform: studios, publishers, games, awards, storefronts, financial disclosures, and a source-verified world map.

## Licensing and assets

Original application code is licensed under [GNU AGPL-3.0-only](LICENSE). This does not relicense third-party datasets, store listings, company logos, game artwork, screenshots, trailers, map tiles, market feeds or news content.

The project logo was supplied for GAME INDUSTRY ATLAS and is included at the repository owner's request. Its provenance and optimized derivative are recorded in [ASSET_REGISTER.md](ASSET_REGISTER.md). The repository owner remains responsible for ensuring they hold the necessary publication rights.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) before making changes. Implementation work should happen on feature branches and be reviewed through pull requests. Never push unverified application code directly to `main`.
