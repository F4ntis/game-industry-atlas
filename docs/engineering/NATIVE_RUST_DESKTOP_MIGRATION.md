# Native Rust desktop migration

## Decision and boundary

The current shipping desktop client uses Tauri 2. Its process shell is Rust, but its interface in apps/desktop/ui is HTML, CSS and JavaScript rendered by the operating system WebView. Replacing only the Tauri launcher would therefore not make the product a native Rust application.

The migration target is a Rust-rendered desktop executable with no embedded browser runtime. The application remains a remote client: it calls the separately deployed GIA HTTP API. It must not embed PostgreSQL, the ingestion worker, private provider credentials or a copy of the GitHub Pages website.

The public GitHub Pages website remains a separate, fully static product.

The supplied GIA logo is preserved as vector paths in `apps/desktop/ui/app-icon.svg` for the Tauri UI/favicon and Windows bundle. The corresponding 128×128 PNG remains the raster source for native Rust window/taskbar/sidebar artwork and the Windows executable ICO resource.

## UI toolkit evaluation

The first implementation spike uses eframe/egui:

- eframe officially supports native Windows, macOS and Linux builds, as well as WebAssembly builds.
- Its native backend uses egui-winit and a GPU renderer. This prototype selects the Glow renderer and disables unrelated default features to keep the dependency set smaller.
- egui is an immediate-mode Rust GUI toolkit. It is productive for data-heavy dashboards and custom tables, but it does not aim to reproduce the exact look of native operating-system controls and its API evolves frequently.
- This is a technical spike, not an irreversible commitment. If product testing shows that accessibility, native controls, complex data tables or long-term UI stability are inadequate, evaluate Iced or Slint before migrating all modules.

The toolkit choice is therefore provisional until the catalogue and profile modules have been ported and reviewed on Windows.

## Migration stages

### Stage 1 — native foundation (started)

- Add a standalone Rust executable beside the Tauri client.
- Create a black/white/red shell with the product's navigation.
- Store only the backend origin in the current user's application configuration directory.
- [x] Bound the settings TOML to 16 KiB; report malformed or oversized files without overwriting them, and save through a synced same-directory temporary file with atomic replacement.
- Validate backend URLs: HTTPS for remote servers and HTTP only for localhost; reject credentials, query strings, fragments and nested paths.
- Perform API health requests using a reusable asynchronous HTTP client.
- Deserialize the existing desktop health contract and display database and provider readiness.
- [x] Measure health-check latency and timestamp successful and failed checks without blocking the render loop.
- [x] Add a one-click diagnostic report with backend origin redaction, stable error categories and tests proving credentials, paths, query parameters and raw error payloads are excluded.
- Validate the shell and native crate through the Windows CI runner. The current PR run is still the acceptance gate; the native target is not yet a production release.

### Stage 2 — shared Rust client and catalogue

- [x] Add a reusable API client with one long-lived HTTP connection pool and a bounded two-worker Tokio runtime.
- [x] Migrate the first live games catalogue view using the existing read-only API contract.
- [x] Apply bounded page size, query length and response-body limits; cancel superseded game requests and discard stale results.
- [x] Add typed health/catalogue models and explicit loading, empty and error states without blocking the UI.
- [x] Render the returned games page with virtualized rows.
- [x] Port developer and publisher catalogues with country filtering using the same API client and typed models.
- [x] Use bounded query lengths, paginated results, request cancellation and stale-response rejection for organization directories.
- [x] Port game status/platform and organization country filter controls.
- [x] Add 350 ms debounced text search to games, organizations and the price picker; Enter/Search/Refresh and explicit filter changes remain immediate.
- [x] Verify game and organization catalogue HTTP pagination contracts against a local test server, including URL-encoded search/filter parameters and returned pagination metadata; this does not replace rendered UI pagination or live-backend acceptance.

### Stage 3 — records and research tools

- [x] Port evidence-backed game and organization profiles using the existing read-only profile API.
- [x] Display public source attribution and validate external evidence URLs before opening them.
- [x] Link parent organizations, corporate relationships, game credits and game lineage to their related profiles; parent links require approved field evidence, allowed source/evidence redistribution rights and attribution text where required.
- [x] Add an unfiltered read-only organization profile lookup while preserving developer/publisher role checks on their directory routes.
- [x] Keep a bounded 20-entry in-profile navigation history, restore the previous profile on Back and clear history when the backend changes.
- [x] Cancel profile requests on selection changes, navigation and backend changes; ignore stale results.
- [x] Port device-local saved records with a versioned JSON format, a 500-record limit, a 512 KiB file limit enforced by bounded streaming reads (metadata is only an early rejection), validation, deduplication, atomic replacement and filesystem tests for empty/malformed JSON, invalid UTF-8, unknown versions and a reader that continues producing bytes beyond the cap.
- [x] Add profile save/remove actions and a virtualized offline Saved records view; preserve read-only behavior for unknown or malformed store formats.
- [x] Add a bounded, validated JSON-file import path for legacy saved-record exports; the current bridge requires a manual export from the Tauri client and does not read its WebView localStorage directly.
- [x] Port official-retail price lookup and comparison through the existing GIA backend: up to 10 games, 19 regions, current/historical aggregated retail lows, provider attribution and missing-record reporting.
- [x] Keep GG.deals credentials server-side, exclude keyshops, and make the CSV clipboard export spreadsheet-formula-safe.
- [x] Port SEC EDGAR annual US-GAAP research through the dedicated GIA backend route, with asynchronous lookup, cancellation, ticker validation, bounded response handling, source attribution and HTTPS-only SEC filing links.
- [x] Port source-backed financial observations through `GET /api/desktop/financials?dataset=observations`, including bounded search, measurement-kind filtering, pagination, typed decimal strings, methodology notes and permission-filtered source attribution.
- [x] Port listed-security records through `GET /api/desktop/financials?dataset=securities`, including issuer/ticker/exchange search, listing-status filtering, bounded pagination and explicit feed timing for optional market observations.
- [x] Cancel superseded financial-directory requests, reject stale results, validate response page bounds and keep financial research read-only and separate from the GitHub Pages snapshot.
- [x] Export the currently loaded page of source-backed financial observations and listed securities as CSV through an asynchronous native save dialog; retain exact decimal strings and source provenance, with spreadsheet-formula neutralization.
- Keep provider APIs and database access on the backend. The desktop client receives only the public, bounded API responses.

