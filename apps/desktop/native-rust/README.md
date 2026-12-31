# GAME INDUSTRY ATLAS — Native Rust prototype

This is the native-Rust desktop migration target. It is developed next to the currently distributed Tauri client so each migrated module can be validated without interrupting the existing application.

## Current scope

- Native Windows window rendered by Rust using eframe/egui; no browser WebView is embedded by this prototype.
- Black, white and red desktop shell with navigation matching the current product modules.
- Per-user settings file for the backend origin.
- HTTPS-only remote backend URLs; plain HTTP is restricted to localhost development.
- A single reusable Reqwest HTTP client with connection pooling and explicit connect / total request timeouts.
- A two-worker Tokio runtime for HTTP requests; rendering never waits for a network response.
- A 2 MiB maximum response-body limit, bounded page size and cancellation of superseded catalogue requests.
- Typed health, game and organization models, stale-response rejection, live search and server-side pagination.
- Live games, developer and publisher directories with country filtering on organization records.
- Virtualized rows for each returned catalogue page, avoiding a full widget tree for rows outside the visible viewport.
- Health diagnostics for PostgreSQL/PostGIS and server-side providers returned by the backend.

Games, developers and publishers are the first migrated live catalogue modules. Evidence-backed profiles, saved records, pricing and financial screens are still migration placeholders. The app does not show demo records when the API is unavailable.

## Build and test

Requirements: Rust 1.95 or newer and a supported native desktop toolchain.

Run from the repository root:

~~~powershell
cargo fmt --manifest-path apps/desktop/native-rust/Cargo.toml -- --check
cargo test --manifest-path apps/desktop/native-rust/Cargo.toml
cargo run --manifest-path apps/desktop/native-rust/Cargo.toml
cargo build --manifest-path apps/desktop/native-rust/Cargo.toml --release
~~~

The release profile enables full LTO, a single codegen unit, symbol stripping and abort-on-panic. These are build-time choices; actual memory, startup and interaction performance still require measurements on Windows.

## Migration rule

Do not remove or replace the current Tauri application until native parity is reached for catalogues, profiles, local saved records, pricing, SEC research, connection diagnostics, keyboard navigation, accessibility and installer/update flows.
