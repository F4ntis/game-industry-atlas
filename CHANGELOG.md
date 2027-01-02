# Changelog

## [Unreleased]

### Added
- Added native Rust HTTP contract tests for paginated game and organization catalogues using a local test server, checking URL-encoded search, filters, page selection and returned pagination metadata.
- Added rendered native Rust keyboard-navigation coverage across all eight primary sidebar destinations, from Overview through Connection settings.
- Cancelled in-flight native Rust catalogue, price-comparison and financial requests when navigating away from their workspace or opening a record profile; reload cleared catalogues when returning and test cancellation, stale-response rejection and recovery.
- Added a read-only SEC EDGAR Financial data view to the Tauri client source for the upcoming 0.4.1 build, including backend-only User-Agent diagnostics and official filing links; the published 0.4.0 installer remains unchanged.
- Replaced the old desktop map-and-pin symbol with the supplied GAME INDUSTRY ATLAS logo; the vector app-icon.svg drives the Tauri UI and Windows bundle, while its 128×128 PNG source drives native Rust window/taskbar/EXE resources.
- Bounded IGDB connector response reads to 2 MiB during streaming, rejected invalid UTF-8, and cancelled discarded response bodies on 4xx, 429 and 5xx paths.
- Added IGDB regression tests for declared/streamed size overflow, malformed encoding, transient retry recovery, and cancellation of all bounded retry response bodies.
- Added automated Windows PE architecture, embedded icon and product-version checks after building the native executable and NSIS installer; retain a SHA-256 build manifest as a CI artifact.
- Removed the redundant feature-branch push trigger from web-checks so open feature PRs run one web-check workflow instead of duplicate push and pull-request checks.
- Replaced the Windows workflow's automatic Cargo.lock bot commit with a read-only lockfile synchronization check on the exact tested PR commit, avoiding secondary bot-authored commits and approval-gated duplicate CI runs.
- Hardened native Saved-record loading with a 512 KiB + 1 byte streaming cap, avoiding an unbounded allocation if a file grows after metadata inspection; malformed, empty, invalid UTF-8 and unsupported-version data is preserved.
- Enabled the native eframe AccessKit accessibility tree, linked visible labels to text inputs, filters, market selection and game-selection checkboxes, and added an egui_kittest regression test for accessible widget names across all native screens.
- Cancelled non-retryable SEC EDGAR response bodies and added a regression test for provider stream cleanup.
- Extracted the server-side application role/permission matrix into a pure module and added regression tests for all five roles, the union of multiple role assignments and fail-closed malformed/unknown roles.
- Made the GitHub-ID bootstrap administrator grant one-time: it is allowed only when no active administrator exists, shares a row lock with administrator role/status changes, and cannot restore a revoked administrator role on a later OAuth login.
- Expanded PostgreSQL smoke coverage for a second allowlisted account and repeated sign-in after the original bootstrap administrator is revoked.
- Isolated the shared API authorization decision and added regression tests for missing identity (401), unavailable session provider (sanitized 503), pending/suspended account (403), CSRF/origin denial, permission denial, allowed read/mutation requests, lazy origin evaluation and no-store error responses.
- Added a static API route inventory test that fails when a POST/PUT/PATCH/DELETE handler omits the mutation guard or reads the request body before authorization.
- Aligned game-lineage review with its dedicated `manage_lineage` permission, which is assigned to reviewer and publisher roles.
- Added a Playwright Chromium end-to-end suite for the static Pages workspace, including all 18 module routes, generated logo loading, keyboard search and skip navigation, reduced motion, mobile navigation, URL filters, invalid snapshots, XSS-safe tables, stale freshness, unknown routes and offline Service Worker recovery.
- Verified live directory table sorting and formula-safe CSV downloads in Chromium, including UTF-8 BOM, export filename, quoted values and formula prefix neutralization.
- Added automated axe-core WCAG 2.2 AA scans for the overview, developer directory and source registry.
- Integrated browser installation, E2E execution and failure-report artifacts into web CI.
- Removed unsafe fallbacks from public read-model source/canonical URLs: invalid schemes now become null instead of being returned raw; valid public HTTP(S) URLs have credentials, query strings and fragments stripped.
- Added read-model regression tests for invalid schemes and sensitive URL components.
- Hardened GitHub Pages map coordinates so missing/null/blank values cannot be coerced to the false location (0, 0), and malformed role fields cannot break the map.
- Enforced required map-source attribution from the public snapshot and displayed source name/attribution using text-only DOM nodes.
- Preserved and displayed the validated publication timestamp for published static snapshots, marked snapshots stale after 90 minutes, flagged future timestamps beyond five minutes as clock mismatch, and updated status while the page remains open.
- Kept map popups text-only and directory table values HTML-escaped to avoid interpreting public snapshot fields as markup.
- Neutralized spreadsheet formula prefixes in public directory CSV exports, including after whitespace and BOM characters.
- Allowed Service Worker registration in secure localhost contexts using `window.isSecureContext`, while continuing to block insecure remote HTTP origins; this makes the offline browser acceptance test exercise the real worker.
- Fixed offline static document navigation and app-shell resources: browser-default `credentials=include` is permitted only for same-origin document navigations and the explicit public app-shell allowlist; other credentialed fetches, API paths and authorization-bearing requests remain outside the cache.
- Fixed the skip-to-content link so it focuses the main landmark without changing the SPA hash and triggering a route rerender.
- Hardened GitHub Pages PWA installation and updates: an incomplete app-shell/snapshot precache rejects the new Service Worker before takeover, removes only the incomplete cache from the failed build, and retains the previous active worker/cache on updates.
- Added runtime regression coverage for PWA cache failures, validated snapshots, map coordinates and CSV formula handling.
- Expanded SEC EDGAR regression tests for ambiguous tickers, forbidden upstream statuses, malformed JSON/UTF-8, transient 503 recovery and bounded 429/5xx retries with sanitized errors.
- Added the backend-only SEC EDGAR ticker lookup and annual US-GAAP facts research route, with paced/cached requests, filing attribution and automated tests.
- Ported the SEC financial research view into the native Rust client with asynchronous requests, cancellation, strict SEC-link validation and explicit read-only scope.
- Added a standalone native Rust desktop prototype using eframe/egui, with an independent shell, per-user backend settings and a staged Tauri replacement plan.
- Added a reusable asynchronous Reqwest client with connection pooling, a bounded Tokio runtime, request cancellation, typed game/organization catalogue models and virtualized live Games, Developers and Publishers views.
- Added native evidence-backed game and organization profiles with source links, releases, organization credits, public locations, franchise/lineage information and cancellable profile requests.
- Added direct navigation between related game and organization profiles, including parent/partner organizations, game credits and game lineage; added a bounded profile history with a context-aware Back action and a general organization lookup that does not weaken role-gated directory queries. Parent-organization links are now returned only with approved field evidence and allowed redistribution rights; required source attribution text is passed to the native interface.
- Added a versioned, bounded device-local Rust Saved records store, with profile save/remove actions, a virtualized offline list, validation and atomic file replacement.
- Added a native official-retail price comparison workspace using the existing GIA prices endpoint, including up to 10 selected games, 19 markets, current/historical retail lows, provider attribution and spreadsheet-safe CSV clipboard export.
- Kept the Tauri client and its Windows installer workflow active while native feature parity and Windows acceptance checks are incomplete.


