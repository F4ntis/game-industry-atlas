# GAME INDUSTRY ATLAS

> The open global gaming industry intelligence platform.

![GAME INDUSTRY ATLAS logo](docs/product/assets/game-industry-atlas-logo.webp)

**Current status: repository bootstrap and audited product specification. The runnable application is not implemented yet.**

GAME INDUSTRY ATLAS is planned as a black / white / red professional dashboard that connects a global map of game companies and offices with a company directory, game library, development and release history, awards, storefronts, financial information, public-company data, newsroom and monthly industry reports.

## Project principles

- **Source-backed information:** every important fact has provenance, observation time and a verification state.
- **No fabricated values:** unavailable sales, budgets, addresses, awards or fees remain unknown / not disclosed.
- **Modular monolith first:** one web application and an independently running background worker; no premature microservices.
- **Incremental ingestion:** rate limits, checkpoints, retries, deduplication and review queues.
- **Open development:** public issues, pull requests, documentation and reproducible local setup.
- **Separate rights:** application code, datasets, logos, game artwork, map tiles and third-party libraries have separate licence obligations.

## Repository contents

- Full product and architecture specification: `docs/product/GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md`
- Pre-implementation architecture audit: `docs/product/AUDYT_PRZED_IMPLEMENTACJĄ.md`
- Architecture Decision Records: `docs/architecture/`
- Repository contribution and security policies.
- Documentation validation script and GitHub Actions workflow.
- User-supplied project logo and asset provenance register.

The repository is being bootstrapped in verified stages. The Next.js application, database migrations, collectors and deployed service are not yet present; they must be implemented and tested before being described as available.

## Documentation

- [Full specification](docs/product/GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md)
- [Pre-implementation audit](docs/product/AUDYT_PRZED_IMPLEMENTACJĄ.md)
- [Architecture decisions](docs/architecture/README.md)
- [Bootstrap validation status](docs/engineering/BOOTSTRAP_STATUS.md)
- [Asset register](ASSET_REGISTER.md)
- [Data licensing policy](DATA_LICENSES.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## Local documentation validation

Requirements: Python 3.10+.

```bash
python3 scripts/validate_docs.py
```

GitHub Actions runs this check on pull requests and pushes to `main`.

## Planned application runtime

The selected architecture is Next.js / React / TypeScript, PostgreSQL + PostGIS and an independently running background worker. Exact dependency versions and lockfiles will be committed only after the actual application scaffold is installed and verified. Graphile Worker requires a compatible Node.js runtime; the worker environment baseline is Node.js 22.18+.

## Licensing and assets

Original application code is licensed under [GNU AGPL-3.0-only](LICENSE). This licence does not relicense third-party datasets, store listings, company logos, game artwork, screenshots, trailers, map tiles, market feeds or news content.

The project logo was supplied for GAME INDUSTRY ATLAS and is included at the repository owner's request. Its provenance is recorded in [ASSET_REGISTER.md](ASSET_REGISTER.md); the repository owner remains responsible for ensuring they hold the necessary publication rights.

Read [DATA_LICENSES.md](DATA_LICENSES.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) before adding external content.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) before making changes. Implementation work should happen on feature branches and be reviewed through pull requests. Never push unverified application code directly to `main`.
