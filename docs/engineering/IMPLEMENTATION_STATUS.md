# Implementation status

## Current milestone: interactive world map

### Completed
- [x] Public repository, audited product specification and architecture decisions.
- [x] User-supplied logo, responsive dashboard shell and module navigation.
- [x] PostgreSQL 18 / PostGIS 3.7 migrations and checksum-based migration runner.
- [x] Canonical source registry, evidence model, companies/studios, public locations, games and releases schema.
- [x] Schema foundations for awards, stores, dated public terms, regional offers, listed securities, finance, newsroom and monthly reports.
- [x] Bounded database connection pool and database health endpoint.
- [x] Read-only, parameterized organization and game directory query services and public API routes.
- [x] Dashboard directory views for developers, publishers and games connected to PostgreSQL when configured.
- [x] Search, country/status/platform filters and server-side pagination in the first directory views.
- [x] Interactive MapLibre world map on the dashboard with clustered points and viewport-based loading.
- [x] PostGIS map API with role, country, search, bbox and result-limit filters.
- [x] Public map points require known coordinate precision, approved coordinate field evidence, and explicitly allowed source/evidence redistribution rights.
- [x] MapLibre/OpenFreeMap attribution and optional style URL configuration.
- [x] Transactional PostGIS smoke tests for organization/game directories and rights-gated map points.
- [x] Map setup, data-publication rules, source rights and provider limitations documented.

### Not implemented yet
- [ ] Verified world-country/reference-data import.
- [ ] Official company and game collectors / source connectors.
- [ ] Human review queue and data-correction administration UI.
- [ ] Production tile hosting with an SLA or self-hosted tile stack.
- [ ] Background worker, scheduled incremental sync and dead-letter monitoring.
- [ ] Detail pages for organization and game profiles.
- [ ] Storefront, award, financial and market data ingestion.
- [ ] Newsroom editorial pipeline and monthly report generation.
- [ ] Authentication, user accounts, backups and production deployment.

The database remains empty unless records are imported deliberately. Synthetic CI records are always rolled back. The public map returns no point unless both location-publication and source-rights requirements are satisfied.
