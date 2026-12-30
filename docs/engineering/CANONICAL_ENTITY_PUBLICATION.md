# Canonical creation and publication from external research candidates

## Scope and separation of decisions

The protected dashboard at `/canonical-publication` handles unmatched, human-approved IGDB research candidates. It creates a draft for a new canonical game or organization unit, but does not create the canonical database record when the draft is submitted or approved.

The workflow has three separate decisions:

1. **Submission:** an operator writes the canonical values manually, supplies an eligible first-party/manual evidence record for every populated field, and submits the draft.
2. **Independent review:** a different self-declared reviewer label approves or rejects the proposed values after the server re-checks every field's evidence and current source policy.
3. **Publication:** a separate publisher label explicitly publishes an approved draft. Only this operation creates the canonical record and records the external identifier and provenance.

The submitter, reviewer and publisher labels are self-declared display labels, not authenticated user identities. This feature prevents the same label from approving its own submission or publishing a record it submitted/reviewed, but does not replace account authentication or role-based access control. The shared `GIA_REVIEW_TOKEN` still protects all operations.

## Candidate eligibility

A candidate can be submitted only when:

- its entity kind is `game` or `organization_unit`;
- the IGDB candidate was explicitly approved for internal research;
- it has no existing canonical game/company resolution or previous canonical link;
- the candidate's IGDB source is still `community`, enabled, explicitly `allowed`, policy-reviewed, and has any required attribution;
- its own candidate evidence record has rights status `allowed`.

A candidate already linked to a canonical entity is excluded from the creation queue. The service re-checks these conditions within the transaction; hiding a row in the UI is not treated as an authorization control.

## Field-level evidence

The submitter writes the values into an allowlisted draft schema. Candidate values, website suggestions, platform lists, genre labels and release dates from IGDB are not pre-filled or copied into the draft.

Supported game fields:

- canonical title (required);
- game type and development status (optional);
- first announced date with explicit date precision (optional pair);
- description and official website (optional).

Supported organization fields:

- display name (required);
- developer and/or publisher role (at least one required);
- unit type and operating status (optional);
- founded/closed dates (optional);
- website and description (optional).

Each populated field must have a separate evidence mapping to an evidence record with an eligible type (`official_api`, `official_page`, `regulatory_filing` or `manual_review`), rights status `allowed`, source category `official_api`, `official_website`, `public_register` or `manual`, enabled source, reviewed policy, allowed redistribution and any required attribution. An IGDB `reputable_secondary` record is never eligible for field evidence.

The backend independently validates field names, types, lengths, dates, HTTPS URLs, enums, the required field-evidence map and the current source policy at submission, review and publication. Unknown fields are rejected rather than silently copied. If a date is supplied, its precision is mandatory.

## Lifecycle and persistence

Migration: `013_external_entity_candidate_canonical_publication.sql`.

- `gia.external_entity_candidate_drafts`: one current draft per external candidate, with pending-review, approved, rejected or published status.
- `gia.external_entity_candidate_draft_field_evidence`: the per-field evidence mapping.
- `gia.external_entity_candidate_draft_events`: append-only submission, resubmission, review and publication events.
- `gia.external_entity_candidate_publications`: publication audit tying the original candidate and draft to the newly created canonical entity, IGDB external identifier and title/name field evidence.

Rejected drafts may be edited and resubmitted. An active, approved or published draft cannot be silently replaced. Approval does not create a canonical record. Publishing rechecks all constraints in the transaction, rejects duplicate canonical names and external identifiers, creates the entity with only the explicitly submitted fields, creates approved field provenance for each populated value, adds organization roles where applicable, registers `igdb.game` or `igdb.company`, links the candidate to its new canonical record and writes publication/entity-change audit events.

Safe defaults are used for unprovided classifications (`other` for game/unit type, `unknown` for statuses). Unsubmitted dates, websites, descriptions, credits, genres, platforms, releases, locations and artwork are not inferred from IGDB and are not created.

Publication is idempotent: a retry returns the existing publication audit result and does not create a second canonical entity.

## Protected API

Every request requires the existing `GIA_REVIEW_TOKEN`. Mutations are same-origin only, request bodies are bounded and responses use `Cache-Control: no-store`.

- `GET /api/external-entity-publication?lookup=candidates&kind=game|organization_unit|all`
- `GET /api/external-entity-publication?lookup=evidence&q=...`
- `GET /api/external-entity-publication?status=pending_review|approved|rejected|published|all`
- `POST /api/external-entity-publication` submits a field-verified draft.
- `PATCH /api/external-entity-publication` with `action: "review"` approves/rejects a draft.
- `PATCH /api/external-entity-publication` with `action: "publish"` creates the canonical record.

## Verification

The PostgreSQL/PostGIS smoke suite uses synthetic candidates and evidence, then rolls the entire transaction back. It covers:

- migration application, checksum verification and idempotency;
- eligible candidate and evidence search;
- rejection of a submission with missing field mappings;
- rejection of IGDB's own secondary candidate evidence;
- complete game and organization draft creation;
- rejection when submitter and reviewer labels match;
- approval by a separate reviewer;
- rejection when reviewer and publisher labels match;
- separate publication of the game and organization;
- canonical fields, field evidence, organization roles, external IDs and publication audit;
- idempotent publication and removal of published candidates from the unmatched queue.

Synthetic CI evidence and entity records are never committed to the database.
