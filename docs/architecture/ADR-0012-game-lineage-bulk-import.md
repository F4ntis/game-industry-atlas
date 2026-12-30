# ADR-0012: Auditable, pending-only bulk import for game-lineage relations

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

The atlas can curate one game-to-game relationship at a time, but verified lineage research often arrives as a bounded set of evidence-backed rows. Manual entry is inefficient for this use case. A bulk path must not bypass canonical game matching, evidence references, duplicate constraints, review status or source redistribution checks.

The current review system uses one shared server-side token. It does not authenticate individual reviewers, so any operator label collected by the UI must not be presented as a verified identity.

## Decision

Add migration `009_game_lineage_bulk_import.sql` and a protected bulk-import mode to the existing game-lineage API.

- Accept JSON arrays of 1–250 rows containing source game UUID, target game UUID, relation kind and evidence-record UUID.
- Provide a server-side dry-run preview that validates row shape, UUID format, relation kind, self-relations, existence of both canonical games and evidence, duplicates in the input file, and already-existing relationships.
- Re-run the validation at commit time, inside the write transaction.
- Insert only valid, non-duplicate relationships with `review_status = 'pending'`.
- Never automatically approve or publish imported relations.
- Persist batch metadata and one outcome record per input row, including duplicate/invalid issue codes and messages.
- Preserve the existing source/evidence redistribution checks at the later approve action.
- Require a self-declared submitter label on a batch and a self-declared reviewer label on each approval/rejection. Store the reviewer label on the reviewed relation.

The import remains in the existing modular monolith and uses the existing protected review token. It does not introduce a separate service, scheduler or worker.

## Consequences

- A batch can be inspected before writes, and malformed or duplicate rows do not prevent valid rows from being staged.
- A second server-side validation protects against changes between preview and commit.
- Database uniqueness prevents concurrent import requests from creating duplicate edges.
- Per-row and per-batch audit tables support follow-up review and troubleshooting.
- Rows with unknown/disallowed evidence rights may be staged for research, but they cannot be approved.
- Submitter and reviewer labels are self-declared metadata, not authenticated user identities. Verified identities, individual accounts and role-based access remain deferred.
- The importer stores identifiers and bounded error metadata, not source article text, artwork or unlicensed source payloads.
