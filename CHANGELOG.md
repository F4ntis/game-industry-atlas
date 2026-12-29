# Changelog

All notable project changes are recorded here. This project follows Keep a Changelog conventions where practical.

## [0.4.0] - 2026-12-29

### Added
- Read-only organization and game directory query services over PostgreSQL.
- `GET /api/organizations` with developer/publisher role, country, text search and pagination filters.
- `GET /api/games` with status, country, platform, title/alias search and pagination filters.
- Server-rendered directory data in Developers, Publishers and Games Library dashboard views when a database is configured.
- Visible search/filter controls, result counts and server-side pagination for the first catalogues.
- Transactional integration assertions for the directory queries.

### Changed
- Directory views distinguish a disconnected database from a connected database with no matching approved records.
- README and engineering documentation now describe the read-only API and source-backed record behaviour.

### Security and data quality
- Directory SQL remains parameterized and request pagination is capped at 50 rows.
- Public organization responses expose only public city/country names, not street addresses or exact coordinates.
- GET requests never create or modify records.

## [0.3.0] - 2026-12-29

### Added
- PostgreSQL 18 / PostGIS 3.7 database workspace with versioned SQL migrations.
- Source registry, field-level evidence, ingestion history and connector checkpoints.
- Canonical legal entities, organization units/roles/relationships, public office locations and spatial indexes.
- Game catalogue, aliases, platforms, releases, genres and developer/publisher relationships.
- Award programmes and nominations, storefronts and dated public terms, regional store offers, exchanges/securities, market and financial observations, newsroom and monthly reports.
- Transactional PostGIS smoke test, health endpoint and local Docker Compose database service.
- Dedicated database CI job and ADR-0004 for SQL/PostGIS migration policy.

### Changed
- Root workspace includes `packages/*`.
- Local runtime requirement is Node.js 22.18+.
- CI tests the web and database workspaces and synchronizes the lockfile only after successful checks.

### Notes
- No external company/game data or financial values are seeded. Live data connectors remain a later milestone.
