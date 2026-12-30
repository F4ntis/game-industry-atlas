# Newsroom editorial workflow

## Purpose and scope

The newsroom editorial workflow is a protected, manual curation tool for source-backed industry updates. It creates a draft from an existing evidence record, allows a reviewer to approve or reject it, publishes approved items, and supports withdrawal of published items. It does not collect articles automatically, scrape websites, generate news from model output, or copy full source articles.

Public newsroom and game-update views remain read-only. Only published records that satisfy the existing evidence and redistribution policy are eligible for public display.

## Data model

Migration: `008_news_editorial_events.sql`.

The workflow uses the existing `gia.news_items`, `gia.evidence_records`, `gia.data_sources`, `gia.news_entity_relations` and `gia.games` records. It adds `gia.news_editorial_events`, an editorial transition log containing the item, action, previous and next status, evidence record, optional reviewer note, actor kind and timestamp.

Every newsroom item must reference an evidence record belonging to its source. Its canonical URL is derived from that evidence URL; only HTTP(S) URLs are accepted and URL credentials are removed. A related game is optional and must already exist in the canonical game directory.

The workflow keeps separate time fields:
- `event_date`: the date on which the industry event occurred, when known;
- `source_published_at`: the publication timestamp reported by the source, when known;
- `detected_at`: when the item entered the atlas;
- editorial event timestamps: when a human action was recorded.

Unknown dates remain null. The workflow does not infer an event date from a publication date.

## Editorial state machine

| Current state | Allowed action | Result |
|---|---|---|
| `pending_review` | approve | `approved` |
| `pending_review` | reject | `rejected` |
| `approved` | publish | `published` |
| `approved` | reject | `rejected` |
| `published` | withdraw | `withdrawn` |
| `rejected` or `withdrawn` | none | terminal state |

Approval and publication both re-check the item rights, evidence rights, source enabled state, explicit redistribution permission and source-policy review timestamp. A source that is disabled, unreviewed, or not approved for redistribution cannot be approved or published. Rejection and withdrawal remain available to remove an item from the public publication path.

The service takes row locks and performs each state change and event-log insert in one database transaction. Concurrent or repeated decisions do not silently overwrite an earlier decision. The database constraints also validate the event/action state combinations.

## Protected dashboard

The operator page is `/newsroom-review`. It supports:
- sign-in with an active GitHub account with the appropriate newsroom role;
- filtering by pending review, approved, published, rejected, withdrawn or all;
- creating a draft from selected evidence, with an optional related game;
- source/evidence rights inspection;
- approve, reject, publish and withdraw actions with optional notes;
- viewing the most recent editorial action and review note.

The token is held in component memory only. Disconnecting clears the token and local review state.

## API contract

Base path: `/api/news-editorial`.

All operations require an active GitHub OAuth session. Draft creation requires `submitter`; approval/rejection requires `reviewer`; publication/withdrawal requires `publisher` (administrators can perform all actions). Responses are marked `Cache-Control: no-store`.

### GET

- `GET /api/news-editorial?status=pending_review` lists the selected queue (default: `pending_review`). Supported statuses are `pending_review`, `approved`, `published`, `rejected`, `withdrawn` and `all`. The service returns at most 200 items.
- `GET /api/news-editorial?lookup=evidence&q=...` searches existing source evidence.
- `GET /api/news-editorial?lookup=games&q=...` searches canonical games for an optional relation.

### POST

Creates a `pending_review` item. JSON fields:
- `evidenceRecordId` (required UUID);
- `headline` (required, 1–300 characters);
- `summary` (optional, at most 1,800 characters);
- `eventDate` (optional, `YYYY-MM-DD`);
- `sourcePublishedAt` (optional date/time);
- `relatedGameId` (optional UUID).

The item URL and source are taken from the chosen evidence record; callers cannot substitute a different URL. Duplicate canonical URLs are rejected. Request bodies are limited to 8 KiB.

### PATCH

Records one editorial action. JSON fields:
- `newsItemId` (required UUID);
- `action` (one of `approve`, `reject`, `publish`, `withdraw`);
- `reviewNote` (optional, at most 1,000 characters).

Invalid transitions return a conflict response; missing records return not found. Approval/publication policy failures are rejected by the database service, not trusted to the browser UI.

## Security and source policy

The API uses the shared Auth.js session/role guard, rejects disallowed cross-origin mutations, validates JSON object bodies, enforces the request-size limit and avoids caching protected responses. Unknown internal errors are returned as generic service errors.

Use HTTPS on any remotely accessible deployment and keep the GitHub OAuth credentials and `AUTH_SECRET` in the hosting provider's secret store. Each newsroom event records the database account ID and GitHub login supplied by the authenticated server session. See [authentication and application access](AUTHENTICATION_AND_ACCESS.md) for deployment setup.

Source content is untrusted input. Store evidence references and write original concise headlines/summaries; do not copy source articles or redistribute artwork without permission. The editorial state is not a substitute for reviewing the upstream source licence and evidence rights.

## Validation and limitations

The PostgreSQL/PostGIS CI job applies all migrations and runs the transactional smoke test with rollback. The test suite also validates migration order and related newsroom read-model behaviour.

Implemented: manual evidence-linked draft creation, protected queue/search operations, review-state transitions, rights checks, event history and the dashboard editor.

Not implemented: scheduled article collectors, automated source discovery, per-user reviewer identity and permissions, scheduled publication, newsroom feeds from third-party providers, or monthly report generation/export. GitHub Pages remains a static preview and cannot run this protected API.
