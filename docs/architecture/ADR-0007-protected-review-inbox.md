---
status: accepted
date: 2026-12-30
---

# ADR-0007: Protected source-candidate review inbox

## Context

The Wikidata discovery worker stages source-backed organization candidates but must never publish them automatically. Review decisions need a human-controlled interface. The project does not yet have user accounts, sessions or a role/permission model.

## Decision

Add an internal review inbox to the Next.js dashboard, protected by a single server-side bearer secret stored as `GIA_REVIEW_TOKEN`.

- The secret must contain at least 32 characters and is never bundled into browser code.
- The UI holds the supplied token in in-memory component state only.
- API routes require the bearer token, compare token bytes with `timingSafeEqual`, validate inputs, apply same-origin checks to browser POST requests and send no-store responses.
- Only pending candidates accept a first review decision.
- Decisions are recorded as approved, rejected or duplicate, with an optional reviewer note and optional link to an existing organization unit.
- Approval is not canonical publication. The inbox cannot create public entities, locations or map points.
- Static GitHub Pages remains read-only and cannot host the review API or its secret.

## Consequences

The MVP supports one trusted operator and avoids introducing a premature identity provider. It does not identify individual reviewers, provide role-based access, MFA, a full audit trail or safe multi-user collaboration. Those require a future account and review-audit design. The single-token gate must only be used over HTTPS and should not be exposed on shared devices.

A later publishing workflow must validate canonical identity, role, legal-entity relationships, official evidence and any separately sourced locations in one transaction. It must remain distinct from review approval.
