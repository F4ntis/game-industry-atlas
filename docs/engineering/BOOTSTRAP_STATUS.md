# Bootstrap and application validation status

- **Specification version:** 1.4.0
- **Prepared:** 2026-12-29
- **Current milestone:** first responsive dashboard UI scaffold
- **Application status:** UI shell and route scaffolds implemented; no live data backend or production map yet
- **Logo:** user-supplied source optimized to a 512 × 512 WebP derivative and copied unchanged between documentation and web runtime locations
- **Logo SHA-256:** `5538e6a645c9e2cc69ff2fde0dcc02fb96816a3b9246a3325741f5ee540ead94`

## Local checks performed

- documentation/frontmatter/fence and asset checks;
- TypeScript / TSX syntax parsing;
- route and navigation configuration consistency;
- logo format and SHA-256 integrity;
- package manifest invariants;
- `git diff --check`.

The current execution environment cannot resolve `registry.npmjs.org`, so the full Next.js dependency install, ESLint, TypeScript semantic check and production build cannot run locally. A GitHub Actions workflow runs those package-backed checks after the feature branch is published. Do not mark the web build green until that workflow completes successfully.

## Not implemented yet

- PostgreSQL/PostGIS schema and migrations;
- live MapLibre map and licensed tile/geocoding provider;
- verified company/game ingestion connectors;
- background worker and idempotent jobs;
- authentication, admin moderation and source review;
- markets, awards, storefront and newsroom connectors.
