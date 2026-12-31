# Data licensing and provenance policy

This document is a policy register, not a blanket licence for all data displayed by GAME INDUSTRY ATLAS.

## Core rule

The licence of the application code does not change the rights attached to external datasets, APIs, market feeds, map tiles, company marks, game artwork, screenshots, trailers, articles or store listings.

For every source, record:

- provider and canonical source URL;
- applicable API terms and licence version/date checked;
- permitted operations: fetch, store, display, aggregate, export and redistribute;
- required attribution;
- rate limits and polling rules;
- cache/retention restrictions;
- whether commercial use is permitted and under what conditions;
- whether user-facing display or redistribution requires a separate agreement;
- responsible connector owner and last legal/terms review date.

## Field-level provenance

Important facts must link to source evidence. When a provider forbids storing raw payloads, store only the minimum permitted fields plus an external identifier, canonical URL, observation timestamp and a hash if allowed. Do not use a raw-payload archive as a workaround for provider terms.

## Known source categories

| Source category | Policy |
|---|---|
| countries-list 3.4.1 | The optional country-reference importer uses the pinned MIT-licensed Annexare Countries List package for ISO alpha-2/alpha-3 codes, English names and primary continent labels. The importer records the exact package version, a normalized dataset SHA-256 and field-level provenance. Its source registry entry starts disabled with unknown redistribution status; an operator must review and explicitly approve the source policy before import. The dataset does not supply political-recognition status, borders, coordinates, population or UN subregions. Preserve the MIT notice and attribution to Annexare Studio. |
| Wikidata | Structured Wikidata data is CC0 1.0. The discovery worker uses the WDQS v2 endpoint, stores QIDs, canonical entity URLs, observation/evidence metadata and a normalized candidate hash, and does not retain raw query responses. New organization records remain in a review inbox; CC0 licensing does not guarantee factual accuracy or imply endorsement. Respect endpoint usage guidance and the project's conservative request pacing. |
| OpenStreetMap | Follow ODbL attribution and database share-alike requirements where applicable; use a tile provider whose usage policy supports the application scale. |
| OpenFreeMap / OpenMapTiles | The current map uses the public OpenFreeMap style/tiles. Display `OpenFreeMap © OpenMapTiles · Data from OpenStreetMap`; re-check current Terms of Service, attribution and no-SLA status before production. Map tiles remain third-party content, not part of the application-code licence. |
| MapLibre GL JS | Runtime map renderer is pinned to 6.23.1 and is licensed under BSD-3-Clause; preserve the dependency's licence and notices. |
| IGDB API v4 | The connector uses server-side Twitch application credentials and only requests bounded game/company metadata. Official IGDB documentation states non-commercial API use is under the Twitch Developer Service Agreement and points monetized projects to a commercial partnership; the FAQ describes attribution requirements. The registry row is seeded disabled with unknown redistribution status. An operator must check current terms, decide whether the project's use is non-commercial/partner-approved, and explicitly review/enable the source before any staging. The worker stores no raw API response, artwork, logos, screenshots, trailers or long descriptions. Candidate fields remain research hints until first-party verification. See [IGDB discovery](docs/engineering/IGDB_DISCOVERY.md). |
| Steam APIs | Follow Steam Web API / Steamworks terms and endpoint-specific access. Partner-only sales reports are not a public global sales feed. |
| SEC EDGAR | The submissions and XBRL Company Facts APIs are publicly accessible without an API key. Identify automated requests with a descriptive User-Agent and contact email, and respect the SEC fair-access ceiling. The GIA connector is a read-only research preview: it does not persist or export facts, shows direct filing links and SEC attribution, and requires a separate rights/terms review before future storage, aggregation, export or republication. See [SEC EDGAR financial lookup](docs/engineering/SEC_EDGAR.md). |
| Market data | Confirm display and redistribution rights separately for realtime, delayed and end-of-day data. |
| Company registries and filings | Respect source terms, jurisdictional conditions and personal-data minimization. |
| Awards and event results | Prefer official organizer archives; record edition, category, year and exact result. |
| News | Store metadata and original summaries; do not republish full articles or scrape restricted content. |
| Store listings and fees | Confirm whether automated collection, storage, price history and redistribution are permitted. |
| Logos and game media | Treat as third-party or owner-provided assets with separate rights; do not assume open licensing. |

## Publication gate

A source cannot feed a public collector until its rights record is reviewed. If rights are unknown, disable storage/export and keep the connector in research or local-only mode. If an asset's redistribution rights are unclear, do not add it to the public repository or public CDN.