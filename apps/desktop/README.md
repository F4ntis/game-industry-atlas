# GAME INDUSTRY ATLAS Desktop

A dedicated Tauri desktop client. Its frontend lives in `ui/` and calls the separate GIA backend at the HTTPS URL configured by the user.

- Run locally: `npm run desktop:dev`
- Test frontend helpers: `npm run desktop:test`
- Build Windows installer: `npm run desktop:build`

The desktop client includes live games, developer and publisher directories with pagination, status/platform/country filters, evidence-backed record profiles and a device-local Saved records list. Games and organisations can be saved from their profile and opened again from the personal workspace; saved entries remain in this device’s application storage and are not synchronized to the API. Platform filter options are loaded from the active database reference catalogue. The Connection settings view provides API, PostgreSQL/PostGIS and GG.deals readiness diagnostics, including last-check time, response latency and degraded HTTP 503 details.

The Connection settings view includes a diagnostics panel for API reachability, PostgreSQL/PostGIS availability, GG.deals provider configuration, last check time and API response latency. HTTP 503 health responses retain the degraded database details without exposing credentials.

The client never embeds the GG.deals API key. Live price requests go through the server-side `/api/desktop/prices` route and show official retail prices only. In the Price intelligence view, select up to 10 games across catalogue pages and compare their current and historical retail lows in a single API request, with a selectable GG.deals market; results can be exported to a spreadsheet-safe CSV, and individual lookups remain available.