### Stage 4 — production hardening and performance

- Automated accessibility baseline: enable AccessKit in the native eframe build, associate visible labels with text inputs, filters, market selection and game-selection checkboxes, and run an egui_kittest regression check against every native navigation view.
- [x] Add rendered egui_kittest regression coverage for games search submission, the no-backend retry fallback, remote-HTTP rejection and no-backend connection checks. This deterministic coverage does not replace live-backend retries, pagination or manual Windows acceptance.
- [x] Verify keyboard-only games search submission in the rendered UI: focus the accessible text input, enter a query, move to Search with Tab and activate it with Enter. This test does not replace manual Narrator or full keyboard-navigation acceptance.
- [x] Verify direct Enter submission while the accessible games search text input has focus, separately from activating the Search button via Tab/Enter. Both paths assert the normalized query and the backend-not-configured recovery state.
- [x] Verify keyboard-only activation of all eight primary sidebar destinations from Overview using consecutive Tab/Enter input. This covers the primary navigation order, not full Windows or screen-reader acceptance.
- Extend rendered interaction coverage to live-backend pagination/cancellation, configured-backend retry recovery and settings persistence; keep real Windows Narrator and full keyboard acceptance as manual gates.
- Measure cold startup, idle memory, steady-state CPU, table scrolling, request latency and installer size on the same Windows machine as the Tauri baseline.
- Profile before optimizing; prioritize allocations, large table rendering, image decoding, network duplication and unnecessary repainting.
- Add caching only where freshness and source rules permit it. Use bounded caches and explicit invalidation.
- [x] Cancel in-flight catalogue, price and financial requests when navigating away from their workspace or opening a record profile; invalidate request generations, verify task-future disposal and stale-response rejection, and reload an emptied catalogue when returning from a profile. Cached completed price results and price-game selection remain intact.
- Verify keyboard navigation, screen-reader behaviour with Windows Narrator and other supported assistive technology, scaling, high-DPI displays and reduced-motion behaviour on real Windows hardware. Automated AccessKit tree checks do not replace this manual acceptance.
- Package and inspect a signed or clearly identified unsigned Windows installer, including clean install, upgrade and uninstall tests.

### Stage 5 — cutover

- Switch the release pipeline to the native Rust target only after feature parity and acceptance checks pass.
- Keep the previous installer available as a rollback release.
- Remove Tauri, its Node CLI dependency, WebView-specific configuration and obsolete UI assets only after the native release is verified.
- Keep the website build and deployment completely independent.

## Optimization principles

The goal is not merely to translate JavaScript into Rust. The native application should:

1. Keep all network and disk work outside the render/update loop.
2. Reuse a single configured HTTP client instead of creating one for every API request.
3. Bound concurrent requests and response sizes.
4. Debounce interactive search and cancel or ignore stale requests.
5. Virtualize long catalogues and avoid cloning large record collections.
6. Cache reference catalogues and permitted responses with explicit TTLs.
7. Decode and resize artwork away from the UI thread, with bounded image caches.
8. Avoid continuous repainting while the application is idle.
9. Keep logs free of credentials, private records and full request URLs containing sensitive query values.
10. Measure release builds before claiming a performance improvement.

No performance improvement is claimed by this first prototype. Its purpose is to validate the native rendering and API boundary before porting the larger feature set.

## Current limitations

The native migration branch contains live catalogues and filters, 350 ms debounced search, evidence-backed profiles, device-local saved records, a manual JSON import bridge, official-retail price comparison and SEC EDGAR research, source-backed financial observation lists and listed-security directories. Local backend settings are size-bounded, malformed-file aware and atomically replaced. The native eframe build exposes its widget tree through AccessKit, and an egui_kittest regression test checks accessible widget names on every navigation view. This automated baseline does not prove complete WCAG conformance or replace manual keyboard, Windows Narrator, high-DPI and scaling acceptance. The current Windows CI run remains the acceptance gate for the latest source. Remaining work includes full module parity, Windows installer acceptance, manual accessibility acceptance and measured performance comparison; no speed or memory improvement is claimed before those measurements. The Tauri client remains the functional desktop product until the native client has passed the staged migration and acceptance plan.
