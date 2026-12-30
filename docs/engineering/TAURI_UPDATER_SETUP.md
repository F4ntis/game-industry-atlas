# Signed in-app updates for Windows

## How the update flow works

The native Tauri shell uses the Tauri v2 updater plugin and the GitHub Release manifest:

`https://github.com/F4ntis/game-industry-atlas/releases/latest/download/latest.json`

Inside the installed application, **Check for updates** asks that manifest for a newer Windows build. When an update is available, the app shows its version and release notes, asks for confirmation, downloads the signed update package and starts the Windows installer.

The updater verifies the package signature against the public key embedded in the application. Unsigned or incorrectly signed packages are rejected. The signing private key must never be committed to this repository.

The Windows app opens the separate Next.js server runtime at `GIA_DESKTOP_APP_URL`. Its updater permissions are allowed only for that exact HTTPS origin. See [Live desktop runtime deployment](./DESKTOP_LIVE_RUNTIME.md).

## One-time key setup

From the repository root, generate one updater key pair:

```powershell
cd apps/desktop
npm run tauri -- signer generate -w "$env:USERPROFILE\.tauri\game-industry-atlas.key"
```

The command creates a private key and its matching `.pub` public-key file. Keep the private key outside the repository and store a secure backup. Never paste the private key into an issue, pull request, source file, workflow YAML, log or chat.

## GitHub configuration

In **GitHub → Settings → Secrets and variables → Actions**, configure:

| Name | Type | Value |
| --- | --- | --- |
| `GIA_DESKTOP_APP_URL` | Repository variable | Canonical HTTPS origin of the hosted `apps/web` runtime. It must not be the GitHub Pages URL. |
| `TAURI_UPDATER_PUBLIC_KEY` | Repository variable | Full contents of `game-industry-atlas.key.pub`. |
| `TAURI_SIGNING_PRIVATE_KEY` | Repository secret | Full contents of the private key file. |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Repository secret | Key password, only if one was set. |

The desktop release workflow rejects a missing runtime URL and refuses to publish updater artifacts when the signing values are missing. The first live-runtime release requires a manual installation; later signed releases can be checked and installed from the app.

Do not rotate or regenerate the key casually. Already-installed clients trust the public key embedded in their build.

## Build behaviour

- Local development uses `http://localhost:3000` and starts the Next.js workspace from the Tauri `beforeDevCommand`.
- Pull-request builds use `https://preview.invalid/` for compile-time verification and have no remote native permissions. The preview installer is not a user-facing build.
- Release builds require `GIA_DESKTOP_APP_URL`, configure Tauri remote permissions for that origin, then enable updater artifacts with the public key and signing secret.
- The updater config and JavaScript bundle are served from `apps/web/public/desktop/`, not from the GitHub Pages site.
