# Authentication and application access

## Identity provider

The web application uses Auth.js (NextAuth v5) with GitHub OAuth. It does not collect or store application passwords. Configure a GitHub OAuth application and set its callback URL to:

`https://YOUR_HOST/api/auth/callback/github`

Required server environment variables:

- `AUTH_GITHUB_ID` — GitHub OAuth client ID.
- `AUTH_GITHUB_SECRET` — GitHub OAuth client secret.
- `AUTH_SECRET` — high-entropy Auth.js session-signing secret.
- `DATABASE_URL` — PostgreSQL connection string used to resolve accounts and roles.
- `GIA_BOOTSTRAP_ADMIN_GITHUB_IDS` — comma- or whitespace-separated numeric GitHub user IDs allowed to receive the initial administrator role.

`AUTH_TRUST_HOST` must remain false unless the deployment is behind a trusted reverse proxy that correctly sets forwarded host/protocol headers. Never place production OAuth credentials in `.env.example` or commit them to the repository.

## First administrator setup

1. Create the GitHub OAuth application and configure the callback URL above.
2. Apply all SQL migrations with `npm run db:migrate`.
3. Configure the OAuth credentials and set `GIA_BOOTSTRAP_ADMIN_GITHUB_IDS` to the numeric GitHub ID of the intended first administrator.
4. Sign in once with that GitHub account. The sign-in callback creates the account and grants the administrator role only if no active administrator exists.
5. Verify the account appears as active with the administrator role at `/access-control`.
6. Remove the bootstrap ID from the production environment and redeploy. Existing administrator role assignments remain in the database. The database guard also prevents an allowlisted identity from receiving or regaining administrator after another active administrator exists; the allowlist is an initial bootstrap mechanism, not a standing privilege.

Do not use a GitHub login string as the bootstrap key. Numeric GitHub user IDs are stable across account renames.

## Account lifecycle

A successful first OAuth sign-in creates a `pending` application account. It does not automatically grant dashboard or moderation access. An administrator must grant at least one role, which activates the account. Suspended accounts cannot use protected API routes. The dashboard redirects unauthenticated users to `/login` and pending/suspended users to `/access-pending`.

The application resolves the account's roles from PostgreSQL during Auth.js JWT callbacks. Session cookies are signed by Auth.js, use an eight-hour maximum age and are not the source of truth for role assignments. Role changes are persisted in the database and refreshed into the session on subsequent Auth.js callbacks. Bootstrap and administrator role/status changes lock the administrator role catalog row before touching user records, serializing concurrent first logins and role changes with a consistent lock order.

## Application roles

| Role | Main capabilities |
| --- | --- |
| `administrator` | Full application access, user administration and all moderation/publishing permissions |
| `submitter` | Stage newsroom, game-lineage, official-field and canonical-entity proposals |
| `reviewer` | Inspect queues and approve/reject eligible candidate, newsroom, lineage and field proposals |
| `publisher` | Publish reviewed canonical drafts, apply approved field proposals, manage game-lineage decisions, and publish/withdraw newsroom items |
| `source_manager` | Register data sources, review terms/rights and enable/disable connectors |

The roles are global to this application. Organisation-specific or project-specific scopes are not implemented. Grant only the roles needed for an operator's work. The server-side permission matrix is isolated in `apps/web/lib/api-permissions.ts`; regression tests assert every documented permission for all five roles, role unions and fail-closed handling of malformed/unknown session roles.

## Administration and audit

The `/access-control` page is visible to administrators only. It supports granting/revoking roles and suspending/reactivating accounts. Every change requires a rationale of 8–2,000 characters and is recorded with the authenticated administrator's database user ID. The event table is append-only. A user cannot revoke their own administrator role or suspend their own account; access-control operations serialize active administrator assignments and protect the final active administrator.

User records are keyed by the numeric GitHub user ID. The GitHub login, display name and HTTPS avatar are profile metadata, not identity keys. API audit labels are populated from the authenticated GitHub session; clients cannot choose the actor recorded for a moderation action.

## Protected routes and request safety

Moderation APIs call the shared server-side permission guard. Its decision logic is isolated in `apps/web/lib/api-authorization.ts` and is tested independently from Auth.js: missing identity returns 401; pending/suspended accounts return 403; mutation origin checks run only after authentication and active-account checks; permission denial returns 403. If the Auth.js/session provider throws or the session store is temporarily unavailable, the guard fails closed with a sanitized 503 `authentication_unavailable` response and `Cache-Control: no-store`; internal provider/database diagnostics are not returned to the caller. A static route scan also verifies every POST/PUT/PATCH/DELETE handler invokes the mutation guard before reading the body. Every denial is `Cache-Control: no-store`. Mutating requests are fail-closed: a supplied Origin must exactly match the request origin; when Origin is absent, Sec-Fetch-Site must explicitly be `same-origin`. Missing/contradictory Fetch Metadata and cross-origin requests are rejected. Mutation handlers also bound body sizes. Read-only public directory/profile APIs remain separate from moderation permissions.

The former shared `GIA_REVIEW_TOKEN` mechanism is no longer used by the moderation panels. Remove that variable from deployment environments after upgrading; do not keep both authorization schemes enabled.

## Operational limitations

- GitHub OAuth and PostgreSQL are required for sign-in; an unavailable database fails sign-in closed.
- The initial bootstrap administrator must be configured by a deployment operator.
- There is no password login, account self-registration approval, team scope, per-source scope or external enterprise identity provider.
- Suspending an account revokes application access without deleting its user record, role history or moderation history.
- The GitHub OAuth application, callback URL, session secret, proxy configuration and database backups must be managed as production secrets/operations outside this repository.
