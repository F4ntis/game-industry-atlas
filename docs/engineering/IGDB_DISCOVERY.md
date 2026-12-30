# IGDB game and company discovery

## Purpose and source classification

The IGDB connector is the first API-based discovery path for games and game-related companies. **IGDB is a third-party, community-maintained catalogue; it is not an official statement by a game developer or publisher.** Its results are research candidates, not verified first-party facts.

The connector stages records in `gia.external_entity_candidates`. It does not create games, organizations, game credits, releases, public profiles or map points. It does not approve or publish anything.

Official company websites, filings, publisher announcements and other first-party records remain necessary to verify material public claims. Those first-party connectors are still a separate roadmap item.

## Provider and authentication

- API base: `https://api.igdb.com/v4`.
- Game endpoint: `POST /games`.
- Company endpoint: `POST /companies`.
- Authentication: Twitch application client credentials, exchanged server-side at `https://id.twitch.tv/oauth2/token`.
- API request headers: `Client-ID` and `Authorization: Bearer …`.
- Credentials: `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET`, supplied only through server environment variables or GitHub Actions secrets. Never use a `NEXT_PUBLIC_*` variable, commit credentials or print access tokens.

The provider documents a limit of four API requests per second and at most eight open requests. This worker runs endpoint requests serially, waits 350 ms between calls, limits a page to 250 results and limits a run to ten pages per endpoint. HTTP 429 and server errors receive at most two bounded retries; provider response bodies are not copied into logs.

