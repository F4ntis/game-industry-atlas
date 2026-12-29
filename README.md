# GAME INDUSTRY ATLAS

> The open global gaming industry intelligence platform.

![GAME INDUSTRY ATLAS logo](docs/product/assets/game-industry-atlas-logo.webp)

**Current milestone: responsive dashboard UI scaffold.** The application shell is implemented; the database, MapLibre integration and live data connectors are not yet connected.

GAME INDUSTRY ATLAS is a black / white / red industry dashboard connecting a global map of game companies and offices with a company directory, games library, development and release history, awards, storefronts, financial information, public-company data, newsroom and monthly industry reports.

## Project principles

- **Source-backed information:** important facts require provenance, observation time, verification state and applicable rights metadata.
- **No fabricated values:** unavailable sales, budgets, addresses, awards or fees remain unknown / not disclosed.
- **Modular monolith first:** a Next.js web application plus a separately running worker; no premature microservices.
- **Incremental ingestion:** rate limits, checkpoints, retries, deduplication and review queues.
- **Open development:** public issues, pull requests, documentation and reproducible local setup.
- **Separate rights:** application code, datasets, logos, game artwork, map tiles and third-party libraries have separate licence obligations.

## Current application status

The first UI milestone includes:

- responsive dark dashboard layout with the project logo;
- desktop sidebar and mobile navigation;
- global section search (`Ctrl/Cmd + K`);
- overview screen with honest empty states and no invented metrics;
- page scaffolds for companies, geography, games, awards, financials, markets, stores, newsroom and data operations;
- a clearly labelled illustrative map placeholder (not a live geographic map);
- Next.js App Router, TypeScript, Tailwind CSS 4 and Lucide icons.

Not yet implemented: PostgreSQL/PostGIS, migrations, live MapLibre tiles, company/game data connectors, background workers, authentication, admin review workflows, financial feeds and newsroom automation.

## Run locally

Requirements: Node.js 20.9+ and npm 10+.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

Useful checks:

```bash
npm run validate:docs
npm run validate:app
npm run lint
npm run typecheck
npm run build
```

## Repository structure

```text
apps/web/                 # Next.js dashboard application
apps/worker/              # planned background worker
packages/                 # planned shared domain packages
scripts/                  # repository validation scripts
docs/product/             # PRD and product documentation
docs/architecture/        # architecture decisions
docs/engineering/         # implementation and validation status
.github/workflows/        # CI workflows
```

## Documentation

- [Full product specification](docs/product/GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md)
- [Pre-implementation audit](docs/product/AUDYT_PRZED_IMPLEMENTACJĄ.md)
- [Implementation status](docs/engineering/IMPLEMENTATION_STATUS.md)
- [Architecture decisions](docs/architecture/README.md)
- [Asset register](ASSET_REGISTER.md)
- [Data licensing policy](DATA_LICENSES.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## Runtime and dependencies

The web workspace pins Next.js 16.5.2, React 19.3.1, Tailwind CSS 4.3.5 and Lucide React 1.96.0. The dependency lockfile will be committed after the first successful dependency resolution in CI; exact direct versions are pinned in the workspace manifest. The future worker baseline must satisfy the current Graphile Worker Node.js requirement (22.18+).

## Licensing and assets

Original application code is licensed under [GNU AGPL-3.0-only](LICENSE). This does not relicense third-party datasets, store listings, company logos, game artwork, screenshots, trailers, map tiles, market feeds or news content.

The project logo was supplied for GAME INDUSTRY ATLAS and is included at the repository owner's request. Its provenance and optimized derivative are recorded in [ASSET_REGISTER.md](ASSET_REGISTER.md). The repository owner remains responsible for ensuring they hold the necessary publication rights.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) before making changes. Implementation work should happen on a feature branch and be reviewed through pull requests. Never push unverified application code directly to `main`.
