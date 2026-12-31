# GAME INDUSTRY ATLAS Desktop

A dedicated Tauri desktop client. Its frontend lives in `ui/` and calls the separate GIA backend at the HTTPS URL configured by the user.

- Run locally: `npm run desktop:dev`
- Test frontend helpers: `npm run desktop:test`
- Build Windows installer: `npm run desktop:build`

The desktop client displays the shared GIA map-and-pin logo in its sidebar and uses it as the Windows application, installer and shortcut icon. Icons are generated from `ui/app-icon.svg` before development, tests and builds. The first 0.4.1 installation creates a desktop shortcut automatically, including upgrades from versions before 0.4.1; later updates preserve the user's shortcut preference. The desktop client includes live games, developer and publisher directories with pagination, status/platform/country filters, evidence-backed record profiles and a device-local Saved records list. Games and organisations can be saved from their profile and opened again from the personal workspace; saved entries remain in this device’s application storage and are not synchronized to the API. Platform filter options are loaded from the active database reference catalogue. The Connection settings view provides API, PostgreSQL/PostGIS and GG.deals readiness diagnostics, including last-check time, response latency and degraded HTTP 503 details.


The client never embeds the GG.deals API key. Live price requests go through the server-side `/api/desktop/prices` route and show official retail prices only. In the Price intelligence view, select up to 10 games across catalogue pages and compare their current and historical retail lows in a single API request, with a selectable GG.deals market; results can be exported to a spreadsheet-safe CSV, and individual lookups remain available.

