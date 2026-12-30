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
7. Optionally import the pinned country reference dataset after manually approving its source policy: `npm run db:seed:countries`.
8. Start the web app: `npm run dev`.

The smoke test creates synthetic rows inside one transaction and always rolls it back. It does not seed the development database. The country reference importer is a separate, optional operation and does not run migrations or approve source rights automatically.

## Schema boundaries

| Area | Tables | Purpose |
|---|---|---|
| Geography | `countries`, `country_reference_evidence`, `admin_regions`, `cities` | ISO identifiers, country-field provenance, administrative hierarchy and city centroid |
| Source governance | `data_sources`, `evidence_records`, `field_evidence` | Provenance, rights and field-level verification |
| Ingestion | `data_ingestion_runs`, `source_checkpoints`, `source_import_candidates` | Retry-safe import history, connector cursors and human-reviewed discovery candidates |
| Organizations | `legal_entities`, `organization_units`, `organization_roles`, `organization_relationships` | Legal companies, studio/label units and relations |
| Offices | `organization_locations` | Public business locations, coordinates and precision |
| Games | `games`, `game_aliases`, `platforms`, `game_releases`, `game_organization_roles`, `genres`, `game_lineage_relations` | Catalogue, release dates, company roles and reviewed directed game-to-game relations |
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
- Country reference fields link to a pinned source snapshot and its SHA-256 evidence record.
- Re-imports are idempotent; conflicting country rows without prior provenance from the same source are blocked instead of overwritten.
- The country snapshot supplies ISO codes, English names and primary continent labels only; it does not create borders, map points, population values or administrative/city records.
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

The Wikidata discovery worker can stage video game developer and publisher candidates into a review inbox. Country reference data can be imported separately after a human approves the pinned MIT source policy. The importer does not automatically seed a production database, infer borders or create map markers. Game datasets, other source connectors, full user accounts and role management, production tile hosting, backups and replicas remain separate milestones.

## Game lineage

Game-to-game relationships are stored as directed, evidence-backed edges. The relation kind describes the target game relative to the source game. Public game profiles show only approved relations with an enabled, reviewed source and explicitly allowed evidence rights. Pending, rejected and rights-blocked relations remain hidden; no relations are inferred from title similarity or franchise membership.
