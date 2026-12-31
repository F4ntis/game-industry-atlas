# GG.deals price data integration

## Scope and provider contract

The desktop client requests prices through the GIA backend. It never contacts GG.deals directly and never contains the GG.deals API key.

The standard GG.deals Prices API returns two aggregated categories:

- `currentRetail` / `historicalRetail`: lowest current and historical retail prices from official stores;
- `currentKeyshops` / `historicalKeyshops`: keyshop prices.

GIA intentionally uses only the retail fields. Keyshop values are not requested for display, stored, forwarded or exposed by the desktop API. The standard endpoint does **not** return separate price rows for Steam, GOG, Epic Games Store or other individual retailers. A store-by-store breakdown requires access to the provider's Premium API and agreement with GG.deals.

The provider documents a limit of 100 game records per minute and 1,000 per hour. GIA limits each desktop price request to 10 game records and caches provider responses for one hour. In addition, the backend atomically reserves usage in PostgreSQL before every provider request: 80 records per minute and 900 per hour globally, plus 10 per minute and 100 per hour per client. Client identity is taken only from deployment edge headers (`CF-Connecting-IP` or `X-Real-IP`) and HMAC-hashed before storage; raw IP addresses are not written to the usage table. Configure the trusted reverse proxy to overwrite these headers. If neither header is present, requests share one fallback client bucket as well as the global quota rather than trusting a caller-supplied forwarding header. Configure one of the trusted edge headers in production so unrelated clients do not share that fallback bucket. A rejected request receives HTTP 429 and a `Retry-After` header. The optional `API_RATE_LIMIT_SALT` secret can be configured on the backend; otherwise the GG.deals key is used as the HMAC secret. GG.deals states that its underlying price catalogue is updated hourly; the desktop app does not claim that provider data is refreshed more frequently.

## API key setup

1. Revoke the key that was pasted into a chat or otherwise exposed, then generate a new key in your GG.deals account.
2. Open the environment-variable settings of the server hosting the GIA Next.js backend.
3. Add `GG_DEALS_API_KEY` with the newly generated value.
4. Redeploy/restart the backend and test `GET /api/desktop/health`. It reports only whether the provider is configured, never the secret itself.

For local development, add the key to the untracked local `.env.local` file. Do not commit that file. Do not use a `NEXT_PUBLIC_` variable. Do not place the key in GitHub Pages files, the Tauri UI, desktop preferences, a checked-in workflow, logs or issue reports.

The free GG.deals API plan is described for personal, hobby and open-source projects and requires attribution. Commercial use requires a separate agreement. Any future commercial distribution should be cleared with GG.deals before enabling this integration.

## Verified game mapping

Price lookup starts from a canonical GIA game UUID, not from an arbitrary ID supplied by the desktop client. The backend resolves a Steam app ID only when all of the following are true:

- `gia.external_identifiers` contains an identifier with `entity_kind = 'game'`, `namespace = 'steam.app'` and a numeric external ID;
- `gia.field_evidence` contains an approved, currently valid `external_identifiers.steam.app` field record for that game;
- the evidence record has allowed rights and its data source permits redistribution.

A missing or unreviewed Steam mapping produces no price result. Do not insert guessed Steam IDs or bypass the evidence review process to populate the price panel.

## API behaviour

- `GET /api/desktop/prices?gameIds=<uuid,...>&region=pl`
- A request can contain 1–10 GIA game UUIDs.
- Supported regions follow the GG.deals API documentation; the desktop UI defaults to `pl`.
- Responses expose only the provider title, GG.deals page URL, current retail low, historical retail low and currency.
- The API validates that product links are HTTPS URLs on `gg.deals` before returning them.
- GIA usage limits are reserved atomically in PostgreSQL before a provider call; exceeded limits return HTTP 429 with `Retry-After`.
- Rate-limit, provider, configuration and timeout errors are returned without echoing upstream request URLs or the API key.

The UI must keep a visible GG.deals attribution link on every view that displays price data. Product links use the GG.deals URL returned by the API; GIA does not turn these into direct retailer or keyshop links.

## Desktop batch comparison

The desktop Price intelligence view allows the user to select a supported GG.deals market and up to 10 catalogue games, including selections retained while paging through results. One request sends the selected GIA UUIDs and chosen region to the existing `/api/desktop/prices` endpoint; the server still verifies every Steam app mapping and applies the same atomic provider usage limits. The client presents each selected title, current lowest official-retail price, historical retail low and validated GG.deals source link. The market selector follows the API's supported region list; changing markets invalidates an in-flight lookup and clears the previous result. A clear-selection action removes the current batch without affecting catalogue filters. Completed comparisons can be exported as CSV with raw numeric prices, currency, selected market and validated GG.deals links. Cells are quoted and formula-like text prefixes are neutralized for safer spreadsheet import. Games without a returned price record are explicitly marked as unavailable; they are never assigned a zero price. Individual one-game lookups remain supported.

## Product separation

GitHub Pages remains a static website. It does not receive or call the GG.deals key and does not embed live prices. The Tauri desktop app is a separate client which calls the separately deployed GIA backend. The backend owns provider credentials, database access, evidence checks, caching and price requests.

## References

- [GG.deals Prices API documentation](https://gg.deals/api/prices/)
- [GG.deals API overview and terms](https://gg.deals/api/)


## Request safety and proxy configuration

GG.deals responses are read through a streaming JSON parser with a 1 MiB maximum body size. The price endpoint does not blindly trust client-provided forwarding headers. Rate-limit identity uses a shared fallback bucket unless `GIA_TRUSTED_CLIENT_IP_HEADER` is set to `cf-connecting-ip` or `x-real-ip`. Only configure it when the application origin is inaccessible directly and the trusted reverse proxy overwrites the selected header. Never use `x-forwarded-for` from arbitrary internet clients as an identity source.