## [0.4.0] - 2026-12-31

### Added
- Added a dedicated Tauri desktop workspace that connects to the separately hosted GIA API instead of packaging the GitHub Pages snapshot.
- Added live games, developer and publisher catalogues with previous/next pagination, plus an official-retail GG.deals price lookup route.
- Added a JavaScript syntax check for the desktop application entry point to the desktop test command.
- Added server-only GG.deals credential configuration, evidence-reviewed Steam app ID resolution and read-only desktop API endpoints.
- Added PostgreSQL-backed global and per-client usage reservations for GG.deals requests, with HMAC-hashed client identities and HTTP 429 retry guidance.
- Added verified game and organisation profiles with evidence links, credits, release history, locations and relationships.
- Added live development-status, platform and country filters to the desktop catalogue, with platform options loaded from active database records.
- Added multi-game official-retail price comparison for up to 10 selected titles in one provider request, retaining selections across catalogue pages.
- Added a market selector for all supported GG.deals regions, plus a clear-selection action for batch comparisons.
- Added CSV export for price comparisons with quoted cells and spreadsheet formula-prefix neutralization.
- Bumped the Windows desktop application metadata and displayed version to 0.4.0 for backend diagnostics and the expanded desktop workspace.
- Added guards against stale API responses and retry actions for failed catalogue, profile and price requests.
- Added a backend diagnostics panel with API latency, last-check timestamp, PostgreSQL/PostGIS status and GG.deals configuration status.
- Added a device-local Saved records workspace for games, developers and publishers, with profile actions and validated, bounded local storage.

