# ADR-0014: Evidence-backed linking of external candidates to canonical entities

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

IGDB game/company candidates now have a protected research review inbox. An approved research candidate is not yet a canonical fact and should not be automatically copied into the main game or organization tables. Name similarity alone is insufficient to resolve identity, and IGDB's own secondary evidence cannot verify itself.

## Decision

Implement a protected, one-time link operation from an approved external candidate to an already existing canonical game or organization unit.

The operator selects:
- the existing canonical target of the same entity kind;
- separate first-party/manual evidence that proves the provider identifier belongs to that entity;
- a self-declared reviewer label and optional note.

The server checks the target, candidate state, the current IGDB source state, evidence kind, verification-source category, enabled/policy-reviewed state, rights and attribution. It rejects the IGDB candidate's own `reputable_secondary` evidence as link proof and stops linking if the IGDB source is disabled or no longer explicitly allowed.

In one transaction, the service:
- inserts the namespaced `igdb.game` / `igdb.company` identifier;
- records approved field evidence for that external identifier;
- updates only the candidate's resolved entity pointer and link metadata;
- inserts an audit record for the link.

Links are one-time and conflict-safe. Existing legacy resolution pointers without link-verification metadata require manual review.

## Consequences

- Candidate approval and canonical identity linking remain separate decisions.
- The canonical entity's name and all other data are unchanged; no IGDB metadata or assets are copied.
- An unmatched candidate remains private. This feature does not create, publish or enrich new canonical entities.
- Official/manual evidence and current source rights must be reviewed independently of IGDB.
- Reviewer labels are self-declared; authenticated reviewer roles remain future work.
