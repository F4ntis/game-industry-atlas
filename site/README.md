# GAME INDUSTRY ATLAS — GitHub Pages workspace

The root of this directory is the static dashboard workspace published through GitHub Pages.

The workspace includes all 18 product areas, client-side routing, search across module names and published records, directory filters, sortable tables, CSV export, source status, ingestion activity views and an interactive MapLibre basemap. The original project presentation page is available at [about.html](./about.html).

The published JSON snapshot lives at [data/snapshot.json](./data/snapshot.json). It is deliberately explicit about being a static preview and currently contains no reviewed studio, game or location records. Record search, sorting and CSV export become active when verified data is published into this snapshot; the module navigation and map controls remain available.

The detailed [website specification](../docs/product/GITHUB_PAGES_WEBSITE_SPEC.md) documents the navigation, modules, snapshot contract, map, PWA, security and acceptance criteria.

GitHub Pages does not run the canonical Next.js API, PostgreSQL/PostGIS database or ingestion worker. See [GitHub Pages architecture](../docs/engineering/GITHUB_PAGES.md) for the deployment boundary and backend requirements.


## Desktop app and offline support

The Pages workspace is installable as a browser-managed PWA after the Pages deployment is available. The manifest and service worker use paths relative to this project site, so the app stays scoped to `/game-industry-atlas/`.

The Pages build stamps the service-worker cache with its commit SHA. It generates `assets/logo.webp` from the source logo under `docs/product/assets/` before packaging. A worker installation succeeds only after every public shell asset and the validated snapshot have been cached and a completion marker has been written. If any asset, snapshot validation or Cache Storage write fails, the new worker is rejected before takeover and only its incomplete cache is removed; an existing active worker and its cache remain untouched. On a first install, the site remains available online without offline support until a complete install succeeds. HTML, scripts, styles and the JSON snapshot use network-first caching with the last known-good public response as the offline fallback; other same-origin public assets use cache-first. Authenticated requests, API routes, non-GET requests and third-party map tiles are never cached. See the [product and delivery plan](../docs/product/GITHUB_PAGES_PRODUCT_PLAN.md) and [PWA deployment notes](../docs/engineering/GITHUB_PAGES.md).

