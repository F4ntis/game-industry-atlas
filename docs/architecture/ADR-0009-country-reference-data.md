# ADR-0009: Optional, source-approved country reference data

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

Country directory views depend on \`gia.countries\`, but the repository intentionally avoids fabricated seed rows. The atlas needs a repeatable reference-data import with auditable provenance, while preserving the rule that an open licence does not automatically establish factual accuracy or permission for every intended use.

## Decision

Use the exact \`countries-list@3.4.1\` package from Annexare Countries as an optional input. Import ISO alpha-2/alpha-3 codes, English names and primary continent labels only. Store the continent in \`region_name\`; do not infer UN subregions, political status, administrative areas, geometry or population.

Register the source with MIT metadata, attribution required, redistribution status \`unknown\` and \`enabled = false\`. An operator must independently review the upstream licence/data and explicitly set the source policy to enabled/allowed with a review timestamp before any country rows are written.

Store the exact source version and normalized dataset SHA-256 in an evidence record. Link each imported country field to that evidence in \`gia.country_reference_evidence\`. Track each import in the standard ingestion-run and source-checkpoint tables.

## Safety and consistency

- The import is opt-in and does not run during migrations or app startup.
- Unknown/unreviewed source policy blocks writes.
- Existing rows with conflicting values and no prior provenance from the same source cause the transaction to abort.
- Only rows previously managed by this source may be updated by its later snapshots.
- Identical snapshots are idempotent.
- Countries absent from a later snapshot are not deleted.
- No country import creates geometry, city records, organization locations or public map points.

## Consequences

The country directory can be initialized from a reproducible reference dataset once an operator approves the source policy. The imported continent grouping must not be presented as a more granular geopolitical or administrative classification. Updating to a different dataset provider or licence requires a separately reviewed source entry and provenance plan.
