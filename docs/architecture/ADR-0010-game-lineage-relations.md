# ADR-0010: Directed evidence-backed game lineage

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

Franchise membership groups games but cannot express a title-to-title relationship such as a sequel, prequel, remake or expansion. The atlas needs a separate graph that does not infer a relationship from title similarity or franchise membership alone.

## Decision

Add `gia.game_lineage_relations` as a directed, evidence-backed edge between canonical game records. `relation_kind` describes the target game relative to the source game. Keep review state on each edge and require a source evidence record.

Supported kinds are sequel, prequel, spin-off, remake, remaster, expansion, crossover, spiritual successor, same universe and other. Self-relations and duplicate source/target/kind combinations are rejected. A pending relation has no review timestamp; approved/rejected relations require one.

Game profile queries may return only approved relations where evidence rights are allowed and the source is enabled, explicitly allowed for redistribution and policy-reviewed. Both source and target profiles query the same relation and preserve its direction.

## Consequences

- Franchise membership and game lineage remain separate concepts.
- Profiles can show incoming and outgoing edges with a direct link to the related game and its evidence source.
- No production relation is fabricated or generated from title similarity.
- The storage, public read path and protected curation page/API are implemented. The editor searches titles and evidence, stages pending relations and supports one-time approve/reject decisions with source-rights re-checks.
- Reviewer identity, role-based permissions and bulk import remain separate work.


## Curation workflow

A protected \`/lineage-review\` page and \`/api/game-lineage\` endpoint create pending relations and allow a one-time approve/reject decision. The API offers protected searches for canonical games and evidence records; the client selects results instead of requiring an operator to type UUIDs. The approval service takes locks on the relation, evidence and source rows, then rechecks all redistribution policy requirements. Browser tokens are held in memory and sent as bearer authorization.
