# ADR-0005: Interactive world map with MapLibre and rights-gated PostGIS points

- **Status:** Accepted for the first interactive mapping milestone
- **Date:** 2026-12-30

## Context

The atlas needs an interactive global map for game-industry organizations. Coordinates must be source-backed and safe to publish. The map provider must be swappable and must not require embedding a permanent API secret in the client.

## Decision

- Render the client-side map using MapLibre GL JS 6.23.1.
- Use the OpenFreeMap dark style by default; allow a deployment to override it with `NEXT_PUBLIC_MAP_STYLE_URL`.
- Keep the map client component isolated behind a dynamic import, while loading MapLibre's CSS in the root app layout.
- Retrieve visible-area points from `GET /api/map/locations`, backed by a parameterized PostGIS query.
- Use GeoJSON clustering in MapLibre to reduce clutter and fetch viewport-specific points.
- Display points only when the organization location is public, coordinates have known precision, a matching coordinate field-evidence record is approved, and both the evidence and source explicitly permit redistribution.
- Display the map/data attribution required by the configured source.
- Never send street addresses or private location details to the browser.

## Consequences

- The map remains empty until reviewed and rights-cleared records are imported.
- Unknown/conditional/prohibited redistribution rights do not silently become permission.
- A public hosted tile provider is convenient for development but has no uptime guarantee; production deployments can replace it or self-host tiles.
- Map data, tiles, application code and runtime dependencies retain separate licensing obligations.
