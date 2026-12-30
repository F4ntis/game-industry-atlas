# ADR-0011: Protected evidence-backed newsroom editorial workflow

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

The atlas already has a source registry, evidence records, published-news read models and redistribution-rights checks. A read-only public newsroom view alone does not provide a controlled way for an operator to stage a candidate item, review its evidence, approve publication or withdraw an item later.

The editorial process must not treat a discovered URL, model-generated text or a source catalogue entry as verified news. It must preserve the distinction between event time, source publication time and the time the atlas observed or reviewed an item. Publication must be blocked when evidence or source rights are unknown or disallowed.

## Decision

Implement a protected manual editorial workflow in the existing modular monolith:

- `/newsroom-review` provides the operator interface.
- `/api/news-editorial` exposes protected list, lookup, draft-creation and editorial-action operations.
- `packages/database/src/newsroom-editorial.ts` owns validation, transactional state changes and rights checks.
- `008_news_editorial_events.sql` adds a durable editorial event log for editorial state transitions.

A draft must reference an existing evidence record. The canonical URL and source are derived from that evidence record, not from caller-supplied URL text. A related game can be attached only by selecting an existing canonical game.

Use the state machine:

`pending_review -> approved -> published -> withdrawn`

A pending item can be rejected, and an approved item can be rejected. Rejected and withdrawn items are terminal in this workflow. The database service locks the newsroom item, evidence and source rows, re-checks source/evidence redistribution policy for approval and publication, updates the item and writes the event in a single transaction.

The public read model continues to expose only eligible published records. No collector, scraper or AI process automatically creates or publishes newsroom content.

## Security

Reuse the server-side `GIA_REVIEW_TOKEN` shared with the existing review tools. Require a token of at least 32 characters, compare it with a constant-time operation, check request origin, enforce an 8 KiB request-body limit and mark protected responses as non-cacheable. The browser keeps the entered token in component memory only.

The shared-token model is an MVP boundary, not a complete identity system. Individual accounts, reviewer roles and attributable reviewer IDs are deferred. The event table currently records `actor_kind = 'human'` and preserves the action, status transition, evidence reference, optional note and timestamp.

## Consequences

- Drafts remain outside public newsroom views until the explicit approval and publication steps complete.
- Approval/publication fail closed when item rights, evidence rights, source enabled state, redistribution permission or source-policy review is insufficient.
- Editorial actions are auditable and race-safe at the database transaction boundary.
- Evidence URLs and dates remain tied to source records; the editor does not accept arbitrary replacement URLs.
- Manual editorial curation is available, but scheduled article collectors, automatic ingestion, publication scheduling and monthly report generation remain future work.
- GitHub Pages continues to host only the static browser workspace; the API and database require a separate server deployment.
