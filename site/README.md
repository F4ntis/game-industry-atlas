# GAME INDUSTRY ATLAS — GitHub Pages workspace

The root of this directory is the static dashboard workspace published through GitHub Pages.

The workspace includes all 18 product areas, client-side routing, global search, directory filters, sortable tables, CSV export, interactive MapLibre maps, and device-local record creation, editing and deletion. The original project presentation page is available at [about.html](./about.html).

The checked-in [data/snapshot.json](./data/snapshot.json) is an empty static fallback. With the `GIA_DATABASE_URL` repository secret configured, GitHub Actions publishes a new rights-cleared public snapshot every 30 minutes. The browser remains static and reads that JSON file only. Local records are stored separately and never enter the public snapshot automatically.

GitHub Pages does not run the canonical Next.js API, PostgreSQL/PostGIS database or ingestion worker. See [GitHub Pages architecture](../docs/engineering/GITHUB_PAGES.md) for the deployment boundary and backend requirements.


## Desktop app and offline support

The Pages workspace is installable as a browser-managed PWA after the Pages deployment is available. The manifest and service worker use paths relative to this project site, so the app stays scoped to `/game-industry-atlas/`.

The service worker caches the public application shell and last valid static snapshot only. The client polls for new snapshot versions every 30 minutes while the app is visible and supports a manual **Refresh data** action. Locally created records are stored separately in browser/WebView local storage, not in the service-worker cache. Clearing browser or app storage can remove them, so export a JSON backup. Live shared data, sign-in and protected moderation still require a separately hosted backend. Map tiles require a network connection. See the [product and delivery plan](../docs/product/GITHUB_PAGES_PRODUCT_PLAN.md) and [PWA deployment notes](../docs/engineering/GITHUB_PAGES.md).

