# Read-only directory API

The first directory API exposes reviewed organization and game records from PostgreSQL. These endpoints are read-only; they do not create or alter source records.

## Organizations

`GET /api/organizations`

| Parameter | Required | Rule |
|---|---:|---|
| `role` | No | `developer` (default) or `publisher` |
| `country` | No | ISO 3166-1 alpha-2, e.g. `PL` |
| `q` | No | Search organization and legal names; maximum 100 characters |
| `page` | No | Integer from 1 to 10000; default 1 |
| `pageSize` | No | 1–50; default 20 |

Example:

```http
GET /api/organizations?role=developer&country=PL&q=studio&page=1&pageSize=20
```

Organization results include the organization-unit identifier, display name, slug, type, operating status, legal name, founding date, company roles, public city/country and last approved field-evidence review timestamp.

The endpoint does not return street addresses, exact coordinates, private office details or legal registry documents.

## Games

`GET /api/games`

| Parameter | Required | Rule |
|---|---:|---|
| `status` | No | `rumoured`, `announced`, `in_development`, `early_access`, `released`, `cancelled`, `unknown` |
| `country` | No | ISO 3166-1 alpha-2 release region |
| `platform` | No | Canonical platform key |
| `q` | No | Search canonical and alternate titles; maximum 100 characters |
| `page` | No | Positive integer; default 1 |
| `pageSize` | No | 1–50; default 20 |

Example:

```http
GET /api/games?status=announced&platform=example-platform-key&q=example&page=1&pageSize=20
```

Game results include developer/publisher credits, platform names, development status, known release dates and last approved field-evidence review timestamp.

## Responses and behaviour

Successful responses use the shape:

```json
{
  "data": [],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 0,
    "totalPages": 0
  },
  "filters": {}
}
```

- `400 invalid_query`: a filter is malformed or outside the documented range.
- `503 database_not_configured`: no database connection string is configured.
- `503 directory_unavailable` / `503 catalogue_unavailable`: the database could not serve the query.
- Responses use shared-cache guidance of 60 seconds with stale-while-revalidate up to 5 minutes. Error responses are never cached.
- Results are ordered deterministically by normalized name and ID.
- All filters use parameterized SQL. Pagination is capped at 50 rows per request.
- No record is created by a GET request.

## Source and trust model

An API result is only as good as the records already approved in the database. Directory results do not imply that the atlas has imported every studio, publisher or game. New records must arrive through source-aware ingestion and review. Unknown source rights are not interpreted as permission to publish source payloads.
