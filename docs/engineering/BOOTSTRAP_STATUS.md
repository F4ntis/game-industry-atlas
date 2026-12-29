# Repository and application validation status

- **Specification version:** 1.4.0
- **Repository bootstrap:** merged into `main`
- **Current implementation milestone:** PostgreSQL/PostGIS data foundation
- **Dashboard:** responsive UI shell and module routes implemented
- **Database:** PostgreSQL 18 / PostGIS 3.7 migrations and checksum-based migration runner
- **Logo:** user-supplied source optimized to a 128 × 128 WebP derivative
- **Logo SHA-256:** `0ef0d26d234ed1b087b1d5d2f7620b597eed4517dad23b05e5601a8ac45dee11`

## Current validation layers

- Documentation and asset validation.
- TypeScript syntax and workspace/package invariants.
- ESLint and TypeScript typecheck.
- Next.js production build.
- PostgreSQL/PostGIS migration application and checksum checks.
- Transactional integration smoke tests for spatial, organization, game, awards, storefronts, markets, financial and editorial schema.

## Not implemented yet

- Live country/company/game reference-data imports.
- Verified source connectors and automatic scheduled ingestion.
- Production MapLibre tile/geocoding provider.
- Authentication, administration and moderation workflows.
- Production deployment, database backups and observability.
