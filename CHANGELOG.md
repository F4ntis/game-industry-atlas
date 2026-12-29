# Changelog

All notable project changes are recorded here. This project follows Keep a Changelog conventions where practical.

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
- Root workspace now includes `packages/*`.
- Local runtime requirement is Node.js 22.18+.
- CI resolves a workspace lockfile, tests the app and database, then commits the lockfile only after successful checks.

### Notes
- No external company/game data or financial values are seeded. Live data connectors remain a later milestone.
