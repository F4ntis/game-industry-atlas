# Industry intelligence modules

## Overview

The dashboard's industry modules are database-backed, read-only views. They do not claim that a connector is collecting fresh data and they do not generate example records. A module reports the database state it can actually read; an empty table remains empty.

The pages are part of the Next.js dashboard and use server-side query services from `@gia/database/operations`. The current milestone adds query, filter and pagination paths for data already imported into PostgreSQL. It does not install or activate third-party data feeds.

## Franchises and game lineage

The Franchises page reads `gia.game_franchises` and `gia.franchise_game_relations`, introduced by migration `004_franchise_graph.sql`.

A franchise record has a canonical name, a stable key, a franchise kind, an optional parent franchise, an optional public website and mandatory source evidence. Each franchise-to-game relation has an explicit relation kind (main entry, sequel, prequel, spin-off, remake, remaster, expansion, collection, crossover or other), optional sequence order and mandatory source evidence.

The public directory requires both the franchise identity evidence and each displayed game relation to have `rights_status = 'allowed'` and a source with `redistribution_status = 'allowed'`. First and latest release dates are derived only from releases whose own evidence and source are also allowed. The page never groups games based on title similarity, shared publisher or an inferred universe.

The query service returns the number of source-backed related games and the relation types represented. It is read-only: the dashboard does not create franchise records or relationships. A future curator/import workflow will be needed to maintain the graph.

## Release calendar

The Release calendar reads `gia.game_releases`, `gia.games`, `gia.platforms`, `gia.countries`, `gia.evidence_records` and `gia.data_sources`.

A release is listed only when its attached evidence is explicitly marked `allowed` and the source permits redistribution. The view preserves the release status and date precision. A missing date appears as “Date not announced”; it is never filled from a planned or inferred date.

Search accepts a game or platform name. The status filter supports the schema's announced, confirmed, early access, released, delayed, cancelled and unknown values.

## Awards and recognition

The Awards & recognition page reads award programmes, editions, categories and nominations. It includes a nomination only when its evidence record and source permit redistribution. The programme index includes only programmes with at least one such source-backed nomination.

The view distinguishes winner, nominee, runner-up, shortlist, honourable mention and other outcomes. It does not infer a winner from a shortlist or create results from a ceremony announcement.

## Stores and distribution

The store directory reads `gia.storefronts`. A store is listed only when it has a public terms record whose source and evidence both permit redistribution, or an approved field-evidence record for its name / website from an allowed source.

The public revenue-share column is based only on `public_terms = true` terms with `terms_kind = 'revenue_share'`, an allowed evidence record and an allowed source. The UI shows the recorded percentage and revenue-share basis; it does not generalise one store's terms to every country, developer or contract. Private terms and private contract details are not shown.

Store offers and regional prices are represented in the database schema but are not yet surfaced as a price-comparison view.

## Financial insights

The financial view reads `gia.financial_observations` with its attached evidence and source. Both evidence and source must explicitly allow redistribution.

Each row preserves the measurement kind: actual, estimate, forecast, range or not disclosed. The UI does not merge these categories or convert them into a single revenue / sales estimate. Currency values retain their original currency code; values are not silently converted. The reporting period is shown when present.

Financial observations currently appear only after an operator or a future connector has inserted a source-backed record. No financial-provider connector, valuation model or currency-conversion feed is activated.

## Public companies and market observations

The public-companies view reads listed securities linked to legal entities and exchanges. A listing is shown only when its listing evidence and source permit redistribution.

The latest market observation is selected only from allowed evidence and allowed sources. Its recorded feed-timing label is preserved (real-time, delayed, end of day, historical or unknown). The application does not label a value “live” unless the provider's recorded timing actually says real-time. A listing can exist with no displayable market observation.

No market-data provider, subscription, trading feed or realtime price refresh has been configured by this work.

## Newsroom and game updates

The Newsroom lists only articles that have `editorial_status = 'published'`, `rights_status = 'allowed'`, allowed evidence and a source that permits redistribution. Pending drafts, rejected items, withdrawn items and unlicensed summaries are not exposed in the public view.

Game updates use the same publication and rights gate, filtered to news records linked to a game. The page shows source publication date when available and does not substitute the detection time for the event date without labelling the field.

This is a read-only publication view. The editorial review workflow, source collectors and duplicate-management UI are not yet implemented.

## Monthly reports

The reports archive lists only records with `publication_status = 'published'`. It displays the report key, reporting period, methodology version and data cutoff. Draft and in-review reports remain out of the public archive.

Automated monthly report generation, metric snapshotting, reviewer approvals and downloadable report exports are future work.

## Shared query behavior

All directory-style views use parameterized SQL, search terms capped at 100 characters and server-side pages capped at 50 rows. Query services accept an injectable database executor so the PostgreSQL/PostGIS smoke tests can run inside a transaction and roll back all fixture data.

The query services use the source-rights fields already stored in the database. A source's presence in the registry or a connector's enabled flag alone is not evidence that a specific fact may be displayed.

## Validation

The database integration smoke test inserts synthetic, source-backed rows for awards, stores, securities, financial observations, a game release, published news and a published report. It exercises each query service and rolls back the transaction. GitHub Actions also runs lint, TypeScript, production build and the repeated PostGIS smoke test.
