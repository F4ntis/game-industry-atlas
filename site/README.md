# GAME INDUSTRY ATLAS — GitHub Pages workspace

The root of this directory is the static dashboard workspace published through GitHub Pages.

The workspace includes all 18 product areas, client-side routing and search, directory filter controls, source status, ingestion activity views and an interactive MapLibre basemap. The original project presentation page is available at [about.html](./about.html).

The published JSON snapshot lives at [data/snapshot.json](./data/snapshot.json). It is deliberately explicit about being a static preview and currently contains no unverified studio, game or location records.

GitHub Pages does not run the canonical Next.js API, PostgreSQL/PostGIS database or ingestion worker. See [GitHub Pages architecture](../docs/engineering/GITHUB_PAGES.md) for the deployment boundary and backend requirements.
