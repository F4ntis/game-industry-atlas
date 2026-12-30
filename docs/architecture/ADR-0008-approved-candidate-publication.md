# ADR-0008: Explicit publication of reviewed organization candidates

- **Status:** Accepted
- **Date:** 2026-12-30
- **Decision owners:** GAME INDUSTRY ATLAS maintainers

## Context

The Wikidata discovery worker creates research candidates, not canonical organizations. Human review can approve a candidate, but approval alone must not publish the record. The application also needs a controlled way to avoid creating duplicate organization records when an existing developer or publisher already represents the same entity.

## Decision

Keep discovery, review and publication as separate operations:

1. The worker stages source-backed candidates and never creates canonical entities.
2. A reviewer inspects the source and records one irreversible decision.
3. Before approval, the protected inbox can search existing organization records by name and role. A selected record ID is stored as the candidate's resolved organization.
4. A separate protected publication action locks the candidate and re-checks its approval status and source/evidence redistribution policy.
5. The transaction creates a minimal organization or links the Wikidata identifier to the selected/existing organization, adds the reviewed roles and stores publication/audit events.

Publication is idempotent for a candidate. Conflicting QIDs, entity kinds, resolved organization IDs or generated slugs abort the transaction instead of silently reassigning identities.

## Data-quality constraints

Publication may promote only the human-reviewed candidate label and its normalized developer/publisher class roles. It does not infer a legal entity, company operating status, website, parent organization, founding date, country location, office address or map point. Newly created organizations use a neutral unit type and unknown operating status.

Every publication requires:
- an enabled source;
- a source redistribution status of \`allowed\`;
- a reviewed source policy;
- an evidence rights status of \`allowed\`;
- a candidate with a human \`approved\` decision.

The original evidence and external QID remain linked to the canonical organization. The database transaction also records publication and entity-change audit events.

## Consequences

- Approval and public-directory publication are explicitly distinct.
- Existing records can be linked before publication, reducing duplicate creation.
- The publication path is testable and retry-safe.
- The internal review workflow still uses a shared server-side token. Per-user identity, reviewer attribution, role-based access, MFA and reversible moderation remain future work.
- GitHub Pages remains a static read-only surface; publication requires the protected Next.js server and PostgreSQL.
