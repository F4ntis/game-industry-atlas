# Official website metadata discovery

## Purpose and boundary

The official-site worker is a manually invoked, first-party metadata observer for an existing canonical game or organization. It is not a general web crawler and it does not create, edit or publish canonical records.

An operator must first register the provider at `/source-governance`, review the authoritative terms and retention policy, and separately enable the source. The worker refuses to run unless the source:
- exists under the supplied source key;
- has category `official_website`;
- is enabled;
- has an explicit, reviewed `allowed` redistribution status;
- has a terms URL and complete required attribution metadata;
- has a clean HTTPS base URL.

The target must already exist as a canonical `game` or `organization_unit`. Every supplied page URL must have the exact same HTTPS origin as the registered source. One run accepts 1–10 explicit URLs.

No real source is registered or enabled by this implementation. No production website has been fetched and no record has been imported.

## Security and crawl policy

The connector is deliberately restrictive:

- It requests only the explicitly supplied HTML page and the origin's `/robots.txt`.
- It does not discover links, parse sitemaps, run JavaScript, load images, fonts, stylesheets, logos, videos, documents or other binary assets.
- HTTPS is mandatory. IP-literal hosts, custom ports, credentials, query strings, fragments and cross-origin URLs are rejected.
- DNS is resolved at connection time and all returned addresses are checked. Loopback, private, link-local, reserved, multicast and documentation ranges are blocked. A host resolving to any non-public address is rejected.
- HTTP redirects are not followed. An operator must provide the final same-origin URL.
- `robots.txt` must be retrievable as text and parse successfully. A missing, inaccessible or non-success robots response fails closed. Disallowed paths and `noindex` pages are not staged.
- Requests are serial. The minimum spacing before a page fetch is 10 seconds, or the larger `Crawl-delay` supplied by the selected robots rule. The worker's own user-agent identifies the project.
- A page response is limited to 512 KiB, a robots response to 64 KiB, and each request has a 12-second timeout. Only `text/html` and `application/xhtml+xml` pages are accepted.

There are no automatic retries or scheduled Actions for this connector. This avoids silently repeating a crawl when an operator has not reviewed the target list.

## Data minimization

Migration: `015_official_page_discovery.sql`.

The worker parses only:
- page title (maximum 300 characters);
- meta description (maximum 1,000 characters);
- same-origin canonical URL;
- Open Graph/article published and modified timestamps when present;
- SHA-256 hash of the response body.

The HTML body is used in memory to extract metadata and calculate the hash, then discarded. The database never receives the raw page HTML, text body, scripts, media, cookies, headers or downloaded files.

Each unique source + page URL + body hash creates a versioned `gia.official_page_candidates` record. A changed body creates a new candidate version. Re-observing the same hash updates its last-seen timestamp while preserving any prior human decision and canonical-entity association.

The corresponding `gia.evidence_records` row starts with `rights_status = 'unknown'`. A candidate is not eligible as field evidence until a reviewer accepts that specific snapshot in `/official-page-review`. Rejected snapshots remain private and their evidence rights are not upgraded.

## Review and publication boundary

The protected page `/official-page-review` provides pending, accepted and rejected filters, metadata inspection, evidence identifiers and an immutable decision history.

- **Accept** changes only that snapshot's evidence rights from `unknown` to `allowed`, after rechecking that the source is currently enabled, reviewed and allows redistribution.
- **Reject** leaves its evidence rights unknown and records the reason.
- Review decisions are one-time. A changed page hash creates a new pending snapshot and does not inherit approval from the previous version.
- Re-observing an accepted or rejected snapshot preserves its existing decision.
- The same page snapshot cannot be reassigned to a different canonical entity through a later run.
- Acceptance does not update the canonical title, description, website, dates, credits, relations or any other entity field. For the limited title, description and official-website text fields, an accepted page can now be sent to a separate [field proposal workflow](OFFICIAL_FIELD_PROPOSALS.md); submission, independent approval and application are distinct audited actions. Dates, credits, platform/release relations and other fields are not inferred.

Review labels are self-declared; the shared `GIA_REVIEW_TOKEN` is not authenticated reviewer identity or role-based access control.

## Commands

The commands require Node.js 22.18+, dependencies installed, `DATABASE_URL`, migration 015 and an existing canonical target.

Preview performs source/target preflight and HTTP requests but writes no database records:

```bash
npm run official-sites:preview -- \
  --source-key studio-official-site \
  --entity-kind organization_unit \
  --entity-id 00000000-0000-4000-8000-000000000001 \
  --url https://studio.example.com/about
```

Staging stores metadata-only candidates and evidence with rights still unknown:

```bash
npm run official-sites:stage -- \
  --source-key studio-official-site \
  --entity-kind organization_unit \
  --entity-id 00000000-0000-4000-8000-000000000001 \
  --url https://studio.example.com/about \
  --url https://studio.example.com/company
```

Use the real canonical UUID and URLs only after the provider's source policy has been reviewed and the official-site source has been explicitly enabled. The examples above are documentation placeholders, not registered sources.

Run connector unit tests:

```bash
npm run official-sites:test
```

The PostgreSQL smoke suite covers the disabled/unreviewed-source block, same-origin validation, pending unknown-rights evidence, acceptance, rejection, changed-page versioning, repeat-observation decision preservation, canonical-record non-mutation and append-only review events.

## Operational status

- Worker and review queue are implemented.
- There is no scheduled workflow or automatic discovery of studio URLs.
- A maintainer still has to verify source terms, register the official source, choose canonical targets and provide explicit page URLs.
- No network scan, live import, canonical update or publication was run as part of this implementation.