### Changed
- Added a server-side GG.deals official-retail price lookup that excludes keyshop data.
- Removed the static Pages workspace from the Windows desktop build and release workflow.
- Clarified the independent static website and backend-connected desktop product boundaries.
## [0.9.25] - 2026-12-30

### Changed
- Reworked the public workspace visual system with clearer typography, stronger contrast, larger controls and more consistent spacing.
- Added client-side search across module names and records published in the static snapshot.
- Added sortable directory columns and CSV export for the currently filtered rows.
- Clarified the static-preview boundary so server-backed operations are not presented as available on GitHub Pages.

### Validation
- Extended static-site validation and Pages CI to check the new assets and interaction layer.

## [0.9.24] - 2026-12-30

### Changed
- Rebuilt the root README as a professional project landing page with a concise product overview, Windows download instructions, architecture notes, implementation status and curated documentation links.
- Added original vector illustrations for the platform architecture and evidence-review workflow.
- Clarified the boundary between the public static clients and server-backed features, including the intentionally empty public preview snapshot.

### Validation
- Documentation checks now verify the presence and structure of the README SVG illustrations.

## [0.9.23] - 2026-12-30

### Added
- Native Windows desktop wrapper built with Tauri 2, bundling the public workspace in a per-user NSIS installer.
- Windows GitHub Actions build and release workflow, with pull-request installer artifacts and versioned desktop release tags.
- README one-click installer link and Windows installation, WebView2, signing and backend-boundary documentation.

### Security
- Desktop installer contains only the public static workspace. It does not package credentials, production APIs, PostgreSQL data or the ingestion worker.
- Current-user installation is the default; the service/server features remain protected by the separately hosted backend.

## [0.9.22] - 2026-12-30

### Added
- Installable desktop PWA for the GitHub Pages workspace, with project-path-safe manifest, app icon and service-worker registration.
- Offline cache for the public application shell and last valid snapshot, explicitly excluding API/authenticated requests and third-party map tiles.
- GitHub Pages product/delivery plan covering static/backend boundaries, public snapshots, protected workflows, PWA behavior and release gates.
- README instructions for installing the Pages app in Edge or Chrome.

### Security
- Service worker only caches same-origin GET resources; credentialed, Authorization-bearing, API and mutation requests remain network-only.

## [0.9.21] - 2026-12-30

### Fixed
- GitHub Pages deployment now checks whether the repository Pages site exists before configuring it; an unconfigured site produces a clear warning and skips deployment without failing static artifact validation.
- Documented first-time Pages setup and the one-time token requirement for automatic enablement.

## [0.9.20] - 2026-12-30

