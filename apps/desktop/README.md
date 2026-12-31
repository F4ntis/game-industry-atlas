# GAME INDUSTRY ATLAS Desktop

A dedicated Tauri desktop client. Its frontend lives in `ui/` and calls the separate GIA backend at the HTTPS URL configured by the user.

- Run locally: `npm run desktop:dev`
- Test frontend helpers: `npm run desktop:test`
- Build Windows installer: `npm run desktop:build`

The desktop client includes live games, developer and publisher directories with pagination, status/platform/country filters, evidence-backed record profiles and a device-local Saved records list. Games and organisations can be saved from their profile and opened again from the personal workspace; saved entries remain in this device’s application storage and are not synchronized to the API. Platform filter options are loaded from the active database reference catalogue. The Connection settings view provides API, PostgreSQL/PostGIS and GG.deals readiness diagnostics, including last-check time, response latency and degraded HTTP 503 details.


The client never embeds the GG.deals API key. Live price requests go through the server-side `/api/desktop/prices` route and show official retail prices only. In the Price intelligence view, select up to 10 games across catalogue pages and compare their current and historical retail lows in a single API request, with a selectable GG.deals market; results can be exported to a spreadsheet-safe CSV, and individual lookups remain available.



The **Financial data** workspace provides a read-only SEC EDGAR research lookup for SEC-listed companies by ticker. It shows selected annual US-GAAP measures (revenue, operating income, net income and total assets), fiscal periods and official filing links. Configure `SEC_EDGAR_USER_AGENT` on the backend with a monitored contact email; the SEC API itself requires no API key. These research values are not automatically written to the canonical GIA database. See [SEC EDGAR financial lookup](../../docs/engineering/SEC_EDGAR.md).
