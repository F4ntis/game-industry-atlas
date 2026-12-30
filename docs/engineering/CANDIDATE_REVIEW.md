# Protected organization candidate review and publication

## Scope

The review inbox is the human moderation boundary for candidates discovered by the Wikidata WDQS v2 worker. It is an internal research tool, not a public directory and not a full account-management system.

Open the dashboard at \`/review-inbox\`. Review and publication endpoints require a server-side \`GIA_REVIEW_TOKEN\`. When the variable is blank or shorter than 32 characters, protected endpoints remain disabled and return HTTP 503.

## Configure access

1. Generate a unique random secret of at least 32 characters. Use a password manager or a cryptographically secure secret generator.
2. Set \`GIA_REVIEW_TOKEN\` in the trusted Next.js server environment (or in local \`.env.local\` for development).
3. Serve the dashboard only over HTTPS. Never put the token in source code, the static \`site/\` directory, a public build argument, a URL, a screenshot or a committed environment file.
4. Open \`/review-inbox\`, paste the token and connect. The browser keeps it in component memory only; it is not written to local storage, cookies or persistent browser storage.
5. Disconnect when finished and rotate the server token if it may have been exposed.

The API accepts the token in an \`Authorization: Bearer\` header. Token comparison uses \`timingSafeEqual\` after checking equal byte lengths. Review and publication POST routes check the browser Origin when supplied, validate candidate IDs, limit request content and return no-store responses.

This is a single shared operator secret. It does **not** provide individual reviewer accounts, role-based permissions, MFA, reviewer attribution or a complete operator identity trail. It is suitable only as a limited MVP gate on a trusted HTTPS server. Do not expose it on a public/shared computer or use the static GitHub Pages host for review operations.

## What the reviewer sees

The inbox lists source candidates with:
- canonical English label and Wikidata QID / entity URL;
- developer and/or publisher class matches;
- country and inception statements, clearly labelled as unverified Wikidata claims;
- source name, licence, redistribution status and evidence observation time;
- first/last-seen timestamps and any existing review note;
- source-policy state, evidence rights and whether the candidate has already been published.

The list supports pending, approved, rejected, duplicate and all-status views, name/QID search and pagination.

## Review decisions

A pending candidate can receive exactly one moderation decision:
- **Approve review** — mark the candidate as reviewed and eligible for a separate publishing action.
- **Reject** — mark the candidate as unsuitable for the atlas.
- **Mark duplicate** — mark the candidate as a duplicate research lead.

A reviewer note of up to 1,000 characters is optional. Before approving, the inbox can search the current developer/publisher directories by name. Selecting an existing record attaches its organization ID to the review decision; the separate publication step then links the Wikidata identifier and adds any missing approved roles instead of creating a duplicate. Leaving the selection empty creates a new minimal organization during publication. The decision is one-way in this MVP: a second decision against an already-reviewed candidate returns HTTP 409.

## Explicit publication step

Approval is not publication. A second, separate action is available only for candidates whose review status is \`approved\`.

The protected \`POST /api/candidate-publications\` endpoint accepts a candidate UUID. The publication operation:
- locks the candidate row and runs all changes in one database transaction;
- re-checks that the candidate is approved;
- requires an enabled source, a reviewed source policy, source redistribution status \`allowed\`, and evidence rights status \`allowed\`;
- creates a canonical organization unit with an unknown operating status and neutral \`other\` unit type, or links the Wikidata identifier to a pre-resolved existing organization;
- adds the approved developer/publisher roles, source identifier, approved field evidence and publication audit event;
- is idempotent: repeating publication for the same candidate returns the original publication result without creating a second organization.

Only the reviewed candidate label and source-class roles are promoted. The workflow deliberately does **not** copy country-of-origin, inception date, website, legal form, operating status, parent company or office/location statements from Wikidata. It creates no address or map point. A newly created organization remains minimally described until separate evidence and review support additional fields.

A source QID already attached to another entity type or another organization causes a conflict instead of silently reassigning the identifier. A generated-slug collision also blocks publication and requires an operator to resolve the existing organization first.

Publication creates a \`gia.candidate_publication_events\` audit record and a corresponding \`gia.entity_change_events\` entry. The current shared-token MVP does not identify an individual operator.

## API

- \`GET /api/review-candidates?status=pending&q=...\` — list source candidates. Supported statuses: \`pending\`, \`approved\`, \`rejected\`, \`duplicate\`, \`all\`. Optional \`page\` and \`pageSize\` (maximum 50).
- \`POST /api/review-candidates\` — save one decision. JSON fields: \`candidateId\`, \`reviewStatus\`, optional \`reviewNote\` and optional \`resolvedOrganizationUnitId\`.
- \`POST /api/candidate-publications\` — publish an approved candidate. JSON field: \`candidateId\`.

All endpoints require the bearer token. POST endpoints enforce same-origin requests when the Origin header is supplied. Responses use \`Cache-Control: no-store\`. Invalid requests are rejected before database access.

## Data-quality rules

- A Wikidata result is a research lead, not proof of company identity, current operating status, role or location.
- Review the Wikidata entity and seek independent official evidence before promotion where possible.
- Do not use a country-of-origin claim as an office location.
- Never create map points from country or inception claims.
- The worker's refresh operation must preserve reviewed decisions and notes.
- No placeholder or synthetic candidate is inserted into production data.

## Deployment boundary

The review and publication actions require the Next.js server, PostgreSQL and the server-side secret. They cannot perform protected writes from a static GitHub Pages deployment. Pages remains a public, read-only snapshot interface; keep all administrative credentials and writes on the separately hosted server application.
