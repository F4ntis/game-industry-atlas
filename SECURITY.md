# Security policy

## Reporting a vulnerability

Do not publish exploitable vulnerabilities, credentials or private data in a public issue. Use GitHub's private vulnerability reporting feature when enabled for the repository. If it is not enabled, contact the repository owner privately through a verified channel listed in the repository profile.

## Security expectations

- No API secrets in browser bundles, committed files, screenshots or logs.
- Validate and constrain all externally supplied URLs to prevent SSRF; block loopback, private, link-local and metadata-service ranges after DNS resolution and on redirects.
- Do not execute imported content, HTML, scripts or user-submitted files.
- Treat imported text as untrusted, including for AI extraction and summarization.
- Apply least privilege to admin roles and worker credentials.
- Rate-limit public endpoints and contribution forms.
- Keep dependencies patched and run secret/dependency scanning in CI.
- Test backup restoration and incident recovery.

## Scope

The public website, API, worker processes, ingestion connectors, administrative tools and CI/CD configuration are in scope. Third-party provider outages and issues in upstream services should be reported to their respective maintainers as well.