### Added
- GitHub OAuth sign-in through Auth.js and PostgreSQL-backed application accounts keyed by immutable numeric GitHub user IDs.
- Pending/active/suspended account lifecycle and explicit administrator, submitter, reviewer, publisher and source-manager roles.
- Protected administrator account-management workspace with role grants/revocations, account suspension/reactivation and rationale-backed immutable audit history.
- Server-side permission checks on review, source-governance, canonical-publication, newsroom, game-lineage and field-proposal APIs; moderation actors are sourced from the authenticated GitHub session.
- Append-only authenticated actor history for newsroom events and Wikidata candidate review events, with legacy decisions clearly retaining unknown identity.
- Role and account lifecycle integration tests, last-administrator safeguards, same-origin mutation checks and no-store API responses.
- GitHub OAuth bootstrap, deployment and access-control documentation with ADR-0019.

### Security
- Removed the shared `GIA_REVIEW_TOKEN` workflow from interactive moderation panels and actor labels supplied by browser requests.
- New GitHub sign-ins remain pending until an administrator grants a role; the first administrator is provisioned only from an explicit server-side numeric GitHub-ID allowlist.
- The final active administrator cannot be removed through account administration, and administrators cannot revoke or suspend their own administrator account.

## [0.9.19] - 2026-12-30

### Added
- Protected official-page field proposal workspace and API for existing games and organization units, with field values derived only from accepted page title, meta description and canonical/page URL metadata.
- Three-step submit, independent approval/rejection and separate application lifecycle with distinct self-declared actor labels.
- Source/evidence-policy rechecks at review and apply time, field-level provenance, canonical entity-change events and append-only proposal history.
- Optimistic conflict detection: a field edited after proposal submission is marked stale and is never overwritten by the older proposal.
- PostgreSQL integration coverage for metadata eligibility, null snapshots, independent actors, successful field application, provenance/audit and stale-conflict protection.
- Documentation and ADR-0018 for the official-page field proposal workflow.

### Data quality and rights
- Proposed values cannot be typed into the workflow; only supported values stored on the accepted official-page snapshot are mapped to an allowlisted canonical field.
- Accepted evidence, enabled/reviewed source policy and allowed redistribution are checked again before an update is applied. No live sources were enabled, fetched or imported by this milestone.
- Actor labels remain self-declared, not authenticated user identities. Automatic crawling/import and broader field types remain out of scope.

## [0.9.18] - 2026-12-30

### Added
- Manually invoked first-party official website metadata connector for existing game and organization records, with preview-only and pending-stage commands.
- Strict same-origin HTTPS URL validation, runtime public-IP DNS checks, robots.txt enforcement, no-redirect policy, serial rate limits and bounded HTML/robots response sizes.
- Metadata-only extraction for titles, descriptions, canonical URLs and publication/modification dates; raw HTML and media are never retained.
- Versioned official page candidates, unknown-rights evidence defaults, protected /official-page-review queue, one-time accept/reject decisions and append-only review events.
- Database and connector tests for source-policy gating, URL/DNS/robots protections, metadata limits, pending/accepted/rejected evidence, updated page versions and preservation of canonical fields.

### Data quality and rights
- The official-site worker requires an existing canonical target and a reviewed, enabled official_website source with explicitly allowed redistribution rights.
- Every page snapshot starts pending with evidence rights unknown; acceptance only makes that snapshot's evidence eligible and does not edit or publish any canonical entity.
- A changed content hash creates a new pending review; repeated observations preserve prior decisions. No sitemap, link crawling, automatic source registration or scheduled collector is added.
- No live website crawl or production data import was run as part of this milestone.

## [0.9.17] - 2026-12-30

### Added
- Protected source-governance workspace for provider registration, terms review, redistribution policy and separate connector activation.
- Append-only source policy audit events with previous/next snapshots, rationales and explicit legacy identity-unknown backfill.
- Transactional source registration/review/activation service and token-protected API with same-origin mutation checks.

