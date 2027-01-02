# Windows desktop application

## Product boundary

The currently published Windows release is a dedicated Tauri desktop product with its own desktop-first interface in `apps/desktop/ui/`. A separate native Rust client is being developed under `apps/desktop/native-rust/`; it is rendered with eframe/egui rather than a WebView. Neither application is a wrapper around the GitHub Pages website or packages the `site/` snapshot. The Tauri release remains available until the native client passes feature-parity and Windows acceptance checks.

The desktop client reads current published catalogue information and price data through the separately deployed GIA backend. The backend owns PostgreSQL/PostGIS access, provider credentials, evidence checks and caching. The desktop application does not bundle a database, worker, backend runtime or private API keys.

GitHub Pages remains a separate static website. Its public snapshot and static refresh workflow do not power the desktop application.

## Download and install

The official Windows installer is published as a GitHub Release asset:

[Download GAME INDUSTRY ATLAS for Windows](https://github.com/F4ntis/game-industry-atlas/releases/latest/download/GAME-INDUSTRY-ATLAS-Setup.exe)

1. Download `GAME-INDUSTRY-ATLAS-Setup.exe` from the official repository Releases page.
2. Run the installer and follow its prompts.
3. By default, the application installs for the current Windows user and does not require administrator privileges.
4. Start **GAME INDUSTRY ATLAS** from the Windows Start menu.
5. Open **Connection settings** and enter the HTTPS base URL of the deployed GIA backend.

To update the application, download and run the installer from the latest release again. The desktop release line is not configured for automatic in-app updates.

The installer targets 64-bit Windows. Application, installer and uninstaller icons are generated from `apps/desktop/ui/app-icon.svg` by the pinned Tauri CLI before builds and tests. The 0.4.1 installer hook creates a desktop shortcut on a fresh install and on the first upgrade from versions before 0.4.1; later updates preserve a user's choice to remove it. It uses the Microsoft Edge WebView2 runtime. If that runtime is missing, the installer silently downloads and installs its bootstrapper; an internet connection is therefore required for that first-time setup.

## Current desktop features

- Dedicated overview and system-connection status.
- Live games, developer and publisher catalogue search through the desktop API, with pagination and filters for development status, platform and country.
- Clickable game and organisation profiles with evidence-filtered descriptions, releases, genres, credits, locations, relationships and source links.
- Platform filters are populated from active `gia.platforms` reference records rather than a hard-coded list.
- Price lookup for games with evidence-reviewed Steam app identifiers.
- Read-only SEC EDGAR Financial data view in the upcoming Tauri 0.4.1 source build and the native Rust prototype, with exact-ticker lookup and official filing links. The already published Tauri 0.4.0 installer does not include it.
- Official-retail prices only; keyshop values are excluded.
- Backend address settings stored locally on the device.
- API requests block HTTP redirects and enforce a 2 MiB response limit while streaming; malformed JSON and invalid UTF-8 are rejected rather than rendered as empty results.
- Catalogue, profile, price, SEC and overview requests are aborted when superseded or when their view is invalidated; changing the backend origin cancels every in-flight request and clears data cached from the previous backend. The independent 12-second timeout remains active.
- Closing a profile also aborts its pending request, preventing a late response from reopening the dismissed panel.
- Provider credentials remain on the server and are not shipped in the installer.

The standard GG.deals API supplies an aggregated lowest official-retail price rather than store-by-store rows. The app must not label the returned figure as a separate Steam, GOG or Epic price. See [GG.deals price integration](GG_DEALS_PRICING.md).

## Backend deployment requirements

Deploy the Next.js application and PostgreSQL/PostGIS database separately. Configure the backend environment, including `DATABASE_URL`, `GG_DEALS_API_KEY` and (for SEC EDGAR research) `SEC_EDGAR_USER_AGENT` with a monitored contact email. Never add the GG.deals key to the desktop settings, client code, Pages workflow or static-site snapshot.

The desktop API endpoints are:

- `GET /api/desktop/health`
- `GET /api/desktop/catalogue?kind=games|developers|publishers` — bounded pagination plus query/status/platform/country filters.
- `GET /api/desktop/profile?kind=games|developers|publishers&id=<slug-or-uuid>` — public evidence-filtered profiles.
- `GET /api/desktop/platforms` — active platform reference list for catalogue filters.
- `GET /api/desktop/prices?gameIds=<uuid,...>&region=pl`
- `GET /api/desktop/sec-financials?ticker=EA` — read-only SEC EDGAR annual facts for the Tauri 0.4.1 client and native Rust prototype; backend User-Agent configuration required, no API key.

Tauri origins are allowlisted by default. For a custom origin, add it to `DESKTOP_ALLOWED_ORIGINS` on the backend. The API exposes only read-only public catalogue and price operations; protected review and publication remain server-side.

Price lookup requires a reviewed `steam.app` identifier and approved evidence. Games without a reviewed mapping correctly show no price result. The application must not invent or guess identifiers.

## Developer setup

Requirements:
- Windows 10/11, 64-bit;
- Node.js 22.18 or newer;
- Rust stable (1.92 or newer);
- Microsoft C++ Build Tools / Windows SDK.

From the repository root:

```powershell
npm ci
npm run desktop:dev
```

Run the desktop client tests:

```powershell
npm run desktop:test
```

Build the Windows installer:

```powershell
npm run desktop:build
```

The NSIS installer is written beneath:

`apps/desktop/src-tauri/target/release/bundle/nsis/`

The Windows GitHub Actions job also runs `scripts/validate_windows_artifacts.ps1` after building both applications. It checks the native executable's x64 PE32+ header, embedded icon resource types and version metadata, and checks that exactly one supported x64 NSIS setup executable was produced. It records file sizes and SHA-256 hashes in `apps/desktop/native-rust/target/release/windows-build-manifest.json`; the manifest is retained alongside the executable and installer in the CI artifact. This is a static artifact check, not a substitute for clean-install, upgrade, uninstall or on-device icon acceptance.

The desktop client can point to a local backend at `http://localhost:3000` during development. Public deployments must use HTTPS.

## Windows security and signing

Releases are built by the repository's Windows GitHub Actions runner. The executable is currently unsigned because the project does not configure a commercial code-signing certificate. Windows may therefore show a SmartScreen or unknown-publisher warning. Check that the installer was downloaded from the official GAME INDUSTRY ATLAS GitHub Releases page; do not install files from unofficial mirrors.

## Release process

The desktop application version is defined in:
- `apps/desktop/package.json`;
- `apps/desktop/src-tauri/Cargo.toml`;
- `apps/desktop/src-tauri/tauri.conf.json`;
- `apps/desktop/ui/index.html` (displayed version).

Keep the package, Cargo, Tauri and displayed UI versions aligned. The repository validator checks this consistency. A tag named `desktop-v<version>` starts the Windows release workflow, creates/updates the matching GitHub Release and uploads the installer with the stable asset name `GAME-INDUSTRY-ATLAS-Setup.exe`.

Pull requests build the installer on Windows and retain the generated setup executable as a workflow artifact. The release workflow is separate from GitHub Pages deployment.
