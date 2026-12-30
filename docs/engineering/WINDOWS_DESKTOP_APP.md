# Windows desktop application

## Download and install

The currently published Windows build is v0.1.0. The next updater-enabled bootstrap is v0.2.0 and requires the repository signing configuration described in the [Tauri updater setup](./TAURI_UPDATER_SETUP.md). Once v0.2.0 is installed, later signed releases can be installed from inside the app.

[Download GAME INDUSTRY ATLAS for Windows](https://github.com/F4ntis/game-industry-atlas/releases/latest/download/GAME-INDUSTRY-ATLAS-Setup.exe)

1. Download `GAME-INDUSTRY-ATLAS-Setup.exe` from the official repository Releases page.
2. Run the installer and follow its prompts.
3. By default, the application installs for the current Windows user and does not require administrator privileges.
4. Start **GAME INDUSTRY ATLAS** from the Windows Start menu.

For v0.1.x, updates still require running a newer installer manually. The v0.2.0 bootstrap adds a **Check for updates** control. After installing v0.2.0 once, the application checks the signed GitHub Release manifest, prompts before installing, downloads the signed update and starts the Windows installer. Windows closes the running app during installation.

The installer targets 64-bit Windows. It uses the Microsoft Edge WebView2 runtime. If that runtime is missing, the installer silently downloads and installs its bootstrapper; an internet connection is therefore required for that first-time setup. The application uses online map styles/tiles, so map rendering also needs an internet connection.

## What is included

The installer bundles the current static workspace from `site/`. Device-local records are saved in the desktop WebView storage and persist between launches on that installation:
- dashboard and all public module views;
- global search and filters across published and device-local records;
- local create, edit and delete operations for catalogue modules;
- JSON import/export backups and filtered CSV export;
- local studio/city coordinates on the interactive MapLibre map;
- the public JSON snapshot and 30-minute client-side refresh;
- a signed updater UI, enabled only in the release build after signing configuration.

The application runs as a native Windows desktop window and does not open a browser tab. It does not bundle the production Next.js server, PostgreSQL/PostGIS database or ingestion worker. Consequently, server-backed live queries, GitHub sign-in, user roles and protected moderation/publication workflows remain unavailable until the separate backend is deployed and connected. The desktop wrapper does not fake those operations.

The checked-in snapshot is an empty static fallback. When the repository database secret is configured, GitHub Actions publishes the approved public snapshot on a 30-minute schedule; the desktop app downloads it on launch and refreshes it while open. Local records are stored separately and do not enter the canonical database or public snapshot. Export a JSON backup before removing app data or reinstalling Windows.

## Reproducible desktop builds

The Windows app icon is generated from `docs/product/assets/game-industry-atlas-logo.webp`; the multi-resolution `.ico` is used for the app, installer and uninstaller icons. The desktop workflow regenerates the icon before packaging.

The Rust dependency graph is pinned in `apps/desktop/src-tauri/Cargo.lock`. The Windows pull-request workflow regenerates the lockfile before validation and checks that the committed version is synchronized. This keeps local builds, CI and GitHub Release builds aligned.

## Windows security and signing

Releases are built by the repository's Windows GitHub Actions runner. The executable is currently unsigned because the project does not configure a commercial code-signing certificate. Windows may therefore show a SmartScreen or unknown-publisher warning. Check that the installer was downloaded from the official GAME INDUSTRY ATLAS GitHub Releases page; do not install files from unofficial mirrors.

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

Build the Windows installer:

```powershell
npm run desktop:build
```

The NSIS installer is written beneath:

`apps/desktop/src-tauri/target/release/bundle/nsis/`

The desktop workspace loads the checked-in `site/` files. For changes to the public frontend to appear in the Windows app, rebuild the installer.

## Release process

The desktop application version is defined in:
- `apps/desktop/package.json`;
- `apps/desktop/src-tauri/Cargo.toml`;
- `apps/desktop/src-tauri/tauri.conf.json`.

Keep the versions in these three files aligned at `0.2.0` for the first updater-enabled bootstrap. A tag named `desktop-v<version>` starts the Windows release workflow, creates/updates the matching GitHub Release and uploads the installer with the stable asset name `GAME-INDUSTRY-ATLAS-Setup.exe`, plus the signed updater bundle and `latest.json` manifest when signing values are configured.

Pull requests build the installer on Windows and retain the generated setup executable as a workflow artifact. The release workflow requires the `TAURI_UPDATER_PUBLIC_KEY` Actions variable and the `TAURI_SIGNING_PRIVATE_KEY` Actions secret (plus the optional password secret); it fails closed if either required value is missing. See [Tauri updater setup](./TAURI_UPDATER_SETUP.md) before publishing `desktop-v0.2.0`.