### Data quality and rights
- Newly registered sources always start disabled, unreviewed and with unknown redistribution rights.
- Every policy review revokes the previous activation state; activation is a separate action allowed only for reviewed allowed/conditional policies with complete required attribution.
- Prohibited or unknown redistribution rights block connector activation, while public query paths retain their independent evidence and redistribution gates.
- Added PostgreSQL coverage for defaults, rights blocking, attribution requirements, independent activation, policy-change deactivation and append-only audit history.

## [0.9.16] - 2026-12-30

### Added
- Protected canonical publication workspace for unmatched, approved IGDB game/company candidates.
- Field-by-field first-party/manual evidence search and required evidence mapping for every submitted canonical field.
- Separate submit, independent review and publication decisions, with draft lifecycle events and publication audit.
- Transactional creation of canonical games and organizations with approved field provenance, developer/publisher roles and namespaced IGDB identifiers.
- Idempotent publication and PostgreSQL/PostGIS integration coverage for game and company creation, source/rights checks, missing/self-evidence rejection, independent review and publication.

### Data quality and rights
- IGDB candidate attributes are not copied into canonical drafts or records. Values must be entered manually and supported by separate allowed official/manual evidence.
- Submission and publication recheck the approved/unmatched candidate state and current IGDB source policy; each populated field rechecks evidence kind, source category, rights, reviewed policy, redistribution and attribution.
- Draft approval does not create a canonical record. Publication is a separate transaction and rejects duplicate canonical names and external identifiers.
- Submitter, reviewer and publisher labels are self-declared; authenticated user identities and role-based permissions remain separate work.

## [0.9.15] - 2026-12-30

### Added
- Evidence-backed one-time linking from approved IGDB game/company candidates to existing canonical games and organization units.
- Canonical target and eligible first-party/manual evidence search in the protected external-candidate review panel.
- IGDB external identifier registration, approved field evidence and link audit records, with conflict and duplicate-link protection.

### Data quality and rights
- Canonical links require separate allowed evidence from an enabled, reviewed official API, official website, public register or manual source.
- The IGDB candidate's own secondary evidence cannot verify its canonical identity.
- Linking updates only the external identifier and candidate resolution metadata; it never copies candidate attributes into canonical records and does not publish unmatched candidates.
- Added PostgreSQL coverage for game/company links, rights/evidence gates, one-time enforcement and provenance.

## [0.9.14] - 2026-12-30

### Added
- Protected external game/company candidate inbox with search, entity/status filters, source/evidence rights display and approve/reject/duplicate decisions.
- Self-declared reviewer attribution and immutable transition events for external candidate review; approval is research-only and does not create or publish canonical entities.
- PostgreSQL integration coverage for external candidate queue reads, review decisions, audit events and one-time decision enforcement.


### Added
- IGDB v4 game and company discovery connector using server-side Twitch OAuth, bounded pagination, rate-limit-aware retries and deterministic candidate normalization.
- Rights-gated external entity candidate staging for game/company research, evidence records, independent cursors and ingestion-run audit data.
- IGDB source preflight and guarded scheduled/manual GitHub Actions workflow; the source is disabled with unknown redistribution rights by default.
- Unit and database smoke coverage for OAuth requests, normalization, source-policy blocking, candidate staging and reviewed-state preservation.

### Data quality and rights
- IGDB results are secondary discovery candidates, not official first-party facts. No canonical entities are created or published by the connector.
- The connector excludes artwork, logos, screenshots, trailers, raw payloads and long descriptions.

## [0.9.13] - 2026-12-30

### Added
- Protected JSON bulk import for up to 250 evidence-backed game-lineage rows, with server-side preview, duplicate/invalid detection and transactional pending-only commit.
- Per-batch and per-row import audit records, plus self-declared submitter and reviewer labels with an explicit identity limitation.
- Integration coverage for dry-run validation, duplicates, invalid self-relations, batch metadata and reviewer attribution.

### Fixed
- Extended migration and application validators for the ninth database migration.

## [0.9.12] - 2026-12-30

