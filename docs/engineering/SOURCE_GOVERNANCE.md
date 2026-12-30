# Source governance and policy review

## Purpose

The source registry is the control plane for provider provenance, connector access and redistribution policy. This workflow lets an authorized operator record a provider before building a collector, review its current terms, and make a separate activation decision.

It does not establish that a provider's terms have been interpreted correctly. The operator must inspect the current authoritative terms and record the URL and rationale. The atlas never infers licensing or redistribution permission from the fact that a URL or API is publicly accessible.

## Source lifecycle

### 1. Register

The protected workspace is available at `/source-governance`.

Registration records:
- a unique, stable source key and display name;
- source category and access model;
- optional base, terms and licence URLs;
- initial raw-retention and attribution notes;
- an actor label and a rationale for cataloguing the source.

Registration always inserts the source with:
- `enabled = false`;
- `redistribution_status = 'unknown'`;
- `policy_reviewed_at = NULL`.

The registration form does not accept a pre-approved rights decision and cannot enable a connector. Duplicate source keys are rejected.

### 2. Review policy

A reviewer selects the current redistribution status (`allowed`, `conditional`, `prohibited` or `unknown`) and records:
- the authoritative terms/policy URL;
- an optional licence or terms label and URL;
- raw-data retention mode;
- whether attribution is required and the exact attribution wording.

The backend validates public HTTPS URLs, bounded text fields and enum values. A policy review must include a terms URL. A policy that requires attribution must include attribution text.

The review and source-row update run in one transaction. Every review writes `policy_reviewed_at = now()` and **sets `enabled = false`**, even when the new status is allowed. A new review invalidates the previous activation decision, so operators must decide again whether the connector should run.

### 3. Activate separately

The activation action is a separate, audited request. The backend permits `enabled = true` only when:
- a policy review timestamp exists;
- a terms URL is recorded;
- redistribution status is `allowed` or `conditional`;
- required attribution text is present.

A source with unknown or prohibited redistribution rights cannot be enabled. Conditional rights may permit limited collection or internal staging, but public query services continue to apply their own evidence and redistribution gates; they generally require `redistribution_status = 'allowed'`.

Disabling a source is always allowed and creates an audit event. Review, enable and disable operations lock the source row before writing, preventing concurrent policy changes from bypassing the activation check.

## Audit model

Migration: `014_data_source_policy_governance.sql`.

`gia.data_source_policy_events` stores append-only events for:
- `registered`;
- `policy_reviewed`;
- `enabled`;
- `disabled`;
- `legacy_backfill`.

Each event stores the source ID, authenticated GitHub login, rationale, previous policy snapshot, next policy snapshot and event timestamp. A database trigger rejects updates and deletes.

Existing source rows receive a `legacy_backfill` snapshot during migration. The actor is explicitly recorded as `migration:014`; the rationale states that the original registration identity and historical policy changes were not retained by the previous schema. The backfill does not change any source's current enabled or redistribution status.

The server supplies the actor login from the authenticated GitHub session; the browser cannot choose the audit identity. Source registration, policy review and activation/deactivation require the `source_manager` role (or administrator access).

## Protected API

All endpoints are served by `/api/source-governance` and require an active GitHub OAuth session with the `source_manager` role (or administrator access). Mutations require same-origin requests. Responses are marked `no-store`, request bodies are bounded, and detailed database errors are not returned. Configure OAuth and the first administrator as described in [authentication and application access](AUTHENTICATION_AND_ACCESS.md).

| Method | Operation | Purpose |
|---|---|---|
| `GET` | list | Read source metadata and current policy |
| `GET ?lookup=events&sourceId=…` | audit | Read up to 100 recent policy events for a source |
| `POST` | register | Register a disabled source with unknown rights |
| `PATCH action=review_policy` | review | Record policy and revoke previous activation |
| `PATCH action=set_enabled` | activation | Enable or disable after server-side policy checks |

The token is held in page memory only; the UI does not write it to local storage, cookies, or URL parameters. Do not send it to the browser through a public environment variable.

## Validation

The database smoke suite covers:
- disabled/unknown defaults at registration;
- rejection of activation before a review;
- required attribution text;
- a successful policy review without automatic activation;
- separate activation and its audit event;
- automatic deactivation on a new policy review;
- rejection of activation when rights are prohibited;
- source listing, chronological audit contents and append-only enforcement.

Run:

```bash
npm run validate:app
npm run validate:docs
npm run typecheck
npm run db:migrate
npm run db:test
```

Source registration, policy review and activation are metadata operations. They do not fetch external websites, start a collector, import records or publish data. IGDB remains disabled until its own terms and source policy are reviewed by an authorized maintainer.
