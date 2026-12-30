# Windows desktop application

## Product boundary

The Windows application is a separate product from the GitHub Pages website.

- The installer is a native Tauri 2 shell.
- It does **not** package `site/`, the Pages HTML, CSS, JavaScript, service worker or `site/data/snapshot.json`.
- At startup, Tauri opens the HTTPS URL configured by `GIA_DESKTOP_APP_URL`.
- That URL must serve the `apps/web` Next.js application and its same-origin API routes.
- Directory and profile pages query PostgreSQL/PostGIS through server-side services. Authentication, roles, review and publication actions stay on the server.
- The GitHub Pages website remains static and reads its own public snapshot.

The desktop application requires a network connection and a running server. It must not silently fall back to the static website when the server is unavailable.

## Download and install

The currently published Windows release is still `desktop-v0.1.0`. The updated live-runtime installer is not a public release until the runtime host, OAuth configuration, updater keys and release CI have all been verified.

[Download the currently published Windows installer](https://github.com/F4ntis/game-industry-atlas/releases/latest/download/GAME-INDUSTRY-ATLAS-Setup.exe)

1. Download the installer from the official repository Releases page.
2. Run `GAME-INDUSTRY-ATLAS-Setup.exe`.
3. Install for the current Windows user.
4. Launch GAME INDUSTRY ATLAS from the Windows Start menu.
5. The app opens the configured server application. Sign in with GitHub and use only the roles assigned to the account.

The installer targets 64-bit Windows and uses Microsoft Edge WebView2. WebView2 setup and map styles/tiles may require internet access. The currently published installer is not signed with a commercial code-signing certificate and may show a SmartScreen warning.

## Local development

Requirements:
- Windows 10/11 x64;
- Node.js 22.18 or newer;
- Rust stable 1.92 or newer;
- Docker Desktop;
- Microsoft C++ Build Tools / Windows SDK.

Start PostgreSQL/PostGIS and apply the migrations:

```powershell
docker compose up -d database
npm ci
npm run db:migrate
npm run db:status
npm run db:test
```

For the Next.js application, place the local development secrets in `apps/web/.env.local`. For GitHub sign-in, register the callback `http://localhost:3000/api/auth/callback/github` and set `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `AUTH_SECRET` and `AUTH_TRUST_HOST=true`. The first administrator can be bootstrapped with `GIA_BOOTSTRAP_ADMIN_GITHUB_IDS`.

Start the native application:

```powershell
npm run desktop:dev
```

Tauri starts the Next.js development server at `http://localhost:3000` and opens it in the native window. Pages, API calls and GitHub OAuth therefore share one origin.

## Production build target

A release installer must have a real HTTPS runtime URL. Set the repository Actions variable `GIA_DESKTOP_APP_URL` to the canonical origin of the deployed `apps/web` application, for example `https://app.example.com/`. The URL must not be the GitHub Pages URL.

Build locally:

```powershell
$env:GIA_DESKTOP_APP_URL = "https://app.example.com/"
npm run desktop:build
```

The build script rejects HTTP URLs, localhost, credentials, query strings and fragments. The Tauri remote capability is generated with native updater permissions scoped to the exact HTTPS origin. Pull-request preview builds use a non-production URL and do not receive remote native permissions.

The NSIS setup executable is generated under:

`apps/desktop/src-tauri/target/release/bundle/nsis/`

See [Live desktop runtime deployment](./DESKTOP_LIVE_RUNTIME.md) for the Docker host, PostgreSQL, OAuth, reverse proxy and health-check setup.

## Signed in-app updates

The application uses the Tauri updater plugin. See [Tauri updater setup](./TAURI_UPDATER_SETUP.md) for key generation, repository variable/secret configuration and the signed release workflow. The private key must never be committed to the repository.

The installed app checks the GitHub Release manifest and installs only packages whose signature matches the public key embedded in that installer. The first bootstrap installer still requires manual installation; later signed updates can be installed from the app.

## What the installer contains

The binary contains the native Tauri shell, app metadata, icons, native updater code and updater trust configuration. It does not contain:
- the GitHub Pages static website;
- a copy of the public catalogue or a 30-minute snapshot;
- a PostgreSQL database;
- provider API credentials;
- the Next.js server or ingestion worker.

The server-side application and database remain separately hosted and managed.
