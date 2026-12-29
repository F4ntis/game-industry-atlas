# ADR-0004: PostgreSQL/PostGIS with immutable SQL migrations

- **Status:** Accepted for the first data platform milestone
- **Date:** 2026-12-29

## Context

The atlas stores relational company and game data alongside geographic points, time-valid business relationships, source evidence and financial observations. A generic ORM abstraction should not hide spatial types, constraints or migration semantics at this stage.

## Decision

- PostgreSQL is the canonical transactional store.
- PostGIS stores office/city points using SRID 4326 and supports spatial indexes and distance queries.
- Use the official `pg` Node.js driver with a bounded connection pool.
- Use ordered SQL files with SHA-256 checksums in `gia.schema_migrations`.
- A PostgreSQL advisory lock prevents two migration runners from applying the same migration concurrently.
- Applied migration files are immutable. Schema changes are made in a new migration.
- Synthetic integration-test records are wrapped in a transaction and rolled back.
- Keep source observations, canonical entities and evidence links separate.

## Consequences

- SQL constraints and spatial indexes remain explicit and reviewable.
- The migration runner is intentionally small and has no production data seeding.
- Connector code must pass evidence references into domain writes.
- ORM/query-builder adoption can be reconsidered later if it preserves PostGIS behaviour and transparent SQL.
