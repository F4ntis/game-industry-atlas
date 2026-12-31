# GAME INDUSTRY ATLAS — Native Rust prototype

This is the native-Rust desktop migration target. It is developed next to the currently distributed Tauri client so each migrated module can be validated without interrupting the existing application.

## Current scope

- Native Windows window rendered by Rust using eframe/egui; no browser WebView is embedded by this prototype.
- Black, white and red desktop shell with navigation matching the current product modules.
- Per-user settings file for the backend origin, capped at 16 KiB and saved through a synced temporary file with atomic replacement. Missing settings use first-run defaults; malformed/oversized settings are reported and preserved.
- HTTPS-only remote backend URLs; plain HTTP is restricted to localhost development.
- A single reusable Reqwest HTTP client with connection pooling and explicit connect / total request timeouts.
- A two-worker Tokio runtime for HTTP requests; rendering never waits for a network response.
- A 2 MiB maximum response-body limit, bounded page size and cancellation of superseded catalogue requests.
- Typed health, catalogue and profile models that match the existing read-only desktop API.
- Live games, developer and publisher directories with country filtering on organization records.
- Detailed game and organization profiles, including credits, releases, genres, aliases, franchise/lineage links, public locations and organization relationships.
- Evidence attribution on profile records, with external links restricted to HTTP/HTTPS URLs without embedded credentials.
- Profile requests run asynchronously, are cancellable and cannot overwrite a newer selected record.
- Device-local Saved records with a versioned JSON format, a 500-record limit, a 512 KiB file limit, validation, deduplication and atomic replacement.
- Save/remove controls on verified profiles and a virtualized Saved records list that can reopen profiles when the backend is connected.
- Read-only recovery when the saved file is malformed or has an unsupported version; the application does not silently erase the file.
- Official-retail price comparison for up to 10 selected games across catalogue pages, with 19 markets, current/historical retail lows, attribution and safe CSV clipboard export.
- Price requests use only the GIA backend; GG.deals credentials remain server-side, keyshops are excluded and the result is an aggregate rather than separate store offers.
- Virtualized rows for catalogue pages and bounded profile collections.
- Read-only SEC EDGAR annual financial research for exact company tickers, including up to five periods per selected US-GAAP metric and official filing links.
- Health diagnostics for PostgreSQL/PostGIS and server-side providers returned by the backend.

Games, developers, publishers, evidence-backed profiles, device-local Saved records and the official-retail price comparison are migrated into the native client. SEC EDGAR financial research is ported as a read-only workspace; it does not write SEC facts into the canonical database. The app does not show demo records when the API is unavailable.

## Build and test

Requirements: Rust 1.95 or newer and a supported native desktop toolchain.

Run from the repository root:

~~~powershell
cargo fmt --manifest-path apps/desktop/native-rust/Cargo.toml -- --check
cargo test --manifest-path apps/desktop/native-rust/Cargo.toml
cargo run --manifest-path apps/desktop/native-rust/Cargo.toml
cargo build --manifest-path apps/desktop/native-rust/Cargo.toml --release
~~~

Saved records are kept in the user's OS application config directory and are never sent to the backend. The old Tauri WebView localStorage is a separate store and is not read directly. The current migration bridge accepts a user-exported JSON file, validates it and merges it without overwriting existing records. A future release may add an assisted export path, but must not silently scrape or delete the old store.

The release profile enables full LTO, a single codegen unit, symbol stripping and abort-on-panic. These are build-time choices; actual memory, startup and interaction performance still require measurements on Windows.

## Migration rule

Do not remove or replace the current Tauri application until native parity is reached for catalogues, profiles, local saved records, pricing, SEC research, connection diagnostics, keyboard navigation, accessibility and installer/update flows.