### Added
- Protected newsroom editorial workspace for evidence-linked drafts, manual approval, publication, rejection and withdrawal.
- Transactional rights re-checks for approval/publication and an editorial event history.
- API and dashboard documentation for the newsroom workflow, including shared-token security boundaries.

### Fixed
- Synchronized the application validator and database smoke test with the eighth SQL migration.

## [0.9.11] - 2026-12-30

### Added
- Review history filters for pending, approved, rejected and all game-lineage relations.
- Read-only display of previous decisions, review timestamps and reviewer notes.
- Integration coverage for listing the complete lineage moderation history.

## [0.9.10] - 2026-12-30

### Added
- Protected game-lineage curation route and token-guarded API for staging and approving/rejecting relationships.
- Searchable game and evidence selectors; manual UUID entry is no longer required in the editorial UI.
- Transactional rights re-check during approval, plus integration coverage for staging, approval, rejection and blocked approvals.

## [0.9.9] - 2026-12-30

### Added
- Directed game-to-game lineage relations for sequels, prequels, spin-offs, remakes, remasters, expansions, crossovers and related titles.
- Rights-gated game profile lineage on both source and target records, with evidence links and explicit relation direction.
- Self-relation and duplicate-edge constraints, review-state validation and PostgreSQL integration coverage for pending/rights-blocked records.

### Data quality
- Pending, rejected or rights-blocked relationships remain hidden from public profiles.
- Relation direction is documented as target game relative to source game; no title-similarity guesses are inserted.

## [0.9.8] - 2026-12-30

### Added
- Optional import of the pinned countries-list 3.4.1 reference snapshot for ISO alpha-2/alpha-3 codes, English names and primary continents.
- New field-level country evidence table, version/hash-tracked ingestion runs and source checkpoints.
- Importer refuses unreviewed source policy and conflicting country data; repeat imports are idempotent and do not infer borders, cities or map points.
- Integration coverage for policy blocking, initial import, unchanged re-import and source-backed updates.

## [0.9.7] - 2026-12-30

### Added
- Daily and manually triggered GitHub Actions workflow for Wikidata developer/publisher candidate discovery.
- Database migration and source-rights preflight before scheduled staging; missing secrets, schema or source approval safely skip writes.
- Repository documentation and validation for the discovery workflow.

### Operations
- Candidate discovery remains a staging-only operation. It does not publish organizations or run production migrations.

## [0.9.6] - 2026-12-30

### Added
- Explicit publication of human-approved Wikidata organization candidates as minimal canonical organizations.
- Source/evidence rights checks, idempotent publication, existing-organization linking, role evidence and audit records.
- Review inbox search for existing organizations before approval.
- Integration coverage for source-policy blocking, linking, creation and publication retries.

### Data quality
- Publication never promotes unverified country, inception, website, legal-entity or office-location claims.
- New organizations retain an unknown operating status and receive no inferred map point.

## [0.9.5] - 2026-12-30

### Added
- Dynamic organization and game profile routes with directory links.
- Organization profiles with legal/parent context, approved field evidence, safe public locations, corporate links and game credits.
- Game profiles with aliases, genres, developers/publishers, releases and franchise membership.
- Profile query services and transactional PostgreSQL smoke coverage for slug/role lookup and evidence-gated fields.
- Entity profile implementation and privacy/evidence documentation.

### Security and data quality
- Street addresses and exact coordinates are never returned by public organization profiles.
- Description, website and selected date fields are hidden unless approved field evidence and source redistribution rights are present.

## [0.9.4] - 2026-12-30

### Added
- Source-backed franchise and game membership schema (`004_franchise_graph.sql`) with explicit relationship types and sequence ordering.
- Rights-gated franchise directory and search, including game counts, relationship types and sourced release-date ranges.
- Transactional smoke coverage for migration application and franchise relationship reads.

### Changed
- Franchises are no longer only a planned dashboard screen; their core storage and read path now exist.
- Title similarity is not used to infer franchise membership or game lineage.

