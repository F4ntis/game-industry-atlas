# ADR-0017: Restrictive metadata-only discovery from official websites

- **Status:** Accepted
- **Date:** 2026-12-30
- **Decision owners:** GAME INDUSTRY ATLAS maintainers

## Context

The source registry and policy-governance workflow now distinguish technical connector activation from public redistribution rights. The project still needs a first-party path for recording facts from official studio, publisher and game websites without introducing an unrestricted crawler or copying page content into the database.

## Decision

Implement a manually invoked worker that observes only explicit page URLs for an existing canonical game or organization.

The source must be a reviewed, enabled `official_website` source with `allowed` redistribution rights and complete terms/attribution metadata. Each page must be HTTPS and remain on the exact registered source origin. The worker verifies `robots.txt`, obeys the applicable allow/disallow and crawl-delay directives, blocks non-public DNS addresses, rejects redirects, applies response/time limits, runs serially, and fetches no linked assets.

The worker extracts only title, short description, same-origin canonical URL, available publication/modification dates and a SHA-256 hash. It stores no HTML body or media.

Each body hash is a separate private page candidate. Evidence begins with unknown rights. A human accepts or rejects each snapshot through the protected review UI. Acceptance can make the evidence eligible; it never changes canonical fields. Field updates and publication remain separate, independently reviewed actions.

The connector is manually invoked; it is not scheduled and it does not discover URLs through sitemaps or page links.

## Consequences

- The connector creates a safe, auditable first-party evidence path without becoming a general-purpose crawler.
- An updated page becomes a new candidate and requires a new review.
- Raw page content and media are not retained.
- Current terms and source rights must be reviewed by a maintainer before staging is possible.
- A canonical record must already exist; the worker does not infer a game's/studio's identity from page text.
- The manual URL list and existing-token reviewer model limit automation and multi-user governance. Those remain future improvements.
- No production source, API, website crawl or data import is activated by this decision.
