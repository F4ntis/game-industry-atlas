# Implementation status

## Current milestone: dashboard UI scaffold

### Completed
- [x] Public repository and audited product specification.
- [x] Architecture decisions and data-rights documentation.
- [x] User-supplied project logo registered and copied to the web runtime.
- [x] Next.js App Router workspace manifest and configuration.
- [x] Committed npm v3 lockfile and reproducible `npm ci` installation.
- [x] Responsive dashboard shell and navigation groups.
- [x] Global section search with `Ctrl/Cmd + K`.
- [x] Overview dashboard with explicit no-live-data states.
- [x] Route scaffolds for all first-level product modules.
- [x] Local documentation and TypeScript syntax validator.
- [x] GitHub Actions workflow for lint, typecheck and production build.

### Not implemented yet
- [ ] PostgreSQL + PostGIS schema and migrations.
- [ ] Live MapLibre integration and licensed tile provider.
- [ ] Company / studio / game domain services and data access layer.
- [ ] IGDB / Steam / official-source connectors.
- [ ] Background worker and ingestion queue.
- [ ] Awards, storefront, market data and financial integrations.
- [ ] Newsroom and monthly report workflow.
- [ ] Authentication and administration.

The user interface intentionally displays empty states and em dashes until verified data is available. The map is labelled illustrative and must not be interpreted as a live geographic visualization.
