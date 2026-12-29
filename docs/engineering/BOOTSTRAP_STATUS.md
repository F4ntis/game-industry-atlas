# Bootstrap and application validation status

- **Specification version:** 1.4.0
- **Prepared:** 2026-12-29
- **Current milestone:** first responsive dashboard UI scaffold
- **Application status:** UI shell and route scaffolds implemented; no live data backend or production map yet
- **Logo:** user-supplied source optimized to a 128 × 128 WebP derivative and copied byte-for-byte between documentation and web runtime locations
- **Logo SHA-256:** `0ef0d26d234ed1b087b1d5d2f7620b597eed4517dad23b05e5601a8ac45dee11`
- **Logo size:** 2,856 bytes; RGBA WebP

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
