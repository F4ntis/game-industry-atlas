# GAME INDUSTRY ATLAS Desktop

A dedicated Tauri desktop client. Its frontend lives in `ui/` and calls the separate GIA backend at the HTTPS URL configured by the user.

- Run locally: `npm run desktop:dev`
- Test frontend helpers: `npm run desktop:test`
- Build Windows installer: `npm run desktop:build`

The desktop client includes live games, developer and publisher directories with pagination, status/platform/country filters, and evidence-backed record profiles. Platform filter options are loaded from the active database reference catalogue.

The client never embeds the GG.deals API key. Live price requests go through the server-side `/api/desktop/prices` route and show official retail prices only. In the Price intelligence view, select up to 10 games across catalogue pages and compare their current and historical retail lows in a single API request; individual lookups remain available. In the Price intelligence view, select up to 10 games across catalogue pages and compare their current and historical retail lows in a single API request; individual lookups remain available.

