# GAME INDUSTRY ATLAS — Native Rust prototype

This is the first native-Rust desktop implementation. It is intentionally developed next to the currently distributed Tauri client so the migration can be validated without interrupting the existing application.

## Current scope

- Native Windows window rendered by Rust using eframe/egui; no browser WebView is embedded by this prototype.
- Black, white and red desktop shell with navigation matching the current product modules.
- Per-user settings file for the backend origin.
- HTTPS-only remote backend URLs; plain HTTP is restricted to localhost development.
- Non-blocking backend health checks on a background thread, with bounded connect and total request timeouts.
- Health diagnostics for PostgreSQL/PostGIS, GG.deals and SEC EDGAR readiness when those fields are returned by the backend.

The catalogue, profile, saved-record, pricing and financial screens are migration placeholders at this stage. They are not represented as working features yet.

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
