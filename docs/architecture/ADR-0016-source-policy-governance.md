# ADR-0016: Audited source-policy governance and separate connector activation

- **Status:** Accepted
- **Date:** 2026-12-30
- **Decision owners:** GAME INDUSTRY ATLAS maintainers

## Context

The database already stores source category, access model, licence references, redistribution status, raw-retention mode, attribution requirements, review timestamp and an enabled flag. The operational dashboard exposes source state read-only. Source policy changes had no dedicated protected workflow or append-only audit history.

An enabled source may start collectors, while redistribution policy separately determines whether its evidence can appear in public views. A single generic toggle would make it too easy to confuse connector availability with permission to republish data.

## Decision

Add a protected source-governance workspace with a three-stage lifecycle:

1. Register source metadata with disabled, unreviewed and unknown-rights defaults.
2. Record a human policy review, including the terms URL, redistribution status, retention policy and attribution requirements.
3. Enable or disable the connector as a separate, audited action.

Every policy review revokes the existing activation state. The connector can be enabled only after a recorded review with allowed or conditional redistribution rights and complete required attribution. Public query and publication paths retain their existing evidence and redistribution checks.

Migration 014 adds an append-only policy-event table. Historical sources receive a legacy snapshot with an explicit identity-unknown actor. Source-row locks and transactional audit writes protect review and activation from concurrent updates. Mutations use the existing server-side review token and same-origin checks.

## Consequences

- Provider registration cannot implicitly approve rights or activate a connector.
- New or re-reviewed policy must pass a separate activation action.
- Prohibited or unknown redistribution rights block activation.
- Conditional redistribution may permit limited collection, but does not bypass public redistribution gates.
- Historical actor information is not fabricated.
- Actor labels remain self-declared; authenticated reviewer accounts and role-based permissions are future work.
- The workflow records a human decision but does not automate legal interpretation, external collection or data publication.
