# ADR-0003: AI is an assistant, not a source of truth

- **Status:** Accepted for MVP
- **Date:** 2026-12-29

## Context

AI can help classify announcements, extract candidate facts, resolve possible duplicates, translate content and draft editorial summaries. Imported content may contain malicious instructions or false claims.

## Decision

- Treat all external content as untrusted input.
- AI output is a candidate, not an authoritative fact.
- Require structured output validated against versioned schemas.
- Require field-level evidence and deterministic business-rule validation.
- Route ambiguous identity, financial, award, location and high-impact changes to human review.
- Never provide secrets or unrestricted execution tools to the model.
- Keep the system operational if AI is disabled or unavailable.
- Human editorial approval is required for narrative articles and monthly reports.

## Consequences

- Better provenance and lower risk of hallucinated data.
- Slower publication for ambiguous cases, which is preferable to false claims.
- AI provider/model versions, prompts and review decisions must be logged with privacy minimization.
