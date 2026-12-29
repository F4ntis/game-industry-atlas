# Implementation status

## Current milestone: PostgreSQL/PostGIS foundation

### Completed
- [x] Public repository, audited product specification and architecture decisions.
- [x] User-supplied project logo registered and copied to the web runtime.
- [x] Next.js App Router dashboard shell, responsive navigation and section routes.
- [x] Committed npm lockfile and reproducible dependency workflow.
- [x] PostgreSQL 18 / PostGIS 3.7 schema migrations for source provenance, geography, organizations, studios, games and releases.
- [x] Schema foundations for awards, storefronts, commercial terms, offers, listed securities, market observations, financial observations, newsroom and monthly reports.
- [x] Advisory-lock migration runner with SHA-256 checksums and immutable migration policy.
- [x] Database connection pool and `/api/health` endpoint.
- [x] Transactional PostGIS database smoke test and dedicated CI service.
- [x] Database architecture decision record and local setup documentation.

### Not implemented yet
- [ ] Verified world-country/reference-data import.
- [ ] Company / studio / game data connectors and reviewed import workflow.
- [ ] Domain query/repository services and production API endpoints.
- [ ] Live MapLibre map and licensed tile/geocoding provider.
- [ ] Background worker and scheduled ingestion queue.
- [ ] Market and financial data provider integrations.
- [ ] Newsroom editorial pipeline and monthly report generation.
- [ ] Authentication, admin moderation, backups and production deployment.

The database migrations deliberately contain no invented studio, publisher, game, award, price or finance data. Synthetic integration-test records are always rolled back.
