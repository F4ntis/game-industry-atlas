# Live desktop runtime and production deployment

## Architecture

The Windows application has its own delivery path from the public website:

```text
Windows Tauri installer
        |
        | opens GIA_DESKTOP_APP_URL over HTTPS
        v
apps/web — Next.js server application + Auth.js + API routes
        |
        | parameterized server-side queries and transactions
        v
PostgreSQL 18 + PostGIS 3.7

site/ — static GitHub Pages website — reads only site/data/snapshot.json
```

The desktop installer never uses the Pages bundle or its snapshot. The website has no direct database connection and its 30-minute publishing schedule does not affect the desktop app.

The Next.js server is the trusted boundary for authentication, authorization, database access and all protected mutations. Tauri loads that application from one HTTPS origin, so the existing Auth.js cookie and same-origin mutation checks apply without cross-origin API credentials.

## Production prerequisites

Provision:
- a Linux host with Docker Engine and Docker Compose;
- a public DNS name for the application;
- a TLS reverse proxy in front of the Next.js container;
- persistent storage for PostgreSQL/PostGIS and a tested backup/restore process;
- a GitHub OAuth application;
- the numeric GitHub user ID of the initial administrator;
- a secure location for database, OAuth and Auth.js secrets.

Register the GitHub OAuth callback as:

`https://YOUR_APP_HOST/api/auth/callback/github`

Do not use the GitHub Pages hostname as the desktop runtime URL.

## Environment file

Create `.env.production` in the repository root on the server. Keep it outside version control and restrict access to it.

```dotenv
GIA_DB_PASSWORD=replace-with-a-long-random-hex-secret
AUTH_GITHUB_ID=
AUTH_GITHUB_SECRET=
AUTH_SECRET=
GIA_BOOTSTRAP_ADMIN_GITHUB_IDS=
GIA_WEB_PORT=3000
NEXT_PUBLIC_MAP_STYLE_URL=https://tiles.openfreemap.org/styles/dark
```

Use a long random hexadecimal value for `GIA_DB_PASSWORD` so it can safely be placed in the PostgreSQL connection URI. Generate a separate strong random value for `AUTH_SECRET`. Do not reuse the local development defaults from `.env.example`.

`GIA_BOOTSTRAP_ADMIN_GITHUB_IDS` accepts comma-separated numeric GitHub user IDs. After the first administrator has been created and verified, remove the bootstrap ID from the environment and restart the app.

## Build and start the backend

From the repository root on the server:

```bash
docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
docker compose --env-file .env.production -f docker-compose.production.yml logs -f web
```

The web container waits for PostgreSQL health, applies the checked-in checksum-tracked SQL migrations, then starts the Next.js standalone server on port 3000. The database port is not published to the public host. The web service binds to loopback so a TLS reverse proxy can forward traffic to `127.0.0.1:3000`.

Verify:

```bash
curl --fail https://YOUR_APP_HOST/api/health
```

A ready deployment must return `status: "ok"` and `database.status: "connected"`. An HTTP success with `database.status: "not_configured"` is not a ready desktop backend.

Configure the reverse proxy to preserve the original `Host` and HTTPS forwarding headers. `AUTH_TRUST_HOST=true` is enabled in the production Compose definition for this trusted-proxy topology. Do not expose the container directly to untrusted networks.

## Connect the Windows application

In **GitHub → Settings → Secrets and variables → Actions → Variables**, set:

| Variable | Value |
| --- | --- |
| `GIA_DESKTOP_APP_URL` | Canonical HTTPS origin of the deployed Next.js application, e.g. `https://YOUR_APP_HOST/` |
| `TAURI_UPDATER_PUBLIC_KEY` | Public half of the Tauri updater key pair |

Set the updater private key separately as a GitHub Actions secret; see [TAURI_UPDATER_SETUP.md](./TAURI_UPDATER_SETUP.md).

The release workflow rejects a missing or non-HTTPS `GIA_DESKTOP_APP_URL`. It also limits remote native updater permissions to that exact origin. Never set it to `https://f4ntis.github.io/game-industry-atlas/`.

## Live data behaviour

The Next.js dashboard pages are request-rendered and query the database on the server. Map and interactive clients call same-origin API routes. The runtime status in the application header polls `/api/health` every 30 seconds while the app is visible; that status indicator is diagnostic, not a data cache.

The database starts empty unless approved data is imported. A connected database does not imply live provider ingestion. IGDB, Wikidata and official-site discovery currently stage research candidates for review; source terms, API credentials, operator scheduling and approvals must be configured separately. Do not publish unreviewed candidates or display synthetic sample values as verified facts.

The public GitHub Pages site continues to use its separate static snapshot and refresh workflow. Changing the website snapshot does not refresh or modify the desktop database.

## Backup, restore and operations

The Compose file uses a named persistent PostgreSQL volume. A persistent volume is not a backup. Before opening the service to users:
- schedule encrypted database backups outside the host;
- test a restore to a fresh PostgreSQL/PostGIS instance;
- monitor disk space, container health, application errors and database connectivity;
- restrict access to the Docker socket, environment file and backup storage;
- document an incident and recovery procedure.

A worker container is intentionally not declared as an always-on service yet: the current discovery connectors are command-oriented and require provider-specific policy/credential setup and an operational scheduler. Do not start an unconfigured worker or assume the 30-minute Pages snapshot schedule performs source ingestion.
