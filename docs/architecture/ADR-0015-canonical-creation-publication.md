# ADR-0015: Evidence-backed canonical creation from external candidates

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

IGDB research candidates may be useful for discovering new games and studios, but they are secondary catalogue entries and cannot be treated as first-party facts. The previous workflow supported approving a research lead and linking it to an existing canonical record. Unmatched candidates still needed a controlled path to create a new canonical record without importing unverified provider metadata.

## Decision

Add a separate canonical-creation workflow for already approved, unmatched external candidates.

The workflow has three distinct state transitions:
1. submit a hand-authored canonical draft with an eligible evidence record mapped to every populated field;
2. approve/reject the draft with a different self-declared reviewer label;
3. publish an approved draft with a publisher label different from both submitter and reviewer labels.

The backend validates an allowlisted game/organization schema, every field/evidence mapping, evidence kinds, source categories, rights, policy review, redistribution and attribution at submission, review and publication time. It also re-checks that the original IGDB candidate remains approved, unmatched and sourced from an enabled, reviewed, explicitly allowed source. IGDB's own secondary evidence cannot support any canonical field.

Only the final publication transaction creates a game or organization unit. It writes approved field evidence for all supplied attributes, organization roles where relevant, the namespaced IGDB external identifier, candidate resolution pointers, publication audit and entity-change events. Duplicate names and external identifiers are rejected; publication retries are idempotent.

No candidate metadata, artwork, release dates, platforms, genres, credits, locations or other claims are copied automatically. Missing optional fields remain absent or use neutral database defaults. The initial workflow does not import releases, game credits, platform relations, office locations or legal-entity structures.

All reviewer, submitter and publisher labels remain self-declared, and the shared `GIA_REVIEW_TOKEN` remains the only authorization mechanism. This workflow does not claim true human identity or RBAC; those require a separate account/permission milestone.

## Consequences

- Approval and publication are distinct. An approved draft is not yet a public canonical record.
- Each populated field has reviewable evidence and provenance.
- Unverified IGDB data remains private research metadata.
- Canonical creation is possible only when the source's current policy and rights gate still pass.
- The database transaction is auditable and retry-safe.
- Real-world user identities, role-based access and production source onboarding remain future work.
