# GAME INDUSTRY ATLAS — GitHub Pages workspace

The root of this directory is the static dashboard workspace published through GitHub Pages.

The workspace includes all 18 product areas, client-side routing, global search, directory filters, sortable tables, CSV export, interactive MapLibre maps, and device-local record creation, editing and deletion. The original project presentation page is available at [about.html](./about.html).

The published JSON snapshot lives at [data/snapshot.json](./data/snapshot.json). It currently contains no reviewed studio, game or location records. The local workspace can still be used to create private records saved in this browser or Windows app. Use **Export JSON** to back them up and **Import JSON** to move them to another device. Local entries are not synchronized, publicly visible or automatically verified.

GitHub Pages does not run the canonical Next.js API, PostgreSQL/PostGIS database or ingestion worker. See [GitHub Pages architecture](../docs/engineering/GITHUB_PAGES.md) for the deployment boundary and backend requirements.


## Desktop app and offline support

The Pages workspace is installable as a browser-managed PWA after the Pages deployment is available. The manifest and service worker use paths relative to this project site, so the app stays scoped to `/game-industry-atlas/`.

The service worker caches the public application shell and last valid static snapshot only. Locally created records are stored separately in browser/WebView local storage, not in the service-worker cache. Clearing browser or app storage can remove them, so export a JSON backup. Live shared data, sign-in and protected moderation still require a separately hosted backend. Map tiles require a network connection. See the [product and delivery plan](../docs/product/GITHUB_PAGES_PRODUCT_PLAN.md) and [PWA deployment notes](../docs/engineering/GITHUB_PAGES.md).

