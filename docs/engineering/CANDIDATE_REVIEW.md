# Protected organization candidate review inbox

## Scope

The review inbox is the human moderation boundary for candidates discovered by the Wikidata WDQS v2 worker. It is an internal research tool, not a public directory and not a full account-management system.

Open the dashboard at `/review-inbox`. The route and its API require a server-side `GIA_REVIEW_TOKEN`. When the variable is blank or shorter than 32 characters, review endpoints remain disabled and return HTTP 503.

## Configure access

1. Generate a unique random secret of at least 32 characters. Use a password manager or a cryptographically secure secret generator.
2. Set `GIA_REVIEW_TOKEN` in the trusted Next.js server environment (or in local `.env.local` for development).
3. Serve the dashboard only over HTTPS. Never put the token in source code, the static `site/` directory, a public build argument, a URL, a screenshot or a committed environment file.
4. Open `/review-inbox`, paste the token and connect. The browser keeps it in component memory only; it is not written to local storage, cookies or persistent browser storage.
5. Disconnect when finished and rotate the server token if it may have been exposed.

The API accepts the token in an `Authorization: Bearer` header. Token comparison uses `timingSafeEqual` after checking equal byte lengths. The review POST route additionally checks the browser Origin when supplied, validates candidate IDs and decision values, limits request content and returns no-store responses.

This is a single shared operator secret. It does **not** provide individual reviewer accounts, role-based permissions, MFA, reviewer attribution or a complete audit trail. It is suitable only as a limited MVP gate on a trusted HTTPS server. Do not expose it on a public/shared computer or use the static GitHub Pages host for review operations.

## What the reviewer sees

The inbox lists source candidates with:
- canonical English label and Wikidata QID / entity URL;
- developer and/or publisher class matches;
- country and inception statements, clearly labelled as unverified Wikidata claims;
- source name, licence, redistribution status and evidence observation time;
- first/last-seen timestamps and any existing review note.

The list supports pending, approved, rejected, duplicate and all-status views, name/QID search and pagination.

## Review decisions

A pending candidate can receive exactly one moderation decision:
- **Approve review** — mark the candidate as reviewed and accepted for a later publishing step.
- **Reject** — mark the candidate as unsuitable for the atlas.
- **Mark duplicate** — mark the candidate as a duplicate research lead.

A reviewer note of up to 1,000 characters is optional. If a candidate maps to an already-existing organization, an operator may link the organization ID through the API. Decisions are one-way in this MVP: a second decision against an already-reviewed candidate returns HTTP 409. This avoids silent overwrites while there is no audit-history table.

**Approval is not publication.** The operation does not insert a legal entity, organization unit, role, office, country relation or public map location. It does not infer a website, operating status or address. A separate, transactional publishing workflow must be designed and reviewed before any candidate is promoted into canonical public records.

## API

- `GET /api/review-candidates?status=pending&q=...` — list source candidates. Supported statuses: `pending`, `approved`, `rejected`, `duplicate`, `all`. Optional `page` and `pageSize` (maximum 50).
- `POST /api/review-candidates` — save one decision. JSON fields: `candidateId`, `reviewStatus`, optional `reviewNote` and optional `resolvedOrganizationUnitId`.

Both endpoints require the bearer token. The GET and POST endpoints return `Cache-Control: no-store`. Invalid requests are rejected before database access.

## Data-quality rules

- A Wikidata result is a research lead, not proof of company identity, current operating status, role or location.
- Review the Wikidata entity and seek independent official evidence before promotion.
- Do not use a country-of-origin claim as an office location.
- Never create map points from country or inception claims.
- The worker's refresh operation must preserve reviewed decisions and reviewer notes.
- No placeholder or synthetic candidate is inserted into production data.

## Deployment boundary

The review inbox requires the Next.js server, PostgreSQL and the server-side secret. It cannot perform protected writes from a static GitHub Pages deployment. Pages remains a public, read-only snapshot interface; keep all administrative credentials and writes on the separately hosted server application.
