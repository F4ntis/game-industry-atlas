# Canonical entity linking for external candidates

## Scope

The external-entity review panel can link an approved IGDB game/company research candidate to an **already existing** canonical game or organization unit.

This is an identity-resolution operation, not a publication or import operation. It does not create a canonical entity and does not copy the candidate name, summary, platforms, genres, release date, involved-company claims, website candidates, artwork or other IGDB metadata into canonical tables.

Unmatched candidates remain in the private research queue. They need a separately reviewed canonical-creation workflow backed by first-party sources; this feature does not create placeholder records.

## Required decisions

The operator must:

1. Approve the candidate as an internal research lead in `/external-entity-review`.
2. Search the existing canonical directory and explicitly select one existing game or organization unit of the matching kind.
3. Search the evidence registry and select separate first-party/manual verification evidence that supports the exact identifier-to-entity match.
4. Enter a self-declared reviewer label and optionally a note, then explicitly submit the one-time link.

The candidate's own IGDB evidence is not eligible as link verification. The evidence search and server-side linking operation enforce this independently.

## Verification evidence gate

Evidence must meet every requirement:

- evidence kind is `official_api`, `official_page`, `regulatory_filing` or `manual_review`;
- evidence rights are exactly `allowed`;
- source category is `official_api`, `official_website`, `public_register` or `manual`;
- the source is enabled and has a non-null policy-review timestamp;
- source redistribution is `allowed`;
- required attribution text is present when the source requires it.

An IGDB `reputable_secondary` evidence record is deliberately rejected. Conditional or unknown evidence, disabled sources and sources still awaiting policy review cannot establish a canonical link. The candidate's own IGDB source is also re-checked at link time and must remain enabled, policy-reviewed, attribution-complete and explicitly `allowed`; if an operator disables it or changes its rights status, linking stops.

The selected evidence must actually verify that the exact IGDB identifier belongs to the selected canonical record. A name similarity or a matching title alone is not sufficient.

## Transactional writes

Migration: `012_external_entity_candidate_canonical_links.sql`.

A successful link transaction:

- inserts `gia.external_identifiers` using namespace `igdb.game` or `igdb.company`;
- creates approved `gia.field_evidence` for `external_identifiers.igdb.game` or `external_identifiers.igdb.company`;
- updates only the candidate's canonical resolution pointer and link verification metadata;
- inserts one `gia.external_entity_candidate_links` audit record.

The database's unique external identifier constraint and the candidate/link uniqueness constraints prevent duplicate or conflicting links. A candidate can be linked only once. Existing legacy resolution pointers without the new verification audit are not silently replaced; they require manual administrator review.

The transaction does **not** update any canonical name, description, release, credit, organization role, website, artwork or location. It also does not change the candidate's moderation status, publish it, or enable the IGDB collector.

## Protected API

All operations require the existing `GIA_REVIEW_TOKEN`, same-origin protection for mutations and no-store responses.

- `GET /api/external-entity-review?lookup=targets&kind=game&q=...`
- `GET /api/external-entity-review?lookup=targets&kind=organization_unit&q=...`
- `GET /api/external-entity-review?lookup=evidence&q=...`
- `PATCH /api/external-entity-review` with `action: "link"`, candidate ID, canonical entity ID, verification evidence ID and reviewer label.

Search endpoints return bounded results. The server independently revalidates the target kind, candidate approval status, existing target, evidence type, source policy, rights state and prior identifiers inside the transaction.

Reviewer labels remain self-declared metadata, not authenticated user identities. Full reviewer accounts and role-based permissions are separate work.

## Tests

The PostgreSQL/PostGIS smoke test covers:

- game and company searches;
- first-party/manual evidence search;
- rejection of the candidate's own IGDB secondary evidence;
- links to an existing game and organization unit;
- external identifier and field-evidence writes;
- link-audit metadata and candidate refresh preservation;
- one-time link enforcement.

The test fixture is synthetic and rolled back. It does not import provider data or alter production records.
