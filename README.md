# GAME INDUSTRY ATLAS

> The open global gaming industry intelligence platform.

![Project logo](docs/product/assets/game-industry-atlas-logo.webp)

**Status: audited specification / repository bootstrap. The application has not been implemented yet.**

GAME INDUSTRY ATLAS is planned as a black / white / red professional dashboard that connects a global map of game companies and offices with a company directory, game library, development and release history, awards, storefronts, financial information, public-company data, newsroom and monthly industry reports.

## Project principles

- Source-backed information: every important fact has provenance, observation time and a verification state.
- No fabricated values: unavailable sales, budgets, addresses, awards or fees remain unknown / not disclosed.
- Modular monolith first: one web application and an independently running background worker; no premature microservices.
- Incremental ingestion: rate limits, checkpoints, retries, deduplication and review queues.
- Open development: public issues, pull requests, documentation and reproducible local setup.
- Separate rights: application code, datasets, logos, game artwork, map tiles and third-party libraries have separate licence obligations.

## Current contents

This bootstrap currently contains:

- the audited product and architecture specification;
- architecture decision records;
- repository contribution and security policies;
- a documentation validation script and GitHub Actions workflow;
- the user-supplied logo in the product documentation assets folder.

It does **not** yet contain the runnable Next.js application, database migrations, collectors or a deployed service. Those are the next implementation stages and must be added with tests before being presented as implemented.

## Repository structure

```text
apps/                  # application code (added after Sprint 0)
packages/               # shared packages (added with implementation)
docs/product/           # PRD and product documentation
docs/architecture/      # architecture decisions
scripts/                # repository validation scripts
.github/workflows/      # CI workflows
```

## Documentation

- [Full specification](docs/product/GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md)
- [Pre-implementation audit](docs/product/AUDYT_PRZED_IMPLEMENTACJĄ.md)
- [ADR-0001: Modular monolith](docs/architecture/ADR-0001-modular-monolith.md)
- [ADR-0002: Source evidence and data rights](docs/architecture/ADR-0002-source-evidence-and-data-rights.md)
- [ADR-0003: AI is not a source of truth](docs/architecture/ADR-0003-ai-is-not-source-of-truth.md)
- [Asset register](ASSET_REGISTER.md)
- [Data licensing policy](DATA_LICENSES.md)

## Local validation

Requirements for this documentation-only bootstrap: Python 3.10+.

```bash
python scripts/validate_docs.py
```

The documentation workflow runs the same check on pull requests and pushes to `main`.

## Application runtime (planned, not yet installed)

The current architecture decision is Next.js / React / TypeScript, PostgreSQL + PostGIS and Graphile Worker. The specification pins the worker baseline to Node.js 22.18+ and a supported PostgreSQL major version. Exact package versions and lockfiles must be committed only after the actual application scaffold is installed and verified.

## Data and asset rights

The proposed application-code licence is GNU AGPL-3.0. This does not relicense third-party datasets, store listings, market data, company logos, game covers, screenshots, trailers or the user-supplied project logo. See [DATA_LICENSES.md](DATA_LICENSES.md) and [ASSET_REGISTER.md](ASSET_REGISTER.md). The logo is included in this local bootstrap because it was supplied for the project; public redistribution rights should be confirmed before a public upload.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) before making changes. All implementation work should happen on a feature branch and be reviewed through a pull request. Never push unverified application code directly to `main`.