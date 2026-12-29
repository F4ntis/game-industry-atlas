# Changelog

All notable project changes are recorded here. This project follows Keep a Changelog conventions where practical.

## [0.2.1] - 2026-12-29

### Added
- Committed npm v3 lockfile for reproducible workspace installs.

### Changed
- CI uses `npm ci` and read-only repository permissions.

## [0.2.0] - 2026-12-29

### Added
- First responsive Next.js dashboard UI scaffold under `apps/web`.
- Desktop sidebar, mobile navigation and global section search.
- Overview dashboard with explicit empty states and a clearly labelled illustrative map preview.
- Route scaffolds for company, geography, games, finance, markets, storefront, awards, newsroom and data operations modules.
- Web lint, typecheck and production-build GitHub Actions workflow.
- Optimized project logo copied to the web runtime.

### Changed
- Root README and implementation status now distinguish implemented UI from planned integrations.
- Asset register documents the logo's documentation and web-runtime paths.

### Notes
- No live data, database, MapLibre map, worker or external connector is claimed as implemented.

## [0.1.0] - 2026-12-29

### Added
- Audited product specification and architecture decision records.
- Documentation validation script and GitHub Actions workflow.
- Public contribution, security, data-rights and asset-provenance guidance.
- User-supplied project logo and AGPL-3.0-only application-code licence.
