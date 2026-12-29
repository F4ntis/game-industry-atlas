# Interactive world map

## Overview

The dashboard's global atlas uses MapLibre GL JS with the OpenFreeMap dark vector style. Public office points are read from PostGIS; the browser never receives unpublished locations, street addresses or records whose coordinate evidence or redistribution rights have not been approved.

## Runtime components

- Renderer: MapLibre GL JS 6.23.1.
- Default style: `https://tiles.openfreemap.org/styles/dark`.
- Optional override: `NEXT_PUBLIC_MAP_STYLE_URL`.
- Location API: `GET /api/map/locations`.
- Data source: `gia.organization_locations`, joined to organization roles, city/country, evidence records, data-source rights and approved field evidence.
- Spatial filtering: PostGIS `ST_Intersects` with a WGS84 viewport envelope.
- Client clustering: MapLibre GeoJSON source clustering; clusters expand when clicked.
- Viewport updates: debounced requests after map movement; requests are aborted when superseded.

## Run locally

The default map style does not need a separate API key.

```bash
NEXT_PUBLIC_MAP_STYLE_URL=https://tiles.openfreemap.org/styles/dark
```

This optional entry is already included in `.env.example`. Restart the development server after editing environment variables.

## Location publication gate

A map point is returned only when all of the following are true:

1. `organization_locations.is_public = true`.
2. Coordinates exist and precision is not `unknown`.
3. Its linked evidence record has `rights_status = 'allowed'`.
4. The linked data source has `redistribution_status = 'allowed'`.
5. If the source requires attribution, a non-empty attribution string exists.
6. A `field_evidence` row exists for `entity_kind = 'location'`, the location UUID, `field_path = 'coordinates'`, the same evidence record, and `review_status = 'approved'`.

Conditional/unknown/prohibited rights are excluded until an explicit publication workflow can satisfy their terms. A publicly accessible address is not sufficient by itself to publish a coordinate.

## API

`GET /api/map/locations`

| Parameter | Rule |
|---|---|
| `role` | `all` (default), `developer` or `publisher` |
| `country` | Optional ISO 3166-1 alpha-2 code |
| `q` | Optional organization-name search; max 100 characters |
| `bbox` | Optional `west,south,east,north`, in WGS84 |
| `limit` | 1–500; default 250 |

The response includes only organization name/ID, roles, public city/country, location kind, precision, longitude/latitude for the approved public point and its source/attribution. It does not expose street address, private notes, original payloads or unpublished field values.

The API requests one extra row to report whether the limit truncated the response. The map reloads data when the viewport changes and when the developer/publisher/all filter changes.

## Attribution and availability

The map displays the required provider attribution:

**OpenFreeMap © OpenMapTiles · Data from OpenStreetMap**

OpenFreeMap says commercial usage is allowed, its public instance is free and does not require an API key, and attribution is required. Its public free service is provided as-is, has no SLA or personalized support, and may be discontinued or changed. Review the current [OpenFreeMap Terms of Service](https://openfreemap.org/tos/), [FAQ](https://openfreemap.org/) and [Quick Start](https://openfreemap.org/quick_start/) before production deployment.

For an application requiring predictable availability, replace the style URL with a contracted map provider or a self-hosted tile stack. Do not treat the public instance as an uptime guarantee.

MapLibre GL JS is licensed under BSD-3-Clause. OpenStreetMap-derived data remains subject to its own data licence and attribution requirements; the app's AGPL licence does not relicense tiles or map data.

## Known limitations

- The current schema has no bulk world-country boundary import or geocoder.
- Only organizations with reviewed, rights-cleared public office coordinates appear.
- The API caps each viewport response at 500 points; users need to zoom in when the response is truncated.
- Crossing the anti-meridian omits the viewport bbox and requests the global filtered set, still capped at 500.
- No production tile SLA, self-hosted tiles, offline downloads, route calculations or map editing UI are included.
