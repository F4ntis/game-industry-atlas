# ADR-0019: GitHub OAuth identities and database-backed application roles

- **Status:** Accepted
- **Date:** 2026-12-30
- **Related:** ADR-0007, ADR-0011, ADR-0016, ADR-0018

## Context

The review, source-governance and publication workspaces previously relied on a single shared server token. Several workflows also accepted reviewer/submitter names from browser request bodies. That established access control but did not prove which person performed a decision, and all operators sharing the token had identical permissions.

The platform needs individual sign-in, explicit least-privilege roles, account lifecycle controls and durable actor attribution without introducing a custom password system.

## Decision

Use Auth.js v5 with GitHub OAuth as the application sign-in provider. Identify accounts by GitHub's immutable numeric user ID. Store application accounts, role definitions, role grants and account status in PostgreSQL. New accounts are pending by default; only the explicit server-side bootstrap GitHub-ID allowlist can create the initial administrator. After bootstrap, administrators assign roles through a protected account-management workspace.

Define five roles: administrator, submitter, reviewer, publisher and source manager. A shared server-side permission map guards API operations, while mutation routes also enforce same-origin checks, bounded request bodies and no-store responses. Dashboard pages require an active account with at least one role.

All actor identities for browser-originated review and publication actions are read from the authenticated session on the server. Candidate review and newsroom history records store the authenticated GitHub login or account ID rather than trusting a user-supplied actor label. Append-only role and review history preserve decisions. The access-control service requires administrator role assignments, records a rationale, and prevents self-removal/self-suspension and removal of the final active administrator.

The official-field proposal workflow continues to require separate submit, review and apply identities; those labels now originate from verified GitHub sessions instead of free-text fields. Canonical-entity drafts likewise preserve separate submitter, reviewer and publisher stages. The shared `GIA_REVIEW_TOKEN` path is removed from user-facing review panels.

## Consequences

- Operators have individual, role-scoped access instead of sharing one bearer token.
- A new GitHub sign-in is not sufficient to access moderation; an administrator must grant a role.
- Audit events can be tied to a database account and authenticated GitHub login.
- User administration requires a configured OAuth app, a strong Auth.js secret, PostgreSQL and a one-time numeric-ID bootstrap.
- Global role scopes are intentionally coarse. Team/organisation scope, SSO providers and granular source-level grants remain future work.
- Existing legacy review labels are preserved as historical text where the original identity cannot be established; the migration does not invent an authenticated person.
