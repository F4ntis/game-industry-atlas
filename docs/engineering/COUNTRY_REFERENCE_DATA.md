# Country reference data

## Scope and source

The optional importer uses \`countries-list@3.4.1\`, the MIT-licensed Annexare Countries List package:

- Repository: https://github.com/annexare/Countries
- Licence: https://github.com/annexare/Countries/blob/main/LICENSE
- Pinned package: \`countries-list\` version \`3.4.1\`

The snapshot supplies ISO alpha-2 and alpha-3 identifiers, English country/territory names and a primary continent label. The application stores that continent label in \`gia.countries.region_name\`. The source does not provide subregions for this import, so the importer leaves \`subregion_name\` unchanged. It does not supply authoritative political-recognition status, borders, geometry, population, administrative regions, cities or studio locations.

The package includes country/territory codes beyond a narrow list of sovereign states. The import excludes entries explicitly marked \`userAssigned\`; it should not be interpreted as a statement about sovereignty or diplomatic recognition. Review the upstream package data and licence before enabling the importer.

## Rights gate

The first invocation of \`npm run db:seed:countries\` registers source key \`annexare-countries-list\` with:
- licence \`MIT\`;
- attribution to Annexare Studio;
- redistribution status \`unknown\`;
- \`enabled = false\`;
- no policy-review timestamp.

That first run does not write country rows. Review the dataset and \`DATA_LICENSES.md\` before explicitly approving this source. In the controlled database environment, an authorized operator can record that decision with:

\`\`\`sql
UPDATE gia.data_sources
SET enabled = true,
    redistribution_status = 'allowed',
    policy_reviewed_at = now()
WHERE source_key = 'annexare-countries-list';
\`\`\`

Only after this source policy has been reviewed and approved will the importer write records. The seed script never changes these policy fields and never interprets the existence of an MIT licence as automatic approval of data accuracy or deployment suitability.

## Run locally

Apply schema changes separately:

\`\`\`bash
npm run db:migrate
npm run db:status
\`\`\`

Register the source or import the snapshot:

\`\`\`bash
npm run db:seed:countries
\`\`\`

The importer verifies the installed package version, normalizes and sorts the input, computes a SHA-256 hash of the normalized dataset, stores one evidence record per version/hash and records field-level evidence for the ISO codes, English name and continent. Each run is stored in \`gia.data_ingestion_runs\`; the latest successful version/hash is stored in \`gia.source_checkpoints\`.

Re-running an identical snapshot creates no duplicate evidence links and skips unchanged countries. A later snapshot may update countries already managed by this same source. If a country already exists with different values but has no prior evidence from this source, the importer aborts the transaction and requires provenance reconciliation rather than silently overwriting the existing record. Countries missing from a newer snapshot are not deleted.

The importer does not run migrations, enable the source, approve rights, add map geometry, or create cities, regions, studio locations or public map points.

## Data-quality boundaries

- The continent label is a grouping field; it is not a subregion or an administrative region.
- The package's English names and ISO code mapping are imported as reference data with explicit source provenance.
- No inferred capital, official language, currency, borders, population or legal status is imported by this workflow.
- The presence of an ISO code does not establish that a territory is a sovereign state.
- Country reference data and public studio-location data remain separate: a country's presence in this table never creates an office or a map marker.
