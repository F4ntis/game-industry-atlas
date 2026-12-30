# GitHub Pages product and delivery plan

**Status:** architecture baseline prepared; the full visual rebuild has not started.  
**Decision:** GitHub Pages is the public static application and installable PWA. The existing Next.js application, PostgreSQL/PostGIS database and worker stay on server hosting.

## 1. Product goal

Deliver one coherent GAME INDUSTRY ATLAS experience that:
- opens reliably at `https://f4ntis.github.io/game-industry-atlas/`;
- works on desktop, tablet and mobile without root-domain assumptions;
- can be installed from Edge or Chrome as a desktop app;
- exposes every public product area through working navigation, search, filters, records and maps;
- displays real data only when it has passed evidence, review and redistribution-rights checks;
- preserves the existing authenticated review and publishing workflows rather than simulating them in browser code.

The website must never display placeholder figures as real industry data. Empty, delayed or unavailable data must be labelled honestly.

## 2. Hosting boundary: what GitHub Pages can and cannot do

GitHub Pages serves static HTML, CSS, JavaScript and files produced by a build workflow. It does not run the Next.js server, request-dependent API handlers, PostgreSQL/PostGIS queries or background workers.

| Product capability | GitHub Pages | Required runtime |
| --- | --- | --- |
| Dashboard, navigation and all public module pages | Yes | Static files |
| Client-side search and filters | Yes, over the published snapshot | Static files |
| Public organization, game, country and city directories | Yes, over approved snapshot records | Backend for live SQL search and pagination |
| Public profiles, release calendar, awards, franchises, storefront terms, finance, markets, newsroom and reports | Yes, as read-only published data | Backend for current/live queries |
| Interactive MapLibre map | Yes | Browser + external tile/style service; reviewed coordinates in snapshot |
| Source-status and public activity summaries | Yes, as a safe public summary | Backend for live operational state |
| GitHub sign-in, user roles and access control | No | Next.js/Auth.js server + PostgreSQL |
| Candidate review, source governance, field proposals, newsroom moderation and publication | No | Protected Next.js API + PostgreSQL |
| IGDB/Wikidata/official-site discovery and scheduled imports | No | Worker + provider credentials + PostgreSQL |
| Audit history and transactional writes | No | Next.js API + PostgreSQL |

**Important:** a static export of the complete current Next.js application is not the solution. The app contains request-dependent authentication, protected API routes and database operations. Moving it to static-only output would remove those server capabilities.

## 3. Recommended runtime architecture

### Public application

Keep `site/` as the GitHub Pages publishing directory. It owns:
- the public dashboard shell and module navigation;
- browser-side search, sorting and filters;
- read-only directories and profiles backed by a versioned JSON snapshot;
- public release, award, franchise, market, store, newsroom and report views;
- the MapLibre experience and reviewed public location markers;
- PWA manifest, service worker, icons and offline fallback.

All asset paths must be relative to the project site (for example `./assets/app.css`), not assumed to start at `/`. Keep hash-based client routes or provide a tested static 404 fallback so a refresh does not produce a missing page.

### Server-backed application

Keep `apps/web` as the canonical server application:
- run the existing Next.js application on a Node.js host;
- keep Auth.js/GitHub OAuth and protected API routes on that server;
- connect it to a managed PostgreSQL 18 / PostGIS 3.7 database;
- run `apps/worker` as a separately scheduled/managed process;
- store provider credentials and production secrets only in the server/worker environments.

The first complete release should link protected workspaces to the hosted Next.js application. Do not copy moderation controls into Pages unless they call a real protected API. Never put OAuth secrets, database credentials, admin tokens or role decisions in static JavaScript.

A later single-origin experience may use a project-owned custom domain and an edge gateway to route static requests to Pages and API requests to the Node host. This is a separate infrastructure milestone: it avoids relying on cross-site session cookies between the default `github.io` site and an unrelated API domain. Do not make that proxy a prerequisite for the first public release.

## 4. Public data contract and publishing

The browser reads a versioned, public-only snapshot. The publishing pipeline must:
1. query only canonical public records and fields;
2. include only approved evidence whose current source policy permits display and redistribution;
3. exclude pending/rejected candidates, private moderation queues, account details, audit-only diagnostics, raw provider payloads and secrets;
4. validate every record and relationship against a versioned schema;
5. add `schemaVersion`, `generatedAt`, `snapshotVersion` and clear data-mode metadata;
6. publish atomically so a failed export never replaces the last known-good snapshot;
7. retain the last good snapshot when the database or a provider is unavailable.

The current `site/data/snapshot.json` is deliberately a `static-preview` with empty catalogue arrays. It must remain that way until reviewed records exist. A workflow must not fabricate seed studios, games, offices, market observations or awards to make the dashboard look populated.

Large catalogues should not be loaded as one unbounded JSON file. Split snapshots by domain or add bounded public API queries after measuring the real dataset size. Keep the public snapshot small enough for quick first load and offline caching.

## 5. Desktop installation and offline behaviour

Provide two desktop entry points:

**Native Windows application**
- The Tauri 2 wrapper in `apps/desktop/` bundles the public `site/` workspace and produces an NSIS `.exe` setup installer for 64-bit Windows.
- The installer uses a current-user install by default and installs the WebView2 runtime through its bootstrapper if needed.
- Users download the latest `GAME-INDUSTRY-ATLAS-Setup.exe` from GitHub Releases and launch the app from the Windows Start menu.
- The application contains the public static interface and published snapshot; it does not bundle Next.js, PostgreSQL, credentials or workers.
- Map styles/tiles and server-connected features still need internet access. Automatic desktop updates and code signing are later release-hardening tasks.

