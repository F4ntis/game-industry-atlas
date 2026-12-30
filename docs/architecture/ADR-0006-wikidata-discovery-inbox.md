# ADR-0006: Wikidata discovery inbox

- **Status:** Accepted
- **Date:** 2026-12-30
- **Decision owners:** GAME INDUSTRY ATLAS maintainers

## Context

The project needs an initial repeatable way to discover candidate video game developers and publishers without treating third-party statements as verified company records. The canonical schema already separates data sources, ingestion runs, evidence, organizations and review state.

Wikidata offers structured organization data under CC0 1.0 and exposes a SPARQL endpoint. Its coverage and statements can be incomplete or stale, so a discovery match is not sufficient evidence for automatically publishing a studio or publisher.

## Decision

Use the Wikidata Query Service v2 endpoint to discover entities with direct instance of membership in:
- Q210167: video game developer;
- Q1137109: video game publisher.

Normalize results by QID, merge roles, retain the canonical Wikidata URL and deterministic candidate hash, and stage them in gia.source_import_candidates.

Store normalized evidence metadata, but do not retain raw SPARQL payloads. Keep QIDs as source identifiers. Apply bounded requests, keyset pagination, conservative pacing, retry limits and a database advisory lock for stage runs.

Candidates start in pending review state. Re-syncs may refresh pending candidates; approved, rejected and duplicate decisions, reviewer notes and resolved organization links must be preserved. The connector must not create canonical companies, locations or public map markers.

## Consequences

Positive:
- Discovery can be repeated and resumed through a QID checkpoint.
- Source facts and first/last-seen ingestion runs are traceable.
- Candidate data is separated from public directories.
- Review decisions survive subsequent source refreshes.
- CC0 source metadata and an explicit retention policy are recorded.

Trade-offs:
- Wikidata classifications are not authoritative verification of company identity or current activity.
- The first version covers only direct developer/publisher class matches with English labels.
- Candidates need separate human review and a later publishing workflow.
- No scheduler or authenticated review UI is included in this decision.
- Future providers must be assessed separately for API terms, data display, retention, redistribution and attribution.