## [0.9.3] - 2026-12-30

### Added
- PostgreSQL-backed release calendar, awards/recognition, storefront, financial, public-company, newsroom, game-update and monthly report query services.
- Dashboard search, pagination and status filters for release, award, financial and market views.
- Public awards and storefront records now require source-backed, rights-cleared evidence.
- Financial values retain actual/estimate/forecast/range/not-disclosed distinctions and original currencies.
- Market observations retain provider feed-timing labels; no value is labelled live by default.
- Newsroom and game updates expose only published, rights-cleared items; report archive exposes only published reports.
- Transactional PostGIS smoke coverage for each new industry read model.

### Changed
- Date-only PostgreSQL columns are normalized without assuming the Node PostgreSQL driver returns JavaScript Date objects.
- Repository status and documentation now distinguish database-backed read views from future source-collector work.

## [0.9.0] - 2026-12-30

### Added
- Protected dashboard review inbox for Wikidata developer and publisher candidates.
- Authenticated, no-store candidate list and review endpoints with server-side bearer-token protection.
- Search, status filters, pagination, source rights metadata and reviewer notes.
- Transactional database smoke coverage for listing candidates, approving/rejecting and preventing a second decision.

### Changed
- Application status and Wikidata discovery documentation distinguish review approval from canonical publication.
- The review route is available as a dedicated System navigation module.

### Security and data quality
- Review access remains disabled unless `GIA_REVIEW_TOKEN` is configured with at least 32 characters.
- The browser does not persist the token; the API does not expose review data without it.
- Approved candidates remain outside public directories and map layers until a separate publishing workflow exists.

All notable project changes are recorded here. This project follows Keep a Changelog conventions where practical.

## [0.9.1] - 2026-12-30

### Added
- PostgreSQL-backed data-source registry and ingestion activity read models.
- Read-only API routes and dashboard views for connector policy metadata, latest run state, counters and timestamps.
- Safe public metadata projection that removes URL credentials/query parameters and omits detailed ingestion error messages.
- Transactional integration coverage for both operations read models.

### Changed
- The homepage source-health panel now reads configured sources from PostgreSQL when available.
- Repository validators require the operational APIs and database query module.

## [0.9.2] - 2026-12-30

### Added
- PostgreSQL-backed country and city directory query services, including ISO-code and administrative-region search.
- Read-only `/api/countries` and `/api/cities` routes with validation, caching and pagination.
- Dashboard country and city views with country filtering on the city directory.
- Public-location aggregates that use the same coordinate evidence, source rights and attribution gates as the map.
- Integration smoke coverage for ISO search, city search and rights-cleared location counts.

### Changed
- The dashboard now displays live database-derived overview metrics when PostgreSQL is configured, with a clear unavailable placeholder when it is not.
- Source-health status and ingestion history use PostgreSQL read models rather than static sample rows.

## [0.8.0] - 2026-12-30

### Added
- PostgreSQL source-import candidate inbox with QID/evidence references, first/last-seen ingestion runs and review-decision preservation.
- Wikidata WDQS v2 discovery worker for video game developers and publishers.
- QID cursor pagination, bounded retries, conservative inter-page pacing, deterministic normalization and preview/stage CLI modes.
- Worker unit tests and transactional PostgreSQL coverage for candidate insertion, pending refresh and approved-decision preservation.
- Engineering guide and ADR-0006 for the Wikidata discovery inbox.

### Changed
- Root workspace typecheck now includes the worker and exposes Wikidata preview/stage/test commands.
- GitHub Actions validates worker sources and candidate-inbox migrations.

### Data quality
- Discovery results remain pending candidates; no canonical organizations, locations or public map points are created automatically.
- Raw WDQS response payloads are not retained.

## [0.7.0] - 2026-12-30

