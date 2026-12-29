# Implementation status

## Current milestone: read-only directory API

### Completed
- [x] Public repository, audited product specification and architecture decisions.
- [x] User-supplied logo, responsive dashboard shell and module navigation.
- [x] PostgreSQL 18 / PostGIS 3.7 migrations and checksum-based migration runner.
- [x] Canonical source registry, evidence model, companies/studios, public locations, games and releases schema.
- [x] Schema foundations for awards, stores, dated public terms, regional offers, listed securities, finance, newsroom and monthly reports.
- [x] Bounded database connection pool and database health endpoint.
- [x] Read-only, parameterized organization and game directory query services.
- [x] `GET /api/organizations` and `GET /api/games` with validation and bounded pagination.
- [x] Dashboard directory views for developers, publishers and games connected to PostgreSQL when configured.
- [x] Search, country/status/platform filters and server-side pagination in the first directory views.
- [x] Integration smoke tests for the directory query services using synthetic rows inside a rolled-back transaction.
- [x] Documentation of API parameters, response shape and source/trust model.

### Not implemented yet
- [ ] Verified world-country/reference-data import.
- [ ] Official company and game collectors / source connectors.
- [ ] Human review queue and data-correction administration UI.
- [ ] Live MapLibre integration and licensed tile/geocoding provider.
- [ ] Background worker, scheduled incremental sync and dead-letter monitoring.
- [ ] Detail pages for organization and game profiles.
- [ ] Storefront, award, financial and market data ingestion.
- [ ] Newsroom editorial pipeline and monthly report generation.
- [ ] Authentication, user accounts, backups and production deployment.

The database remains empty unless records are imported deliberately. Synthetic CI records are always rolled back; the public dashboard does not display invented catalogue metrics.
