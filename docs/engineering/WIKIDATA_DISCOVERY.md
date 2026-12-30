# Wikidata organization discovery

## Purpose

The first automated source connector discovers candidates for video game developers and publishers from Wikidata. It stages normalized metadata in the gia.source_import_candidates table for later review.

The connector never creates canonical records during discovery. After a separate human review, an operator may explicitly publish an approved candidate through the protected dashboard. Publication creates or links a minimal organization and adds only reviewed name/role data; it does not create legal entities, office locations or public map points. A Wikidata result is a research lead, not proof that a company is active, independent, correctly classified or located where a data statement suggests.

## Provider and scope

- Query endpoint: https://query-next.wikidata.org/sparql (Wikidata Query Service v2).
- Query method: POST with application/x-www-form-urlencoded.
- Response: SPARQL Results JSON.
- Developer class: Q210167 (video game developer).
- Publisher class: Q1137109 (video game publisher).
- Label language: English.
- Optional properties: country of origin (P17), country ISO alpha-2 (P297) and inception date (P571).

The first version deliberately queries direct instance of (P31) matches for those two classes. It does not infer a role from a text description, company name or game-credit relationship. Organizations can appear in both classes; the normalizer groups rows by QID and merges their roles.

Wikidata structured data is published under CC0 1.0. That licence does not guarantee factual accuracy, completeness or current operating status. Preserve QIDs and canonical entity URLs, and independently review important claims before public publication.

## Request and pagination policy

The worker:
- uses a project-identifying User-Agent and the public repository URL as contact information;
- defaults to 100 results per page and permits 1–500;
- uses QID-based keyset pagination (STR(?item)) instead of OFFSET;
- waits 12 seconds between pages;
- times out a request after 45 seconds;
- retries network errors, HTTP 429 and server errors at most twice, respecting a bounded Retry-After value;
- permits at most 10 pages in one invocation;
- takes a PostgreSQL advisory lock in stage mode to prevent concurrent discovery runs;
- records a checkpoint and ingestion-run counters.

The source registry's rate_limit_per_minute = 5 is a conservative **project-side policy**, not a claim about a provider-guaranteed quota. Keep the request pacing conservative and re-check provider guidance before increasing the rate or scheduling more frequent runs.

## Candidate normalization

Each candidate contains:
- source QID and canonical Wikidata entity URL;
- English canonical label;
- one or both normalized roles: developer and publisher;
- optional country code/name and inception date;
- matched Wikidata class IDs;
- a SHA-256 hash of the deterministic normalized candidate record.

Duplicate rows for the same QID are merged. Unsupported classes, malformed QIDs, missing labels and invalid dates are ignored. Raw SPARQL response payloads are not stored. Candidate JSON is capped at 8 KiB.

## Review and publication boundary

The 003_source_import_candidates.sql migration creates:
- a source/evidence uniqueness key for Wikidata identifiers;
- the gia.source_import_candidates review inbox;
- the wikidata-wdqs-v2 source registry entry with CC0 1.0 metadata.

Every staged candidate has a gia.evidence_records row and is initially pending. Refreshing a pending candidate updates its normalized source data. Refreshing an approved, rejected or duplicate candidate updates its last-seen timestamp and evidence link but preserves the review status, reviewer note, resolved organization unit and reviewed field values.

The worker never approves or publishes a candidate. The existing public organization and map APIs do not query the candidate table. The Next.js dashboard provides a token-protected review inbox at `/review-inbox`. An operator can search existing organizations before approving a candidate, then explicitly publish it in a separate transaction. The publication operation re-checks the source/evidence rights policy, creates or links a minimal organization, adds the reviewed role(s), stores the external QID and writes an audit event. It deliberately omits unverified country, inception date, website, legal entity and location claims.

## Automated discovery schedule

The repository includes `.github/workflows/wikidata-discovery.yml`:
- it runs daily at 03:15 UTC after the workflow is present on the default branch;
- it can also be started manually with a page size of 1–500 entities and a maximum of 1–10 pages;
- it requires the repository Actions secret `GIA_DATABASE_URL`, containing the PostgreSQL connection string;
- it checks that the database migrations needed by the candidate worker are applied and that the Wikidata source is enabled, policy-reviewed and explicitly allowed for redistribution;
- when the secret, schema or source policy is not ready, the run skips staging without making database writes;
- it never applies production migrations and never publishes candidates as canonical organizations.

Configure `GIA_DATABASE_URL` only after a production PostgreSQL database has been provisioned and secured. The secret must not be a public browser variable. Apply schema migrations through the normal deployment process before enabling this scheduled workflow. Candidate records created by the job remain pending and require manual review and explicit publication in the protected Next.js application.

## Run locally

Requirements: Node.js 22.18+, dependencies installed, and a migrated PostgreSQL 18 / PostGIS 3.7 database for stage mode.

Preview does not connect to PostgreSQL and performs no database writes:

    npm ci
    npm run wikidata:preview -- --limit 100 --pages 1

Stage candidates in the database:

    cp .env.example .env.local
    docker compose up -d database
    npm run db:migrate
    # Load DATABASE_URL from your local environment before invoking stage mode.
    npm run wikidata:stage -- --limit 100 --pages 2

The command reads DATABASE_URL from the process environment. It does not read .env.local by itself. Use a local environment loader or export the variable in your shell; never commit credentials.

Options:
- --limit N: SPARQL results per page, 1–500 (default 100).
- --pages N: pages per run, 1–10 (preview defaults to 1, stage defaults to 2).
- --after Q123: explicitly resume after a QID; otherwise stage mode resumes from the database checkpoint.
- --help: command usage.

Useful checks:

    npm run wikidata:test
    npm run typecheck
    npm run db:test

## Ingestion state

A stage run writes a gia.data_ingestion_runs record with:
- source and connector key;
- initial or incremental run kind;
- cursor before/after;
- pages read and records seen/created/updated/skipped;
- safe error code/message and finish time.

The source checkpoint stores the last successful/partial cursor, last attempt/success times, failure count and next scheduled timestamp. A successful manual run records a suggested next schedule one day later; no scheduler is installed in this milestone, so no automatic daily job is running.

## Limitations and next work

- Wikidata's classifications and country statements can be missing, stale or incorrect.
- The first query uses English labels only and direct class membership only.
- It does not import games, releases, country reference tables or office locations.
- It does not deduplicate across different source QIDs or legal entities.
- The dashboard review inbox requires an active GitHub OAuth account with the `reviewer` role. Reviewer identity is supplied from the server session and stored in candidate metadata plus append-only review history. Canonical publication remains a separate `publisher` action.
- Review approval is not publication. Approved candidates can be published only through the separate protected action after source/evidence rights checks.
- Any additional source must have its terms, rights, retention and rate policy reviewed independently.


## Reproducible workspace dependencies

The worker is an npm workspace. Its exact workspace dependencies and symlink entry are recorded in the root `package-lock.json`. Use `npm ci` in CI and clean local setups. When changing a workspace manifest, regenerate the lockfile with:

    npm install --package-lock-only --ignore-scripts --no-audit --no-fund

Commit the matching lockfile update with the manifest change. The repository CI checks the installed workspace against that lockfile before typechecking and tests.
