# ADR-0001: Modular monolith for the first implementation

- **Status:** Accepted for MVP
- **Date:** 2026-12-29

## Context

The product contains many domains (companies, games, geography, stores, awards, financial information, news and reporting). Splitting them into microservices before workload and ownership boundaries are understood would increase deployment, observability and data-consistency costs.

## Decision

Start with:

- `apps/web`: Next.js application, UI, server components and versioned route handlers;
- `apps/worker`: independent background process for scheduled ingestion and processing;
- shared packages for UI, database access, schemas/contracts, source connectors and domain logic;
- one PostgreSQL database with PostGIS.

Keep domain modules separated in code. Extract a service only after measurements show an independent scaling, release, reliability or security boundary that justifies it.

## Consequences

- Simpler local development, deployment and transactions.
- Clear domain boundaries without premature distributed systems.
- Worker failures can be isolated from web requests.
- Database remains the canonical source of truth; derived search/read models can be rebuilt.
