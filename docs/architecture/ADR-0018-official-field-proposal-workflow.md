# ADR-0018: Official-page field proposals require independent review and conflict-safe application

- **Status:** Accepted
- **Date:** 2026-12-30
- **Related:** ADR-0002, ADR-0016, ADR-0017

## Context

The official-site metadata observer stores versioned snapshots and allows a reviewer to accept an individual snapshot as eligible evidence. Acceptance intentionally does not modify canonical entities. The system needs a controlled path from that accepted evidence to an update of an existing game or organization field without silently promoting metadata or overwriting newer human work.

## Decision

Add versioned, field-level proposals derived exclusively from an accepted official-page snapshot. The proposal service has a closed field allowlist for game title/description/official URL and organization display name/description/website URL. It never accepts a caller-supplied proposed field value and does not infer dates or relationships from generic page timestamps.

Require three separate workflow steps: submission, independent approve/reject review, and independent application. The authenticated submitter, reviewer and applier GitHub accounts must be distinct. Every mutation rechecks that the page candidate remains accepted, the exact evidence remains rights-allowed, and the source remains enabled, policy-reviewed and redistribution-allowed with required attribution.

Capture the existing canonical value when the proposal is submitted. Before application, compare the live field against that captured value. A conflict moves the proposal to `stale` and performs no canonical update. A successful application updates one statically allowlisted column in a transaction, adds approved field evidence, records an entity change event, and appends an immutable proposal event.

## Consequences

- Accepted page metadata can support a canonical update, but only through an auditable human-reviewed proposal.
- An approved proposal is still not applied until a distinct operator performs the application step.
- Optimistic conflict checking prevents this workflow from overwriting a canonical value changed after submission.
- Field evidence and entity-change history are recorded with every successful update.
- Authenticated GitHub logins are stored as actor labels and tied to application accounts. Submission, review and application are independently permissioned by the account's role.
- Only a deliberately narrow set of metadata-backed text fields is supported. This avoids inferring release dates, relationships, game credits, platform data or other unsupported facts.
