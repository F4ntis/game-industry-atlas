# GAME INDUSTRY ATLAS 1.0.0 — production release checklist

This document separates repository code completion from production activation. A green build does not mean that public source data, the server-backed API or signed Windows updates are already running.

## Prepared in the 1.0.0 codebase

- [x] Root, web, worker, database and Windows desktop package versions aligned at `1.0.0`.
- [x] Static GitHub Pages website with a black/white/red visual system, larger type, controls and navigation icons.
- [x] Device-local create, edit, delete, search, filters, sorting, CSV export and JSON import/export on the static website.
- [x] Windows Tauri shell configured to open the separate HTTPS Next.js server application; desktop mutations use the shared PostgreSQL database and assigned account roles.
- [x] Original project logo used for the Windows app, installer and uninstaller icon generation.
- [x] Versioned, static public snapshot exporter with publication-rights checks, atomic replacement and truncation metadata.
- [x] Scheduled public snapshot workflow configured for every 30 minutes; the static website checks the snapshot every 30 minutes while visible. This schedule does not control desktop queries.
- [x] Tauri signed-updater integration, app UI and release build path.
- [x] Web, PostgreSQL/PostGIS, static-site, documentation and Windows build workflows defined in CI.

## Required repository settings before public data publication

In **Settings → Secrets and variables → Actions**, configure:

| Name | Type | Purpose |
| --- | --- | --- |
| `GIA_DATABASE_URL` | Repository secret | TLS-enabled connection string for the production PostgreSQL/PostGIS database. Used by the snapshot publisher and discovery workflows. |

After adding it:

1. Apply all database migrations with `npm run db:migrate` and verify `npm run db:status`.
2. Run the scheduled workflow **Refresh approved public data snapshot** manually.
3. Confirm its export and Pages deployment jobs both succeed.
4. Confirm the deployed JSON reports `mode: "static-published"`, a recent `generatedAt`, non-zero record counts where approved data exists, and expected `truncated` flags.
5. Check the public map, directories, source registry and generated timestamp in the browser.

The checked-in fallback is deliberately `static-preview`. Without this secret, the scheduled publisher skips and the last deployed snapshot is retained; no public records are fabricated.

## Required source and discovery configuration

- [ ] Register each external source in the database with its actual terms, access model, retention mode and redistribution policy.
- [ ] Complete human review of source rights and attribution. A connector must not be enabled until the policy is approved and required attribution text is present.
- [ ] Add `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET` as Actions secrets before enabling IGDB discovery. Keep the workflow in preview/stage mode until the source policy preflight is eligible.
- [ ] Run Wikidata and official-site preview/stage workflows only after reviewing their source policy and verifying the staged candidates.
- [ ] Review candidate evidence and publish canonical fields through the protected review workflow. Discovery candidates are never published directly by the static snapshot exporter.

## Required server-backed application deployment

GitHub Pages remains static and cannot host the Next.js API, PostgreSQL, authentication or worker process. The Windows application now points at the separate Next.js server runtime; the server and database must be deployed before desktop login, shared writes, protected review or live queries can work.

The production web host needs:
- Node.js 22.18 or newer and the repository's Next.js application.
- `DATABASE_URL` pointing to the production PostgreSQL/PostGIS database.
- `AUTH_SECRET` for Auth.js session/token signing.
- `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET` for a GitHub OAuth application.
- `AUTH_TRUST_HOST=true` only when deployed behind a trusted reverse proxy.
- `GIA_BOOTSTRAP_ADMIN_GITHUB_IDS` containing the numeric GitHub user ID of the initial administrator.
- A GitHub OAuth callback URL of `https://YOUR_HOST/api/auth/callback/github`.

After deployment, verify login, pending-account behaviour, role assignment, source governance, review inbox, field proposals, official page review, canonical publication, lineage review, newsroom review and all protected API routes. Do not expose the database directly to a browser.

The worker needs a persistent process or scheduled runner, the same database, its approved source credentials and monitoring. Keep its credentials server-side. Configure regular database backups, restore tests, logs and alerting before relying on scheduled ingestion.

## Required desktop runtime variable

In **Settings → Secrets and variables → Actions → Variables**, set `GIA_DESKTOP_APP_URL` to the canonical public HTTPS origin of the deployed Next.js application. The Windows release workflow rejects a missing, non-HTTPS, localhost or preview URL. Never point it at the GitHub Pages site.

## Required desktop runtime variable

In **Settings → Secrets and variables → Actions → Variables**, set `GIA_DESKTOP_APP_URL` to the canonical public HTTPS origin of the deployed Next.js application. The Windows release workflow rejects a missing, non-HTTPS, localhost or preview URL. Never point it at the GitHub Pages site.

## Required signed Windows 1.0.0 bootstrap

The installer currently published in GitHub Releases is **0.1.0**. That version does not contain the updater. Install the first updater-enabled **1.0.0** setup once; subsequent signed releases can then be checked, downloaded, signature-verified and installed from inside the Windows application.

Before publishing tag `desktop-v1.0.0`, generate and securely back up a Tauri updater signing key pair as described in [TAURI_UPDATER_SETUP.md](./TAURI_UPDATER_SETUP.md). Configure:

| Name | Type | Purpose |
| --- | --- | --- |
| `TAURI_UPDATER_PUBLIC_KEY` | Repository variable | Public verification key embedded in the app. |
| `TAURI_SIGNING_PRIVATE_KEY` | Repository secret | Private key used to sign update bundles. |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Repository secret | Optional password if the key was generated with one. |

Then:

1. Verify the Windows build job succeeds for the 1.0.0 source.
2. Push the `desktop-v1.0.0` tag only after the signing configuration is present.
3. Verify the release contains the setup executable, signed updater bundle and `latest.json`.
4. Install 1.0.0 manually once on a clean Windows profile.
5. Publish a subsequent test release and confirm in-app check, user confirmation, signature verification, download and install.
6. Confirm an invalidly signed update is rejected.

The normal installer is not signed with a commercial Windows code-signing certificate. The updater signature protects update package integrity but does not remove Windows SmartScreen's unknown-publisher warning.

## Final release gate

Do not call the project fully production-ready until all of these are true:

- [ ] Public snapshot publishing runs successfully with real, approved records and refreshes on its 30-minute schedule.
- [ ] The separate web backend, authentication and worker are deployed and verified.
- [ ] At least one real source has passed its rights review and its discovery pipeline is operational.
- [ ] The 1.0.0 Windows installer is built with its original-logo icon and published with signed update metadata.
- [ ] A later update has been installed from inside the Windows application.
- [ ] Backup/restore, access control, monitoring and the documented manual review process have been exercised.

Local catalogue entries and JSON backup/restore apply only to the static GitHub Pages workspace. The Windows desktop app uses authenticated server operations and stores canonical changes in PostgreSQL; data is shared according to assigned roles and server authorization.