**Browser PWA**
- Users may still install the GitHub Pages website from Microsoft Edge or Google Chrome.
- The service worker caches the same-origin public app shell and last valid public snapshot.
- Live backend requests, OAuth, protected moderation and third-party map tiles remain online-only.
- Authenticated API responses, mutation requests, third-party tiles and private data must never be cached.

The PWA and native application are distribution shells for the public interface; neither replaces the separately hosted backend.

## 6. User experience requirements

### Public modules

Every module in the navigation must have a purposeful page, not just a generic list of proposed capabilities. Each page needs:
- a concise description of what its records represent;
- a visible data status (live, published snapshot, delayed, empty or unavailable);
- working search and filters appropriate to that domain;
- a useful empty state that explains what is missing and why;
- links from directory rows to the relevant public profile;
- keyboard-accessible controls, visible focus, semantic headings and reduced-motion support.

The global search should find both modules and actual published records. Directory filtering must operate on real snapshot/API fields, not just a hard-coded list of page names. Map filters, clustering, point details and attribution must stay in sync with the same rights-cleared public data.

### Protected workflows

Keep protected routes and actions on the authenticated server application until an end-to-end session design has been verified. This includes:
- account access and role administration;
- external candidate review and canonical publication;
- game-lineage moderation;
- source registry, rights review and connector activation;
- official-page review and field proposals;
- newsroom review and publication.

The public Pages experience may link to these server-backed workspaces. It must never show an enabled moderation button that cannot complete a protected server transaction.

## 7. Build, routing and performance rules

- Build the site artifact from `site/` only; do not copy `.env`, database files, worker code or private build output.
- Keep GitHub Pages' project base path `/game-industry-atlas/` in tests and generated metadata.
- Use relative URLs for local CSS, JavaScript, images, manifest, worker and snapshot resources.
- Pin external library versions and keep map attribution visible.
- Use lazy loading for expensive views and map initialization; avoid blocking the first render on map tiles.
- Cache only same-origin public files in the service worker. Never intercept `/api/` requests or mutation methods.
- Use explicit snapshot versions and cache invalidation; preserve a usable previous snapshot on fetch failure.
- Keep the 404 page and sitemap in sync with the public routes.
- Do not depend on Next.js server features from the Pages workflow.

## 8. Security, privacy and data rights

- All protected actions must be authorized on the server on every request.
- Static files are public forever once deployed; treat every snapshot field as public and redistributable.
- Never add credentials or private user/reviewer information to `site/`.
- Re-check evidence, source policy and redistribution rights at publication time, not only at ingestion time.
- Do not store authenticated or sensitive responses in the PWA cache.
- Keep provider rate limits, robots rules, attribution and retention policies in the worker/backend, not in client-side controls.
- Treat external source text as untrusted input.

## 9. Test and release gates

### Static/PWA checks

- Validate HTML references, manifest JSON, icon files, worker registration, worker scope and snapshot schema.
- Run `node --check` for every browser JavaScript entry point.
- Verify every internal asset and PWA URL works below `/game-industry-atlas/`.
- Test the initial online load, reload, offline app-shell launch and stale-snapshot fallback.
- Verify the service worker does not cache API/auth/mutation responses or external tiles.
- Run browser smoke tests at desktop and mobile breakpoints; check navigation, keyboard use, directory filters, map fallback and all module routes.
- Verify the install flow and app icon in current Chrome and Edge releases.

### Backend/integration checks

- Keep lint, TypeScript, production build, migration and PostgreSQL/PostGIS integration tests green.
- Test GitHub OAuth callback/return URLs, pending and active accounts, role enforcement and account suspension.
- Test every protected mutation against unauthenticated, insufficient-role, cross-origin and stale/conflicting requests.
- Verify snapshot publication excludes unreviewed, private and rights-blocked data.
- Verify a failed export leaves the previous public snapshot intact.

### Definition of done

The release is complete only when:
1. the Pages URL serves the whole public application without broken project-base paths;
2. every public module has working navigation and real data behaviour or a clearly explained empty state;
3. the PWA installs on desktop and its documented offline behaviour is verified;
4. all protected capabilities are reachable through a real authenticated server workspace;
5. no private data, secrets, unreviewed claims or disallowed assets are published;
6. CI validates the exact artifact that is deployed.

## 10. Delivery phases

| Phase | Scope | Exit condition |
| --- | --- | --- |
| 0. Architecture | This plan, hosting boundary, data contracts and feature matrix | Constraints and ownership are documented |
| 1. Desktop application | Tauri Windows installer, GitHub Release asset, PWA and README download guide | Windows installer build and launch smoke test pass |
| 2. Public website | Refine the public interface and complete each module using the snapshot contract | All public routes, search, filters and map work |
| 3. Backend hosting | Deploy Next.js, PostgreSQL/PostGIS and worker with production secrets | Health checks, OAuth and protected APIs work |
| 4. Integration | Publish approved snapshots and connect public/live API reads; link protected workspaces | End-to-end public and privileged journeys work |
| 5. Release hardening | Browser, accessibility, offline, security, data-rights and performance checks | Definition of done is met |

**Implementation order:** complete the plan and PWA foundation first. Do not begin a broad redesign of the dashboard until the static/backend boundary and public snapshot contract in this document are followed.
