# GAME INDUSTRY ATLAS Desktop

The currently distributed Windows desktop client is the Tauri application. Its frontend lives in `ui/` and calls the separate GIA backend at the HTTPS URL configured by the user. A native Rust replacement is being developed in parallel under `native-rust/`; it is a migration prototype, not yet a feature-complete replacement.

- Run locally: `npm run desktop:dev`
- Test frontend helpers: `npm run desktop:test`
- Build Windows installer: `npm run desktop:build`

The desktop client includes live games, developer and publisher directories with pagination, status/platform/country filters, evidence-backed record profiles and a device-local Saved records list. Games and organisations can be saved from their profile and opened again from the personal workspace; saved entries remain in this device’s application storage and are not synchronized to the API. Platform filter options are loaded from the active database reference catalogue. The Connection settings view provides API, PostgreSQL/PostGIS and GG.deals readiness diagnostics, including last-check time, response latency and degraded HTTP 503 details.


The client never embeds the GG.deals API key. Live price requests go through the server-side `/api/desktop/prices` route and show official retail prices only. In the Price intelligence view, select up to 10 games across catalogue pages and compare their current and historical retail lows in a single API request, with a selectable GG.deals market; results can be exported to a spreadsheet-safe CSV, and individual lookups remain available.

## Tauri Financial data view

The Tauri UI in this source tree includes a read-only SEC EDGAR research view for the upcoming desktop 0.4.1 build. It resolves an exact SEC-listed ticker and shows selected annual US-GAAP metrics with fiscal periods and official filing links. The backend must set `SEC_EDGAR_USER_AGENT` with an application name and monitored contact email; no SEC API key is required. The published 0.4.0 installer is unchanged and does not include this view until a 0.4.1 release is published. SEC facts are not written automatically to the canonical GIA financial dataset.



## Native Rust migration prototype

The Rust client is developed in parallel so the current desktop release remains usable during migration. It has a Rust-rendered window, per-user backend settings, an asynchronous pooled HTTP client, non-blocking backend health diagnostics, live Games/Developers/Publishers catalogues, evidence-backed game and organization profiles, and a versioned device-local Saved records workspace with profile save/remove actions. Official-retail price comparison is ported through the existing server-side GG.deals adapter, including multi-game comparison, market selection and spreadsheet-safe CSV clipboard export. Read-only SEC EDGAR financial research is also ported to the native Rust prototype; it is not part of the currently distributed Tauri installer.

Saved records are held in a local JSON file with a 500-entry cap and bounded file size. They are never uploaded to the backend. The legacy Tauri WebView localStorage list is not automatically imported into the Rust client.

See [the native Rust migration plan](../../docs/engineering/NATIVE_RUST_DESKTOP_MIGRATION.md) and [the prototype README](native-rust/README.md).

Run the prototype from the repository root:

~~~powershell
cargo run --manifest-path apps/desktop/native-rust/Cargo.toml
~~~

Validate it with:

~~~powershell
cargo fmt --manifest-path apps/desktop/native-rust/Cargo.toml -- --check
cargo test --manifest-path apps/desktop/native-rust/Cargo.toml
cargo clippy --manifest-path apps/desktop/native-rust/Cargo.toml --all-targets -- -D warnings
~~~

Do not remove the Tauri app or installer workflow until native feature parity and Windows acceptance checks pass.


The native Rust client includes a read-only SEC EDGAR research workspace. Enter an exact SEC-listed ticker to retrieve up to five annual periods for Revenue, Operating income, Net income and Total assets, with fiscal periods, reported units, filing forms, filed dates and official SEC links. The backend must set `SEC_EDGAR_USER_AGENT` to an application name and monitored contact email. No API key is required; the contact identity is never sent to or stored in the desktop client. The lookup is not written to the canonical GIA financial dataset.