### Added
- Full dashboard-style GitHub Pages workspace with all product navigation sections.
- Browser-side module search, hash routing, responsive mobile navigation and static directory filters.
- Interactive MapLibre map rendering reviewed public locations from a versioned JSON snapshot.
- Separate project presentation page at `/about.html`.
- Snapshot contract and validation for the static dashboard.

### Changed
- The repository's GitHub Pages root now opens the workspace, not only the marketing overview.
- GitHub Pages documentation distinguishes working static UI features from server-backed APIs and database operations.

## [0.6.0] - 2026-12-30

### Added
- Responsive static project website in `site/` for GitHub Pages.
- GitHub Actions publishing workflow with pinned official Pages actions.
- Static site validation for local assets, page anchors, SEO metadata, responsive CSS, reduced-motion support and sitemap XML.
- Static 404 page, robots.txt and sitemap.xml.
- Documentation explaining why GitHub Pages hosts the project site but not the dynamic Next.js/PostgreSQL application.

### Changed
- Root README links to the project website and explains the split between static site and application hosting.

## [0.5.0] - 2026-12-30

### Added
- Interactive global map using MapLibre GL JS 6.23.1 and the OpenFreeMap dark style.
- PostGIS-backed `GET /api/map/locations` with role, country, text, viewport-bounds and result-limit filters.
- Viewport-based map loading, cancellable/debounced requests, point clustering, cluster expansion, map reset and location details.
- Explicit coordinate-publication gate requiring a public location, known precision, approved coordinate evidence, allowed evidence/source redistribution rights and required source attribution.
- Configurable `NEXT_PUBLIC_MAP_STYLE_URL` override.
- World-map engineering documentation and ADR-0005.
- Transactional integration coverage for map locations and coordinate/source rights gates.

### Changed
- Dashboard overview replaces the static map preview with the interactive map.
- Root layout loads MapLibre CSS.
- Map data points display source name and any required attribution.

### Licensing and reliability
- Added MapLibre GL JS BSD-3-Clause and OpenFreeMap/OpenMapTiles/OpenStreetMap attribution notes.
- Documented that the public OpenFreeMap instance has no SLA and can be replaced by a contracted or self-hosted tile provider.

## [0.4.0] - 2026-12-29

### Added
- Read-only organization and game directory query services over PostgreSQL.
- `GET /api/organizations` with developer/publisher role, country, text search and pagination filters.
- `GET /api/games` with status, country, platform, title/alias search and pagination filters.
- Server-rendered directory data in Developers, Publishers and Games Library dashboard views when a database is configured.
- Visible search/filter controls, result counts and server-side pagination for the first catalogues.
- Transactional integration assertions for the directory queries.

### Changed
- Directory views distinguish a disconnected database from a connected database with no matching approved records.
- README and engineering documentation now describe the read-only API and source-backed record behaviour.

### Security and data quality
- Directory SQL remains parameterized and request pagination is capped at 50 rows.
- Public organization responses expose only public city/country names, not street addresses or exact coordinates.
- GET requests never create or modify records.

## [0.3.0] - 2026-12-29

### Added
- PostgreSQL 18 / PostGIS 3.7 database workspace with versioned SQL migrations.
- Source registry, field-level evidence, ingestion history and connector checkpoints.
- Canonical legal entities, organization units/roles/relationships, public office locations and spatial indexes.
- Game catalogue, aliases, platforms, releases, genres and developer/publisher relationships.
- Award programmes and nominations, storefronts and dated public terms, regional store offers, exchanges/securities, market and financial observations, newsroom and monthly reports.
- Transactional PostGIS smoke test, health endpoint and local Docker Compose database service.
- Dedicated database CI job and ADR-0004 for SQL/PostGIS migration policy.

### Changed
- Root workspace includes `packages/*`.
- Local runtime requirement is Node.js 22.18+.
- CI tests the web and database workspaces and synchronizes the lockfile only after successful checks.

### Notes
- No external company/game data or financial values are seeded. Live data connectors remain a later milestone.
