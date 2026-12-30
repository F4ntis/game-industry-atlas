# Database foundation — milestone 0.3.0

## Runtime

- PostgreSQL 18.
- PostGIS 3.7.
- Node.js 22.18+.
- Node `pg` driver 8.23.1.
- SQL migrations in `packages/database/migrations`.

The local Docker image is `postgis/postgis:18-3.7`. PostgreSQL 18 uses `/var/lib/postgresql` as its default volume path in the current PostGIS image line. Review the image's upgrade notes before changing major database or PostGIS versions.

## Run locally

1. Copy `.env.example` to `.env.local`.
2. Start the database: `docker compose up -d database`.
3. Install packages: `npm ci`.
4. Apply migrations: `npm run db:migrate`.
5. Check applied migrations: `npm run db:status`.
6. Run transactional integration tests: `npm run db:test`.
7. Start the web app: `npm run dev`.

The smoke test creates synthetic rows inside one transaction and always rolls it back. It does not seed the development database.

## Schema boundaries

| Area | Tables | Purpose |
|---|---|---|
| Geography | `countries`, `admin_regions`, `cities` | ISO identifiers, administrative hierarchy and city centroid |
| Source governance | `data_sources`, `evidence_records`, `field_evidence` | Provenance, rights and field-level verification |
| Ingestion | `data_ingestion_runs`, `source_checkpoints`, `source_import_candidates` | Retry-safe import history, connector cursors and human-reviewed discovery candidates |
| Organizations | `legal_entities`, `organization_units`, `organization_roles`, `organization_relationships` | Legal companies, studio/label units and relations |
| Offices | `organization_locations` | Public business locations, coordinates and precision |
| Games | `games`, `game_aliases`, `platforms`, `game_releases`, `game_organization_roles`, `genres` | Catalogue, release dates and company roles |
| Awards | `award_programs`, `award_editions`, `award_categories`, `award_nominations` | Award history by ceremony year and category |
| Stores | `storefronts`, `storefront_terms`, `store_offers` | Stores, dated public terms and observed regional offers |
| Markets | `market_exchanges`, `listed_securities`, `market_observations` | Issuers, exchange listings and timestamped market observations |
| Finance | `financial_observations` | Actuals, estimates, forecasts, ranges and undisclosed amounts |
| Editorial | `news_items`, `news_entity_relations`, `monthly_industry_reports` | Source-linked newsroom and monthly report metadata |
| Audit | `entity_change_events`, `external_identifiers` | Change history and external IDs |

## Data-quality rules

- Important public facts require an evidence record and a field-evidence link.
- Evidence tracks source publication time separately from the time it was observed.
- Source rights and raw retention are explicit. Unknown rights are not treated as permission.
- Market observations require a source-evidence record and a feed-timing label.
- Financial values distinguish actual, estimate, forecast, range and not-disclosed states.
- Award nominations require evidence and a single recipient type.
- Store terms record effective dates and the methodology/basis of revenue-share numbers.
- Office coordinates include precision and public-visibility fields. Never add private home addresses.
- Automatically discovered companies are stored in `source_import_candidates`, not in public organization tables.
- Candidate refreshes preserve approved/rejected/duplicate review decisions and reviewer notes.
- The schema contains no fabricated seed companies, games, awards, market prices or financial amounts.

## Migration policy

1. Migration names use `NNN_short_description.sql`.
2. The runner acquires an advisory lock before reading or applying migrations.
3. SHA-256 checksums detect edits to previously applied migrations.
4. Each migration and its tracking row are committed in the same transaction.
5. Never edit a migration after it has been applied; add a new migration.
6. Do not put large third-party payloads, copyrighted article text or unlicensed artwork into the database.
7. For destructive data/schema changes, document backup and rollback/recovery steps in the PR.

## Current limitations

The Wikidata discovery worker can stage video game developer and publisher candidates into a review inbox. It does not automatically create public studios, company profiles, office locations or map markers. Country/game datasets, other source connectors, authenticated review UI, production scheduling, backups and replicas remain separate milestones.
