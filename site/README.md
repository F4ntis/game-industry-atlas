# GAME INDUSTRY ATLAS — GitHub Pages workspace

The root of this directory is the static dashboard workspace published through GitHub Pages.

The workspace includes all 18 product areas, client-side routing, search across module names and published records, directory filters, sortable tables, CSV export, source status, ingestion activity views and an interactive MapLibre basemap. The original project presentation page is available at [about.html](./about.html).

The published JSON snapshot lives at [data/snapshot.json](./data/snapshot.json). It is deliberately explicit about being a static preview and currently contains no reviewed studio, game or location records. Record search, sorting and CSV export become active when verified data is published into this snapshot; the module navigation and map controls remain available.

GitHub Pages does not run the canonical Next.js API, PostgreSQL/PostGIS database or ingestion worker. See [GitHub Pages architecture](../docs/engineering/GITHUB_PAGES.md) for the deployment boundary and backend requirements.


## Desktop app and offline support

The Pages workspace is installable as a browser-managed PWA after the Pages deployment is available. The manifest and service worker use paths relative to this project site, so the app stays scoped to `/game-industry-atlas/`.

The service worker caches the public application shell and last valid static snapshot only. It never caches authenticated requests or API mutations. Live data, sign-in and third-party map tiles require a network connection. See the [product and delivery plan](../docs/product/GITHUB_PAGES_PRODUCT_PLAN.md) and [PWA deployment notes](../docs/engineering/GITHUB_PAGES.md).

