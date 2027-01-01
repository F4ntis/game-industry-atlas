# Organization and game detail profiles

## Routes

- `/developers/{slug-or-id}` — developer profile; the record must have the developer role.
- `/publishers/{slug-or-id}` — publisher profile; the record must have the publisher role.
- `/organizations/{slug-or-id}` — general organization profile.
- `/games/{slug-or-id}` — game profile.

The first column in the developer, publisher and game directories links to the corresponding detail page. Canonical slugs are preferred; UUID identifiers are supported as stable fallbacks. Related organization records can also be opened without a role filter through the general organization profile lookup.

## Organization profiles

The server query service `getOrganizationProfile` assembles:
- public organization identity, unit type and operating status; parent-organization links appear only when `parent_organization_unit_id` has approved field evidence, evidence redistribution rights are allowed, and any required attribution text is present;
- legal entity fields and jurisdiction;
- only descriptions, websites and founded/closed dates whose field evidence is approved and whose source and evidence permit redistribution;
- public office locations that meet the map publication rules, shown only at city/country level;
- developer/publisher game credits and corporate relationships with allowed evidence.

The profile does not select or return street addresses, postal codes or exact coordinates. A location appears only when it is marked public, has a known coordinate precision and coordinates, has an allowed evidence record and redistribution source, has attribution text when required, and has approved field evidence for its coordinates.

## Game profiles

The server query service `getGameProfile` assembles:
- canonical title, game type, development status and source-verified announcement date;
- description and official website only when their field evidence is approved and source/evidence redistribution is allowed;
- source-backed aliases and genres;
- developer/co-developer/publisher credits;
- region- and platform-specific releases;
- source-backed franchise membership, requiring evidence for both the franchise identity and game relation.

The page keeps release date precision and statuses. It does not derive dates from announcement text or infer developer credits, genres or franchise membership from title similarity.

## Evidence presentation

Displayed relations and classifications include a link to the source evidence used by the query, including parent-organization links. For parent-organization links, the stored attribution text is displayed alongside the source link when the source requires it. Parent pointers without approved field evidence and allowed evidence/source redistribution rights are omitted. These are source links, not a claim that the source itself was independently verified beyond the stored evidence and rights checks. The UI distinguishes missing data from evidence-backed data and does not fill unavailable fields with estimates.

## Validation

The database smoke test uses synthetic studio/game records inside a rollback transaction. It tests slug lookup, developer/publisher role gating, the general organization lookup for a role-free organization, parent-link evidence and rights gating, public city-level locations, credits, genres, aliases, releases and franchise membership.
