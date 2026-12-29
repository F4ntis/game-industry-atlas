# ADR-0002: Field-level source evidence and rights-aware ingestion

- **Status:** Accepted for MVP
- **Date:** 2026-12-29

## Context

Data comes from APIs, company pages, public filings, award archives, store listings and map sources. These sources differ in reliability, freshness, retention rights, display rights and redistribution terms.

## Decision

Every source has a registry entry. Every important field has evidence that records source identity, canonical URL or external ID, observed/published timestamps, verification status, applicable rights status and effective period where relevant.

Use a four-stage flow:

1. source registry and connector policy;
2. source observations, retaining raw payload only when permitted;
3. canonical records with field-level evidence and history;
4. derived read models, search indexes and aggregates.

Unknown rights block public ingestion/redistribution. The application-code licence never overrides source or media licences.

## Consequences

- Facts can be audited and corrected.
- Data can be refreshed without losing historical observations.
- Some sources may be limited to link-out or metadata-only use.
- Legal review is a release gate for market feeds, media assets and certain third-party APIs.
