# Implementation status

## Current milestone: source-backed industry intelligence dashboard

### Desktop native Rust migration

- [x] Created an independent native Rust application shell using eframe/egui; it does not embed Tauri or a browser WebView.
- [x] Restore the supplied GIA logo as vector paths in `apps/desktop/ui/app-icon.svg` for the Tauri UI/favicon and Windows bundle; retain its 128×128 PNG source for the native Rust window/taskbar/sidebar and multi-resolution ICO embedded by build.rs. Windows resource compilation and extracted-icon inspection remain acceptance checks.
- [x] Added per-user backend-origin settings and strict remote HTTPS / localhost HTTP validation. Settings are capped at 16 KiB, malformed files are reported without being silently overwritten, and updates use a synced temporary file with atomic replacement.
- [x] Added non-blocking backend health diagnostics for database and server-side providers.
- [x] Added a reusable async Reqwest client, bounded two-worker Tokio runtime, connection pooling and a 2 MiB response-size limit.
- [x] Ported the first live games catalogue view with typed models, server-side pagination, bounded search, superseded-request cancellation, stale-response rejection and virtualized rows.
- [x] Port developer and publisher directories with country filtering, typed responses, cancellable requests, stale-response rejection and virtualized rows.
- [x] Port game status/platform and organization country filter controls.
- [x] Port evidence-backed game and organization profiles with credits, releases, aliases, genres, franchise/lineage links, locations and relationships.
- [x] Add source attribution and safe external evidence links; cancel stale profile requests and preserve the return path to the catalogue.
- [x] Make game credits, game lineage, parent organizations and corporate relationships navigable between verified profiles; preserve a bounded 20-entry history, context-aware Back action and general organization lookup without weakening developer/publisher directory role filters. Parent links require approved field evidence, allowed redistribution rights and attribution text where required; database smoke tests cover pending-to-approved evidence transitions and role-free organization lookup.
- [x] Port device-local Saved records with a versioned bounded JSON store, validation, deduplication, atomic replacement and a 500-record cap.
- [x] Add save/remove controls to profiles and a virtualized local Saved records workspace with offline visibility and backend-required profile opening.
- [x] Add a bounded JSON-file bridge for legacy saved-record exports; automatic reading of Tauri WebView localStorage is not implemented and still requires a user-triggered export/import.
- [x] Port official-retail price comparison with 10-game batching, 19 regions, cross-page selection, current/historical lows, server-side provider credentials, attribution and formula-safe CSV clipboard export.
- [x] Port SEC EDGAR financial research through the separate backend route, with asynchronous native lookup, ticker validation, annual facts and official SEC filing links.
- [ ] Complete keyboard/accessibility, high-DPI, installer, upgrade and uninstall acceptance tests.
- [ ] Add browser E2E coverage for the Pages shell and critical server-backed workflows.
- [x] Add rendered egui_kittest interaction tests for games search submission through both Tab/Enter on the Search button and Enter directly in the text input, the missing-backend retry path, remote-HTTP settings rejection and the unconfigured connection check; live-backend retry, pagination, cancellation and manual Windows acceptance remain separate work.
- [x] Add a rendered egui_kittest keyboard-navigation test that uses Tab and Enter to visit all eight primary sidebar destinations, including settings; search submission, retry fallback and basic settings validation are covered separately.
- [x] Add local HTTP request/response contract tests for native games and organization catalogue pagination, covering encoded search, filters, requested page, page size and parsed pagination metadata; live-backend UI pagination remains a separate acceptance task.
- [x] Abort pending games, organization, price-comparison and financial requests when navigating to another workspace or opening a record profile; increment request generations so queued stale responses are ignored, and reload an emptied catalogue when returning from a profile. Rendered tests verify task disposal, stale-response rejection and recovery states.
- [ ] Extend desktop UI automation to live-backend pagination/cancellation, saved settings persistence and full Windows accessibility acceptance.
- [ ] Measure startup, idle memory, CPU, interaction latency and installer size against the current Tauri build.
- [ ] Cut over the production release only after feature parity and successful Windows acceptance.

The Tauri client remains the current functional desktop release. The native prototype is developed alongside it. The GitHub Pages website remains static and separate; neither desktop target bundles the backend or database.


