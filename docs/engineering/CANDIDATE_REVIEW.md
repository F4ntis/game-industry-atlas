# Candidate review and publication

## Authentication

The interactive review queue at `/review-inbox` requires an active GitHub OAuth account with the `reviewer` role. Candidate publication is a separate action and requires the `publisher` role. New GitHub accounts start in `pending` status and do not receive access until an administrator grants a role.

Configure Auth.js using `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `AUTH_SECRET` and the callback URL `/api/auth/callback/github`. See [authentication and application access](AUTHENTICATION_AND_ACCESS.md) for initial administrator bootstrap and role setup.

## Review process

The inbox lists source-backed organisation candidates staged by the Wikidata discovery worker. Candidates remain private research records and do not become public directory entities when reviewed. A reviewer can approve, reject or mark a candidate as a duplicate, add a rationale, and resolve it to an existing canonical organisation where appropriate.

Every decision records the GitHub login obtained from the server-side session. Review metadata is stored with the candidate and an append-only event row; legacy decisions retain an explicit unknown-identity label rather than guessing who performed them.

Canonical publication is deliberately separate. A publisher must use the dedicated publication workflow and the source/evidence policy is rechecked before a canonical entity can be created or linked.

## API safety

The API uses the shared server-side session and role guard. Mutating requests enforce same-origin checks, bounded JSON bodies and no-store responses. The browser does not send an actor name or shared bearer token; the server supplies the authenticated GitHub identity to the database service.

The static GitHub Pages build does not provide sign-in or database-backed moderation. Review tools require the separately hosted Next.js application and PostgreSQL.
