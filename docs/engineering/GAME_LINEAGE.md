# Game lineage relations

## Scope

Game lineage is a directed relation between two canonical game records. It supplements franchise membership; it does not replace it. A franchise describes shared grouping, while a lineage edge describes a specific relationship between a source title and a target title.

## Relationship direction

The relation kind always describes the target game relative to the source game. For example, a row with source \`Game A\`, target \`Game B\` and kind \`sequel\` means that Game B is a sequel of Game A.

Supported relation kinds:
- \`sequel\`
- \`prequel\`
- \`spin_off\`
- \`remake\`
- \`remaster\`
- \`expansion\`
- \`crossover\`
- \`spiritual_successor\`
- \`same_universe\`
- \`other\`

The schema rejects self-relations and duplicate combinations of source, target and relation kind. Pending and rejected edges remain in the research store but are not returned by the public game-profile query.

## Publication requirements

A relation is shown on both linked game profiles only when:
- its review status is \`approved\`;
- its evidence record has \`rights_status = 'allowed'\`;
- the source is enabled;
- the source redistribution policy is explicitly \`allowed\`; and
- the source policy has a review timestamp.

The read model links the source evidence, game title and canonical profile slug. The UI distinguishes outgoing edges (the linked target is the stated relation of this game) from incoming edges (this game is the stated relation of the linked source title).

This release adds the storage and public read path. It does not guess lineage from similar names, franchise membership, release dates or AI output. No automatic game relation is seeded. A protected operator curation UI and bulk import connector remain future work.

## Database operations

Migration: \`007_game_lineage_relations.sql\`.

The table uses \`review_status = 'pending'\` by default. An approved relation must have \`reviewed_at\`; a pending relation must not. The evidence record is mandatory and immutable via the foreign key. Use a reviewed, enabled source and rights-cleared evidence before approving a relation.

## Testing

The database smoke test covers:
- approved outgoing and incoming visibility;
- pending relationship suppression;
- approved relation with unknown evidence rights suppression;
- self-relation rejection; and
- full migration-order validation.
