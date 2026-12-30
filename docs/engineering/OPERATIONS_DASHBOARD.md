# Operations dashboard: data sources and ingestion activity

## Purpose

The operations dashboard exposes read-only visibility into configured data connectors and their import runs. It is not a job scheduler and does not start, retry, pause or delete ingestion jobs.

## Data sources

The **Data sources** page reads the canonical `gia.data_sources` registry and provides:
- source display name and category;
- licence name and redistribution status;
- latest observed evidence time;
- latest ingestion run status and timestamp;
- enabled/disabled state.

The homepage shows a compact summary of the same registry. A source may be present but disabled, unconfigured or not yet run. Presence in the registry is not evidence that a connector is actively importing data.

The read-only endpoint is `GET /api/data-sources`. Its response is limited to source policy metadata and latest observed/run status. URLs are parsed and stripped of username, password, query and fragment fields before they are returned. The endpoint never returns API credentials or environment variables.

## Ingestion activity

The **Data activity** page reads `gia.data_ingestion_runs` and provides:
- connector and source identifiers;
- run kind and status;
- start and finish timestamps;
- pages read and record counters;
- safe error code only.

Search, status filtering and server-side pagination are supported. The endpoint is `GET /api/data-activity` with optional `status`, `q`, `page` and `pageSize` query parameters.

The endpoint deliberately omits `safe_error_message`, raw provider payloads, database connection details and request credentials. Detailed diagnostic access belongs in restricted server logs and GitHub Actions logs, not the public dashboard.

## API behavior

Both endpoints are read-only and use parameterized SQL query services. They return HTTP 503 when the database is not configured or unavailable. The UI distinguishes the unavailable state from a successfully connected database with an empty result set.

- `GET /api/data-sources` returns the source registry and count.
- `GET /api/data-activity` returns a page of ingestion runs and pagination metadata.

The activity endpoint accepts these statuses: `queued`, `running`, `succeeded`, `partial`, `failed`, `cancelled`. Page size is capped at 50 and search input at 100 characters.

## Limitations

- These pages do not run imports or invoke worker commands.
- The current Wikidata worker is manually invoked; the suggested next schedule is metadata only, not an installed scheduler.
- A source with `enabled = true` is eligible for use by a connector, not proof of successful or recent synchronization.
- The public dashboard does not show stack traces or provider error messages.
- The static GitHub Pages snapshot remains separate from the server-backed API and will not expose live database activity.
- Production use requires a separately hosted Next.js application and PostgreSQL instance.

## Validation

The database integration smoke test inserts a synthetic source and ingestion run inside a transaction, exercises both read services, and rolls all test data back. CI also runs TypeScript, lint and production-build checks for the web, database and worker workspaces.
