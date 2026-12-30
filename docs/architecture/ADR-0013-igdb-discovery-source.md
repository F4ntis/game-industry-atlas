# ADR-0013: IGDB as a disabled-by-default discovery source

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

The atlas needs a repeatable discovery path for games and game-related companies. Existing Wikidata ingestion currently stages organization candidates only. IGDB exposes separate game and company API endpoints and can supply candidate metadata, but it is a third-party, community-maintained catalogue, not a first-party declaration by a developer or publisher.

Provider terms distinguish non-commercial use under the Twitch Developer Service Agreement from commercial integrations/partnerships. Technical API availability is not proof that the project may redistribute every field for every use case.

## Decision

Add an IGDB v4 discovery connector that:
- authenticates using server-side Twitch application credentials;
- requests bounded fields from the `games` and `companies` endpoints;
- serializes requests below the documented four-requests-per-second limit;
- retains no raw response payload, artwork, logos, screenshots, video, long description or rating fields;
- normalizes candidate metadata and records a deterministic SHA-256 hash;
- stages game and organization-unit candidates in `gia.external_entity_candidates` with evidence, observation timestamps, ingestion-run IDs and independent cursors;
- uses a bounded transactional page write and advances its cursor only after the page commits;
- preserves existing review status, notes and resolved entity references on refresh;
- never creates or publishes canonical games, companies, releases, credits or map points.

The `igdb-api-v4` source is seeded with `enabled = false`, `redistribution_status = 'unknown'` and no policy-review timestamp. Staging requires an operator to review the current terms and explicitly enable the source with an allowed or conditional rights state. Unknown and disabled states fail closed.

A scheduled/manual GitHub Actions workflow runs a preflight before staging and skips when credentials, migrations or source-policy approval are missing.

## Consequences

- IGDB accelerates candidate discovery but does not become the source of truth.
- Company URLs and game metadata are research hints until independently reviewed.
- A protected external-candidate review UI and transactional reviewer audit are implemented; approved candidates still require a separate canonical matching/linking/publication workflow.
- The connector must be re-audited when provider terms, quotas or data-use conditions change.
- First-party company/game source connectors remain a separate milestone.
