# Signed in-app updates for Windows

## How the update flow works

The Windows app uses the Tauri v2 updater plugin and the static release manifest:

`https://github.com/F4ntis/game-industry-atlas/releases/latest/download/latest.json`

Inside the installed application, **Check for updates** asks that manifest for a newer Windows build. When an update is available, the app shows its version and release notes, asks for confirmation, downloads the signed update package and starts the Windows installer. Windows closes the running app while the installer applies the update.

The updater verifies the package signature against the public key embedded in the application. Unsigned or incorrectly signed packages are rejected. The signing private key must never be committed to this repository.

## One-time key setup

The repository administrator must create one updater key pair and keep the private key in a secure backup.

From the repository root, run:

```powershell
cd apps/desktop
npm run tauri -- signer generate -w "$env:USERPROFILE\.tauri\game-industry-atlas.key"
```

The command creates a private key file and its matching `.pub` public-key file. Keep the private key outside the repository. The repository `.gitignore` excludes `*.key` and `*.pem`, but do not rely on ignore rules as a substitute for secure storage.

In **GitHub → Settings → Secrets and variables → Actions**, add:

| Name | Type | Value |
| --- | --- | --- |
| `TAURI_UPDATER_PUBLIC_KEY` | Repository variable | Full contents of `game-industry-atlas.key.pub` |
| `TAURI_SIGNING_PRIVATE_KEY` | Repository secret | Full contents of the private `game-industry-atlas.key` file |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Repository secret | The key password, only if one was set |

Do not paste the private key into an issue, pull request, source file, workflow YAML, log or chat message. Do not rotate or regenerate it casually: already-installed clients trust the public key embedded in their build.

## Bootstrap release

Versions 0.1.x do not contain the updater plugin; v1.0.0 is the first updater-enabled bootstrap. They cannot gain an updater merely from a website change.

After the public variable and private secret have been configured, publish the updater-enabled bootstrap release:

`desktop-v1.0.0`

Install the **1.0.0** Windows setup once using the regular installer. This is the last version that needs a manual setup download for normal updates. Afterward, later signed releases can be checked and installed from inside the application.

The release workflow fails deliberately when either signing value is missing. It does not publish unsigned updater artifacts.

## Developer build behaviour

Pull-request and local builds call `scripts/configure-tauri-updater.mjs` without `--release`. They compile the plugin and the update UI, but leave update checks disabled and updater artifact generation off. A signed release build calls the same script with `--release`, requires both signing values, embeds the public key, enables updater artifacts and creates the frontend availability flag.

This prevents a development build with a placeholder public key from pretending that signed updates are configured.