### Completed
- [x] Public repository, audited product specification and architecture decisions.
- [x] User-supplied logo, responsive dashboard shell and module navigation.
- [x] PostgreSQL 18 / PostGIS 3.7 migrations and checksum-based migration runner.
- [x] Canonical source registry, evidence model, companies/studios, public locations, games and releases schema.
- [x] Schema foundations for awards, stores, dated public terms, regional offers, listed securities, finance, newsroom and monthly reports.
- [x] Bounded database connection pool and database health endpoint.
- [x] Read-only, parameterized organization, game, country and city directory query services and public API routes.
- [x] Dashboard directory views for developers, publishers, games, countries and cities connected to PostgreSQL when configured.
- [x] Search, country/status/platform filters and server-side pagination in the directory views.
- [x] Interactive MapLibre world map on the dashboard with clustered points and viewport-based loading.
- [x] PostGIS map API with role, country, search, bbox and result-limit filters.
- [x] Public map points require known coordinate precision, approved coordinate field evidence, and explicitly allowed source/evidence redistribution rights.
- [x] MapLibre/OpenFreeMap attribution and optional style URL configuration.
- [x] Transactional PostGIS smoke tests for organization/game directories and rights-gated map points.
- [x] Wikidata WDQS v2 discovery worker with bounded keyset pagination, deterministic candidate normalization and evidence-linked staging.
- [x] IGDB v4 secondary discovery connector for games and companies: server-side OAuth, serialized rate-limited requests, independent ID checkpoints, normalized/hash-stamped candidates, page-transactional staging and source-policy preflight; no canonical publication.
- [x] Protected external-entity review inbox for IGDB game/company candidates with kind/status/search filters, evidence/rights display, approve/reject/duplicate decisions, authenticated GitHub reviewer identities and transactional audit events. Decisions remain private research metadata.
- [x] One-time, evidence-backed linking from approved IGDB research candidates to existing canonical games and organization units, with first-party/manual evidence gates, external identifier registration, approved field provenance, reviewer audit and conflict protection. No candidate metadata is copied into canonical records.
- [x] Protected canonical publication workspace for unmatched approved IGDB candidates: manually authored game/company drafts, field-by-field first-party/manual evidence mapping, independent approval, separate idempotent publication, external identifier registration, approved field provenance and publication/entity-change audit events.
- [x] Daily/manual GitHub Actions discovery workflow with schema/source-policy preflight; candidate staging only, no automatic publication.
- [x] Candidate refresh preserves approved, rejected and duplicate review decisions.
- [x] Explicit, transactional publication of human-approved candidates with source/evidence rights re-checks, duplicate linking, role evidence and audit events.
- [x] Review inbox can search and link an existing developer/publisher record before approval.
- [x] Protected review API with GitHub OAuth sessions, role-based permissions, same-origin mutation checks and no-store responses.
- [x] Dashboard review inbox with source claims, rights metadata, notes, filtering, pagination and one-time pending-candidate decisions.
- [x] Integration tests for pending-candidate discovery, review decisions, preservation and duplicate decision rejection.
- [x] PostgreSQL-backed data-source registry and ingestion activity query services.
- [x] Protected source-governance workspace and API for disabled-by-default provider registration, human policy review, separate activation/deactivation and append-only decision history.
- [x] Manually invoked official-site metadata observer for existing games and organizations: exact-origin HTTPS URLs, public-IP DNS protection, robots.txt enforcement, bounded serial requests, metadata-only snapshots, unknown-rights staging, protected accept/reject review and immutable version history.
- [x] Official-page field proposals for existing games and organization units: snapshot-derived allowlisted title/description/website values, separate submit/review/apply actions, distinct authenticated GitHub actors, source/evidence rechecks, optimistic stale-field protection, field provenance and immutable audit events.
- [x] Read-only data-source and ingestion-activity API routes with bounded query validation.
- [x] Dashboard source health summary, source registry table and ingestion run history.
- [x] Database integration coverage for operational source and ingestion read models.
- [x] Source-gated release-calendar query and dashboard view.
- [x] Franchise and game-relation schema with mandatory source evidence, explicit relation kinds and rights-gated listing.
- [x] Dynamic developer, publisher, organization and game profiles linked from their directory pages.
- [x] Profile query services enforce approved field evidence and allowed source rights for descriptions, websites and selected dates.
- [x] Public office locations on organization profiles are reduced to city/country and require the map's evidence/redistribution checks.
- [x] Game profiles show source-backed credits, genres, aliases, releases and franchise relations.
- [x] Transactional profile smoke tests cover slug lookups, role checks and evidence-gated content.
- [x] Award programme and nomination read models, requiring rights-cleared nomination evidence.
- [x] Storefront directory and public revenue-share terms, gated by public terms / approved evidence.
- [x] Financial observation and public-security query services, preserving measurement kind, currency and market-feed timing.
- [x] Published-news and game-update views with editorial and redistribution gates.
- [x] Published monthly report archive; drafts remain private.
- [x] Protected manual newsroom editorial workflow with evidence-linked drafts, rights-gated approval/publication, terminal rejection/withdrawal states and transactional event history.
- [x] Transactional PostgreSQL smoke coverage for franchises, awards, stores, financials, markets, releases, newsroom and reports.
- [x] Map setup, data-publication rules, source rights and provider limitations documented.

### Not implemented yet
- [x] Optional, pinned ISO country reference importer with explicit source approval, evidence hashes, field-level provenance, safe conflict handling and idempotent ingestion.
- [ ] First-party official company and game collectors / source connectors; IGDB is a secondary discovery source only.
- [x] Evidence-backed directed game-to-game lineage model and rights-gated display on both source and target game profiles (sequel, prequel, spin-off, remake, remaster and related kinds).
- [x] Protected game-lineage curation UI and role-guarded API with searchable game/evidence selection, pending creation, approve/reject decisions and rights checks.
- [x] Protected JSON bulk import for up to 250 lineage rows with dry-run preview, duplicate/invalid detection, transactional pending-only commit, per-row batch audit, and server-attributed GitHub submitter/reviewer identities.
- [x] GitHub OAuth accounts, pending/active/suspended lifecycle, administrator/submitter/reviewer/publisher/source-manager roles, authenticated actor attribution, append-only role history and protected account administration.
- [ ] Production tile hosting with an SLA or self-hosted tile stack.
- [ ] Scheduling and dead-letter monitoring for additional official/company/game connectors.
- [ ] Detailed connector diagnostics and operator actions (retry, pause, re-run) behind role-based access.
- [ ] Official storefront, award, financial and market data ingestion connectors; current dashboard modules read existing source-backed records only.
- [ ] Scheduled official-site crawling, URL/sitemap discovery and automatic field import. Manual metadata-only observation and a human-reviewed field proposal/apply workflow are implemented for a narrow set of text fields; recurring discovery, game credits, platform/release imports and unattended canonical updates are not.
- [ ] Scheduled article collectors, publication scheduling and monthly report generation / exports. The manual evidence-backed editorial workflow is implemented; automated news ingestion is not.
- [ ] Production backups, SSO beyond GitHub OAuth, team-scoped permissions and production deployment.

The database remains empty unless records are imported deliberately. Synthetic CI records are always rolled back. The public map returns no point unless both location-publication and source-rights requirements are satisfied.
