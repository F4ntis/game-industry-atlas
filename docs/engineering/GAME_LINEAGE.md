# Game lineage relations

## Scope

Game lineage is a directed relation between two canonical game records. It supplements franchise membership; it does not replace it. A franchise describes shared grouping, while a lineage edge describes a specific relationship between a source title and a target title.

## Relationship direction

The relation kind always describes the target game relative to the source game. For example, a row with source `Game A`, target `Game B` and kind `sequel` means that Game B is a sequel of Game A.

Supported relation kinds:
- `sequel`
- `prequel`
- `spin_off`
- `remake`
- `remaster`
- `expansion`
- `crossover`
- `spiritual_successor`
- `same_universe`
- `other`

The schema rejects self-relations and duplicate combinations of source, target and relation kind. Pending and rejected edges remain in the research store but are not returned by the public game-profile query.

## Publication requirements

A relation is shown on both linked game profiles only when:
- its review status is `approved`;
- its evidence record has `rights_status = 'allowed'`;
- the source is enabled;
- the source redistribution policy is explicitly `allowed`; and
- the source policy has a review timestamp.

The read model links the source evidence, game title and canonical profile slug. The UI distinguishes outgoing edges (the linked target is the stated relation of this game) from incoming edges (this game is the stated relation of the linked source title).

The storage, public read path and protected curation workflow are implemented. The system does not guess lineage from similar names, franchise membership, release dates or AI output. No automatic game relation is seeded. Bulk import and reviewer identity management remain future work.

## Database operations

Migration: `007_game_lineage_relations.sql`.

The table uses `review_status = 'pending'` by default. An approved relation must have `reviewed_at`; a pending relation must not. The evidence record is mandatory and immutable via the foreign key. Use a reviewed, enabled source and rights-cleared evidence before approving a relation.

## Testing

The database smoke test covers:
- approved outgoing and incoming visibility;
- pending relationship suppression;
- approved relation with unknown evidence rights suppression;
- self-relation rejection; and
- full migration-order validation.


## Protected curation workflow

The dashboard route `/lineage-review` provides the protected operator workflow. It uses the server-only `GIA_REVIEW_TOKEN` shared with the organization candidate review tools. The browser keeps the token in component memory and sends it in the bearer authorization header.

The API is `/api/game-lineage`:
- `GET ?lookup=games&q=...` searches canonical game titles and slugs (2–100 characters, maximum 15 results).
- `GET ?lookup=evidence&q=...` searches evidence URLs, source IDs and factual notes (2–200 characters, maximum 15 results).
- `GET ?status=pending|approved|rejected|all` lists up to 200 relationships with game titles and their evidence/source policy state. The UI includes a status filter and displays saved review notes/timestamps for completed decisions.
- `POST` creates a pending relationship using selected game and evidence UUIDs.
- `PATCH` changes one pending relationship to approved or rejected and accepts an optional review note.

Creation does not publish or expose a relationship. Approval locks the relation, evidence record and source row in one transaction, then re-checks evidence rights, source enabled state, redistribution permission and policy-review timestamp. Rejected relations can be rejected regardless of rights state. A second review attempt conflicts instead of silently rewriting a previous decision.

The editor selects games and evidence through the protected search endpoints; UUIDs are stored internally and are not required to be typed manually. The current MVP still uses the shared operator token rather than individual reviewer accounts.
