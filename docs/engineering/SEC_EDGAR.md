# SEC EDGAR financial lookup

## Purpose and product boundary

The native Rust Windows desktop prototype's **Financial data** workspace provides a read-only research lookup for companies listed in the SEC's public company index. The currently distributed Tauri installer does not include this prototype workspace. The lookup is served by the GIA backend because the SEC data APIs are not intended to be called directly from a browser client.

This is not a canonical GIA financial record. The lookup does not create, update or publish a database observation. It is an on-demand view of annual facts reported by the issuer. Before a value is added to the canonical GIA database, a reviewer must check the linked filing, company identity, fiscal period, metric definition and accounting context.

GitHub Pages remains static and does not call SEC endpoints. The desktop app calls only the GIA backend; the backend performs the SEC requests.

## Public API and authentication

The SEC's submissions and XBRL APIs on `data.sec.gov` do not require authentication or an API key. The connector uses:

- `https://www.sec.gov/files/company_tickers.json` to resolve an exact ticker to a CIK;
- `https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json` to retrieve public company facts.

The SEC requires automated clients to declare a descriptive `User-Agent` containing a contact email. Configure `SEC_EDGAR_USER_AGENT` on the backend, for example:

```text
GAME INDUSTRY ATLAS admin@example.org
```

Replace the example address with a monitored project contact address before deployment. Do not put an email or other contact detail in the desktop client or GitHub Pages files. The backend returns a configuration error until the variable is set.

The SEC's published fair-access ceiling is 10 requests per second per user across all machines. GIA serializes outbound requests and applies a 250 ms minimum interval within each running backend process, with bounded retries for HTTP 429 and server errors. Keep aggregate outbound traffic from all deployed instances below the SEC limit; use a shared egress limiter if the backend is scaled horizontally. Responses are cached by the server (ticker index: 24 hours; company facts: 1 hour).

## Data scope and limitations

The first version deliberately exposes four annual US-GAAP measures:

- Revenue;
- Operating income;
- Net income;
- Total assets.

The connector prefers listed standard US-GAAP concepts and uses one matching concept per measure, rather than adding alternative tags together. It accepts annual 10-K, 10-K/A, 20-F, 20-F/A, 40-F and 40-F/A facts marked as fiscal-year data. Duration facts are accepted only when the reported period is approximately one year; quarterly and shorter year-to-date observations are excluded. When multiple filings report the same period, the latest filed observation is selected. The lookup returns up to five periods per measure and preserves each fact's reported unit, fiscal period, filing date, form and SEC filing link.

This is not a complete income statement, a realtime market feed, an analyst forecast or an estimate of game sales. Company Facts may use different accounting presentations across issuers; values can be absent, restated or reported in different currencies. The UI shows missing facts as unavailable rather than filling gaps or inferring values.

## Desktop API

`GET /api/desktop/sec-financials?ticker=EA`

The route:
- accepts one exact ticker of up to 10 letters, numbers, dots or hyphens;
- resolves the ticker using the SEC company index (no arbitrary URL or caller-supplied CIK proxy);
- sends the configured User-Agent only from the backend;
- returns normalized annual facts, issuer CIK and filing/source links;
- is read-only and does not require the GIA database.

## Deployment

Add `SEC_EDGAR_USER_AGENT` to the environment of the separately hosted Next.js backend. A valid contact email is required. No SEC API key is needed. The desktop app must be pointed at that backend URL in Connection settings.

This lookup is available from the next desktop installer release. The already published v0.4.0 installer is unchanged; a new installer must be built and released to include the feature.

## Official references

- [EDGAR Application Programming Interfaces](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
- [SEC Developer Resources and Fair Access](https://www.sec.gov/about/developer-resources)
- [SEC Webmaster FAQ: declaring a User-Agent](https://www.sec.gov/about/webmaster-frequently-asked-questions)


## Upstream request and response safety

SEC requests use manual redirect handling. Any 3xx response is rejected; the backend does not forward its User-Agent/contact identity to another host through an upstream redirect. Transient 429 and 5xx response bodies are cancelled before bounded retry delays.

The backend enforces a 12 MiB hard limit on SEC JSON response bodies. It checks a valid Content-Length before reading and enforces the same limit while streaming when the header is absent or inaccurate. Invalid UTF-8/JSON and oversized responses fail closed and are never partially normalized or returned to the desktop client.