Official provider documentation:
- [IGDB API getting started, authentication and rate limits](https://api-docs.igdb.com/#getting-started)
- [IGDB Company endpoint](https://api-docs.igdb.com/#company)
- [IGDB Game endpoint](https://api-docs.igdb.com/#game)
- [IGDB FAQ](https://www.igdb.com/faq)
- [Twitch Developer Service Agreement](https://www.twitch.tv/p/en/legal/developer-agreement/)

## Data minimization

Game candidates retain only:
- IGDB ID, canonical IGDB page URL and name;
- slug and first-release date when supplied;
- game type, platform names and genre names;
- involved-company IDs/names and IGDB developer/publisher relationship flags.

Company candidates retain only:
- IGDB ID, canonical IGDB page URL and name;
- slug and website URL candidates returned by IGDB.

The connector intentionally does not request or store cover art, logos, screenshots, trailers, long descriptions, story summaries, ratings or raw API payloads. Company website URLs are discovery hints and are not marked as verified official websites.

Candidate JSON is capped at 16 KiB, identifiers are deterministic, and the normalized candidate is hashed. Each candidate gets a source evidence record with an observation time and an explicit rights status inherited from the reviewed source policy.

## Rights gate and safe defaults

Migration: `010_igdb_discovery_candidates.sql`.

The migration registers `igdb-api-v4` with:
- `enabled = false`;
- `redistribution_status = 'unknown'`;
- no policy-review timestamp;
- server-only partner API access;
- metadata-only retention and an attribution reminder.

**The connector cannot stage records until an operator reviews the current provider terms and updates the source registry to enabled with a reviewed `allowed` or `conditional` redistribution status.** An unknown or disabled source fails closed. Conditional evidence stays conditional and must not be treated as cleared for public publication.

IGDB documentation currently states that API use is free for non-commercial projects under the Twitch Developer Service Agreement, and describes a commercial partnership for monetized products. Its FAQ also describes attribution expectations for commercial integrations. Re-check the current terms and project usage before enabling the source; do not infer commercial rights from the fact that the API is technically accessible. The database migration deliberately does not pre-approve these terms.

## Discovery and review boundary

- `gia.external_entity_candidates` stores game and organization-unit candidates separately, keyed by source, entity kind and IGDB ID.
- Candidate refresh updates observed metadata and evidence but preserves an existing review status, reviewer note and resolved canonical entity link.
- Ingestion runs and source checkpoints record the game and company cursors independently.
- All pages are staged transactionally. A cursor advances only after the page's candidate writes commit.
- No canonical entity is created and no candidate is automatically approved.
- The protected dashboard page `/external-entity-review` lists pending/reviewed game and company candidates. It exposes evidence and source rights state, supports approve/reject/duplicate decisions, and records self-declared reviewer labels in an audit table.
- An "approved" decision means accepted as an internal research candidate only. It does not by itself create or publish a canonical game/company, game credit, release, office or map point.
- Approved candidates can be linked to an already existing canonical game/company through a separate one-time operation. The operator must select the target and a separate official/manual verification evidence record.
- Link verification evidence must have an allowed evidence kind, allowed rights, an enabled and policy-reviewed source in the `official_api`, `official_website`, `public_register` or `manual` category, and allowed redistribution rights. IGDB's own secondary evidence is rejected.
- A successful link registers `igdb.game` / `igdb.company` in `gia.external_identifiers`, creates approved field provenance and records a link audit. It changes no canonical descriptive fields and copies no candidate metadata.
- The current IGDB source policy is re-checked at link time. A disabled, conditional, unknown or unreviewed IGDB source blocks the link even when separate first-party evidence is eligible.
- Links are one-time. Legacy resolution pointers without the new link-verification audit require manual administrator review.
- Unmatched approved candidates can be submitted through the separate `/canonical-publication` workspace. The submitter writes canonical fields manually and maps every populated field to a separate official/manual evidence record; IGDB values are not copied into the draft.
- Draft submission, independent review and publication are distinct steps. A reviewer label must differ from the submitter; a publisher label must differ from both submitter and reviewer. Labels remain self-declared rather than authenticated identities.
- At publication time, the backend re-checks the candidate's approved/unmatched state, current IGDB source policy and every field's evidence rights. It creates a canonical record only after the separate publish action, then records field provenance, the IGDB external identifier and an audit event.
- The shared `GIA_REVIEW_TOKEN` protects the review and publication UIs/APIs; full reviewer accounts and role-based access are future work.

This workflow complements, but does not replace, the Wikidata organization inbox. It remains manual curation, not an automated first-party verification process.

## Run locally

Requirements: Node.js 22.18+, dependencies installed, and a migrated PostgreSQL 18 / PostGIS 3.7 database for staging.

Preview fetches and normalizes one page from each endpoint but performs no PostgreSQL writes:

```bash
IGDB_CLIENT_ID=… IGDB_CLIENT_SECRET=… npm run igdb:preview -- --limit 100 --pages 1
```

Stage mode additionally requires:
- `DATABASE_URL`;
- `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET`;
- migrations 010, 011 and 012;
- the `igdb-api-v4` source explicitly enabled and policy-reviewed with allowed or conditional redistribution status.

```bash
npm run igdb:stage -- --limit 100 --pages 2
```

Options:
- `--limit N`: records per endpoint page, 1–250.
- `--pages N`: maximum pages per endpoint, 1–10.
- `--after-game N`: explicitly resume game pagination after an IGDB ID.
- `--after-company N`: explicitly resume company pagination after an IGDB ID.
- Without explicit cursors, stage mode resumes from the database checkpoint.
- `--help`: command usage.

Useful checks:

```bash
npm run igdb:test
npm run wikidata:test
npm run typecheck
npm run db:migrate
npm run db:test
```

## GitHub Actions

`.github/workflows/igdb-discovery.yml` supports a daily 03:45 UTC schedule and manual dispatch with bounded page-size/page-count inputs. It requires the Actions secrets `GIA_DATABASE_URL`, `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET`. Its preflight checks the migration set, source registry state and presence of server-side credentials.

A missing secret, unreviewed/disabled source or missing migration causes a skip before provider requests or candidate writes. The `/external-entity-review` page supports research decisions but does not enable source staging or public publication. The workflow never applies production migrations and never publishes canonical entities. Scheduled workflows run only after the workflow has been merged to the repository's default branch.

## Limitations and next work

See [canonical entity linking](CANONICAL_ENTITY_LINKING.md) and [canonical creation/publication](CANONICAL_ENTITY_PUBLICATION.md) for the respective identity and field-evidence contracts.

- IGDB is secondary discovery data and can contain incorrect, stale or incomplete records.
- Candidate-to-canonical linking and canonical creation are deliberately manual; there is no fuzzy automatic match or auto-publication.
- Manual canonical creation is available for unmatched, approved candidates, but there is no automated entity matching, data enrichment or ongoing official-source sync.
- Official studio/publisher website connectors and first-party cross-checks remain future work.
- No artwork, logos, screenshots, store descriptions or source article content are ingested.
- The current shared review-token model elsewhere in the application is not replaced by individual reviewer accounts through this connector.
