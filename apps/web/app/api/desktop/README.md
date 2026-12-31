# Desktop API

Read-only endpoints for the independent desktop clients (current Tauri release and native Rust migration target):

- `GET /api/desktop/health` — backend/database/provider readiness without returning credentials.
- `GET /api/desktop/catalogue?kind=games|developers|publishers` — published catalogue records with bounded pagination.
- `GET /api/desktop/prices?gameIds=<uuid,...>&region=pl` — GG.deals official-retail price lookups for up to 10 reviewed Steam app mappings.

The routes expose no moderation or publication mutations. Tauri origins are allowlisted by the shared desktop CORS helper. Add extra origins through `DESKTOP_ALLOWED_ORIGINS` only when required.

The GG.deals key is read from `GG_DEALS_API_KEY` on the server. The desktop app does not receive it. Upstream JSON is streamed with a 1 MiB maximum body size. Rate-limit identity defaults to a shared global bucket; configure `GIA_TRUSTED_CLIENT_IP_HEADER` only behind an edge proxy that overwrites that header and prevents direct origin access. Price lookup requires an approved, currently valid field-evidence record for `external_identifiers.steam.app`, backed by evidence and a source with redistribution permission. The API returns only `currentRetail` and `historicalRetail`; keyshop fields are never forwarded.

- `GET /api/desktop/profile?kind=games|developers|publishers&id=<slug-or-uuid>` — evidence-filtered game and organisation profiles, including public credits, releases, locations and relationships.

- `GET /api/desktop/platforms` — active platform reference records used by the desktop catalogue filters.
- `GET /api/desktop/financials?dataset=observations|securities` — paginated, source-backed financial observations or listed securities; only records whose evidence and source permit redistribution are returned.
- `GET /api/desktop/sec-financials?ticker=EA` — read-only annual SEC EDGAR Company Facts research for an exact listed-company ticker. Requires `SEC_EDGAR_USER_AGENT` with a monitored contact email on the backend; no SEC API key or database write is used.
