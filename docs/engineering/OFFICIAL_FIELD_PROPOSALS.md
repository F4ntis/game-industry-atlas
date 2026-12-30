# Official-page field proposals

## Scope

Migration: 016_official_field_proposals.sql.

The official-page review queue can now turn an **accepted metadata snapshot** into an auditable proposal for one existing canonical field. This is a manual, field-by-field workflow; it is not automatic import. The page observer still requires an explicitly enabled, rights-reviewed official website source and an operator-supplied URL.

A proposal can use only values stored in the accepted snapshot. It does not accept a replacement value typed by the submitter.

## Supported mappings

| Canonical entity | Canonical field | Snapshot value |
| --- | --- | --- |
| Game | `canonical_title` | Page title |
| Game | `description` | Meta description |
| Game | `official_website_url` | Same-origin canonical URL, otherwise observed page URL |
| Organization unit | `display_name` | Page title |
| Organization unit | `description` | Meta description |
| Organization unit | `website_url` | Same-origin canonical URL, otherwise observed page URL |

Only fields supported by the entity kind are available. Empty metadata is not proposed. Page publication/modified timestamps are deliberately **not** mapped to game release, announcement, founding or closure dates.

The system compares each metadata value with the canonical field and omits unchanged values. A proposal captures the current canonical value at submission time, including an explicit JSON null for an unset field.

## Workflow

1. **Accept a page snapshot** at `/official-page-review`. Its evidence record must be allowed and the source must be enabled, reviewed, and explicitly allow redistribution.
2. **Submit a field proposal** from the accepted page. The service derives the proposed value and binds it to that snapshot's evidence record; it stages only one field at a time.
3. **Review independently** at `/field-proposals`. A separate reviewer can approve or reject the pending proposal. Approval alone does not update the canonical record.
4. **Apply independently** after approval. A third, separate authenticated GitHub account is required. The transaction rechecks the accepted snapshot, evidence rights, source activation and source policy before writing anything.

Submitter, reviewer and applier identities must differ (case-insensitive). The server obtains each GitHub login from the authenticated session; the browser cannot supply or override the audit actor. Submission requires the `submitter` role, review requires `reviewer`, and application requires `publisher` (administrators may perform all steps).

## Conflict protection and audit

At application time the service reads the current canonical field again. If it differs from the value captured when the proposal was submitted, the proposal transitions to `stale`, an immutable event is recorded, and **no canonical update or field-evidence link is made**. An operator must create a new proposal from a recent accepted snapshot.

A successful application is one PostgreSQL transaction that:
- updates only the allowlisted canonical text column;
- inserts approved `gia.field_evidence` bound to the accepted page evidence;
- inserts a `gia.entity_change_events` row with old/new values and the applying label;
- records the `applied` proposal state and append-only event.

The proposal event table blocks updates and deletes. Proposal decisions are one-time. The current workflow does not support bulk field edits, automatic approvals, fuzzy field inference, external-page crawling, or direct edits to unsupported fields.

## Verification and operational limits

The PostgreSQL smoke suite covers accepted-evidence eligibility, snapshot-derived values, null current values, independent reviewer requirements, successful application with provenance, append-only events and stale-field conflict protection.

No external source was registered, enabled, fetched, or imported as part of this milestone. Real operations remain contingent on an authorized maintainer reviewing current provider terms and configuring a GitHub OAuth application and the source-manager role.
