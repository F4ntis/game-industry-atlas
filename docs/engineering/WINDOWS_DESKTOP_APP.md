# Windows desktop application

## Download and install

The official Windows installer is published as a GitHub Release asset:

[Download GAME INDUSTRY ATLAS for Windows](https://github.com/F4ntis/game-industry-atlas/releases/latest/download/GAME-INDUSTRY-ATLAS-Setup.exe)

1. Download `GAME-INDUSTRY-ATLAS-Setup.exe` from the official repository Releases page.
2. Run the installer and follow its prompts.
3. By default, the application installs for the current Windows user and does not require administrator privileges.
4. Start **GAME INDUSTRY ATLAS** from the Windows Start menu.

To update the application, download and run the installer from the latest release again. The initial release is not configured for automatic in-app updates.

The installer targets 64-bit Windows. It uses the Microsoft Edge WebView2 runtime. If that runtime is missing, the installer silently downloads and installs its bootstrapper; an internet connection is therefore required for that first-time setup. The application uses online map styles/tiles, so map rendering also needs an internet connection.

## What is included

The installer bundles the current static workspace from `site/`. Device-local records are saved in the desktop WebView storage and persist between launches on that installation:
- dashboard and all public module views;
- global search and filters across published and device-local records;
- local create, edit and delete operations for catalogue modules;
- JSON import/export backups and filtered CSV export;
- local studio/city coordinates on the interactive MapLibre map;
- the public JSON snapshot.

The application runs as a native Windows desktop window and does not open a browser tab. It does not bundle the production Next.js server, PostgreSQL/PostGIS database or ingestion worker. Consequently, server-backed live queries, GitHub sign-in, user roles and protected moderation/publication workflows remain unavailable until the separate backend is deployed and connected. The desktop wrapper does not fake those operations.

The public snapshot contains empty catalogue arrays by design. The app can still be used as a personal workspace by adding records locally. Those entries are not shared across devices and do not enter the canonical database or public snapshot. Export a JSON backup before removing app data or reinstalling Windows. Studios, games, locations and other public facts must not be invented or presented as verified.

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

Keep these versions aligned at `0.1.1`. A tag named `desktop-v<version>` starts the Windows release workflow, creates/updates the matching GitHub Release and uploads the installer with the stable asset name `GAME-INDUSTRY-ATLAS-Setup.exe`.

Pull requests build the installer on Windows and retain the generated setup executable as a workflow artifact. The release workflow is separate from GitHub Pages deployment.
