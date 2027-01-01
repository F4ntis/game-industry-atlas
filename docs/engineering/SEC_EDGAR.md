# SEC EDGAR — implementation, reliability and operations

## 1. Status and product boundary

The read-only **Financial data** workspace is implemented in the Tauri client source for the upcoming 0.4.1 build and in the native Rust desktop prototype under `apps/desktop/native-rust/`. The already published Tauri 0.4.0 installer is unchanged and does not include the view. The native Rust prototype remains a parallel migration target and must not replace the shipping Tauri application until feature parity, Windows installer, upgrade/uninstall, accessibility and performance acceptance checks pass.

The integration is a research view, not a canonical GIA financial-data connector:

- GitHub Pages remains a fully static website. It does not call SEC endpoints and does not receive SEC Company Facts as part of its snapshot.
- The desktop client calls only the separately hosted GIA API. It never calls SEC directly.
- The Next.js backend is the only component that sends SEC requests and owns `SEC_EDGAR_USER_AGENT`.
- SEC facts are not written to PostgreSQL, the canonical financial-observation tables, or the public website.
- The lookup is on demand and read-only. A human must inspect the original filing, issuer identity, period, accounting concept and currency before creating a canonical GIA observation.
- The SEC's public data APIs require no API key. Do not invent, request or add an SEC API key.

## 2. Request architecture

```text
Tauri desktop UI / native Rust prototype
  -> GET /api/desktop/sec-financials?ticker=EA
    -> validate ticker and server-side SEC_EDGAR_USER_AGENT
    -> SEC adapter (apps/web/lib/sec-edgar.ts)
      -> SEC company ticker index
      -> exact ticker -> CIK match
      -> SEC Company Facts for that CIK
      -> bounded normalization to selected annual US-GAAP facts
    <- normalized response + SEC attribution
  <- validated response, rendered in the Financial data workspace

GitHub Pages -> no SEC request
Canonical GIA database -> no SEC write
Tauri production installer -> unchanged by this prototype
```

The implementation is split across:

| Location | Responsibility |
| --- | --- |
| `apps/web/lib/sec-edgar.ts` | Input validation, SEC request policy, ticker resolution, response bounds, fact filtering and normalization |
| `apps/web/lib/bounded-json.ts` | Streaming JSON size limit, UTF-8 validation and JSON parsing |
| `apps/web/app/api/desktop/sec-financials/route.ts` | Read-only GET endpoint, error translation, cache headers and desktop CORS |
| `apps/web/app/api/desktop/health/route.ts` | Reports whether the server-side SEC User-Agent is valid |
| `apps/desktop/ui/app.js` and `apps/desktop/ui/core.js` | Tauri Financial data view, exact-ticker input validation, safe filing links and request states |
| `apps/desktop/native-rust/src/api.rs` | Typed response models, backend request, client-side limits and safe error handling |
| `apps/desktop/native-rust/src/app.rs` | Asynchronous ticker lookup, loading/error states, results table and filing links |
| `apps/web/test/sec-edgar.test.mjs` | SEC adapter and normalization regression tests |

## 3. Official SEC endpoints

The adapter uses fixed HTTPS destinations only:

1. Ticker index: `https://www.sec.gov/files/company_tickers.json`
2. Company Facts: `https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json`

The CIK in the Company Facts URL is resolved from the SEC ticker index. The caller cannot supply an arbitrary URL or use the endpoint as a caller-controlled CIK proxy. The index is matched against the complete normalized ticker, not a substring.

Do not switch the index URL to an old endpoint that redirects. Redirects are handled manually and any 3xx response is rejected. This avoids silently following an upstream redirect and forwarding the configured User-Agent/contact identity to another host.

Official references:

- [EDGAR Application Programming Interfaces](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
- [SEC Developer Resources](https://www.sec.gov/about/developer-resources)
- [Accessing EDGAR Data and fair access](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data)
- [SEC Webmaster FAQ — declaring an automated User-Agent](https://www.sec.gov/about/webmaster-frequently-asked-questions)
- [SEC Internet Security Policy](https://www.sec.gov/about/privacy-information)

## 4. Backend configuration and identity

Set `SEC_EDGAR_USER_AGENT` in the environment of the separately hosted Next.js backend. Example format:

```text
GAME INDUSTRY ATLAS ops@example.org
```

Replace the example address with a monitored project contact email. The value must:

- identify the application with a descriptive text prefix;
- contain a valid contact email address;
- be no longer than 300 characters;
- contain no carriage-return or line-feed characters.

The same validator is used by the SEC route and the desktop health endpoint. Health reports `providers.secEdgar.configured = true` only when the value passes validation; a non-empty but invalid value is not reported as configured.

Keep the variable server-side. Do not place the contact identity in the Rust application, Tauri assets, browser JavaScript, GitHub Pages, logs, screenshots or public configuration files. `.env.example` intentionally leaves the value empty. No SEC API key is required.

## 5. Input validation and issuer resolution

The public desktop endpoint is:

```http
GET /api/desktop/sec-financials?ticker=EA
```

Ticker normalization:

- requires a string;
- trims surrounding whitespace and converts it to uppercase;
- permits 1–10 characters;
- permits ASCII letters, numbers, dots and hyphens;
- requires the first character to be a letter or number;
- rejects slashes, URL syntax, whitespace inside the ticker and arbitrary CIK values.

Resolution outcomes:

| Condition | HTTP | Error code | Behaviour |
| --- | ---: | --- | --- |
| Missing, empty or invalid ticker | 400 | `invalid_ticker` | Stop before any SEC request |
| No exact SEC index match | 404 | `sec_ticker_not_found` | Return not found; do not guess another issuer |
| Multiple exact matches | 409 | `sec_ticker_ambiguous` | Return ambiguity; do not choose one silently |
| Company Facts CIK differs from the resolved CIK | 502 | `sec_company_identity_mismatch` | Reject the payload |

The issuer name and CIK are taken from the SEC response after validation. If Company Facts contains a CIK, it must match the CIK resolved from the ticker index. A mismatch fails closed.

## 6. Facts included in the first version

The adapter returns four selected US-GAAP measures:

| Output key | Label | Preferred SEC concept(s), in lookup order |
| --- | --- | --- |
| `revenue` | Revenue | `RevenueFromContractWithCustomerExcludingAssessedTax`, `Revenues`, `SalesRevenueNet`, `RevenueFromContractWithCustomerIncludingAssessedTax` |
| `operatingIncome` | Operating income | `OperatingIncomeLoss` |
| `netIncome` | Net income | `NetIncomeLoss` |
| `totalAssets` | Total assets | `Assets` |

The adapter uses the first preferred concept that has eligible observations. It does not add alternative tags together. It does not currently return issuer-specific custom taxonomies or IFRS-only concepts.

### Annual filing rules

Accepted forms:

- `10-K` and `10-K/A`;
- `20-F` and `20-F/A`;
- `40-F` and `40-F/A`.

A fact must also have `fp = FY` and valid ISO dates for its period end and filing date.

For duration measures (revenue, operating income and net income):

- a valid period start is required;
- the reported duration must be between 330 and 400 days inclusive;
- quarterly and shorter year-to-date observations are excluded.

For the instantaneous balance-sheet measure (total assets), a period start must not be present. The period end is displayed as the “as of” date.

The normalizer accepts three-letter uppercase unit identifiers and prefers `USD` when available. It keeps the reported value and unit; it does not convert foreign currencies, apply exchange rates, scale values to thousands/millions, or infer missing values. If the preferred concept has no eligible facts in the selected unit, the next concept or unit is considered.

If multiple eligible filings report the same period end, the latest `filed` date is retained. Results are ordered newest first and limited to five observations per measure. Annual amendments are included, so a later amendment can supersede an earlier value for the same period.

### Interpretation limits

- An empty metric means “no supported fact was found”, not zero.
- Issuers with IFRS-only or custom-tag-only disclosures may have missing values.
- Fiscal years do not necessarily align across issuers.
- Identically named measures can have different accounting contexts.
- Units and currencies can differ. The app does not make unlike currencies directly comparable.
- The selected facts are not a complete income statement, cash-flow statement, market-price feed, forecast, valuation, analyst estimate or estimate of game sales.
- A latest-filed observation can reflect a restatement or amendment; the app preserves the filing date and source link but does not provide a complete revision history.

Open the original SEC filing before relying on or comparing any fact.

## 7. Normalized response contract

A successful response has this shape (illustrative values only):

```json
{
  "data": {
    "company": {
      "ticker": "EA",
      "cik": "0000712515",
      "name": "Electronic Arts Inc.",
      "url": "https://www.sec.gov/edgar/browse/?CIK=0000712515"
    },
    "taxonomy": "us-gaap",
    "metrics": [
      {
        "key": "revenue",
        "label": "Revenue",
        "observations": [
          {
            "periodStart": "2025-04-01",
            "periodEnd": "2026-03-31",
            "value": 7500000000,
            "unit": "USD",
            "form": "10-K",
            "filedAt": "2026-05-20",
            "accessionNumber": "0000712515-26-000001",
            "filingUrl": "https://www.sec.gov/Archives/edgar/data/712515/000071251526000001/0000712515-26-000001-index.htm"
          }
        ]
      }
    ],
    "observedAt": "2026-12-31T12:00:00.000Z"
  },
  "attribution": {
    "provider": "U.S. Securities and Exchange Commission (SEC) EDGAR",
    "url": "https://www.sec.gov/edgar"
  },
  "scope": "annual_us_gaap_facts_research_preview"
}
```

The endpoint returns normalized selected metrics, not the complete Company Facts payload. Each observation preserves the reported unit, fiscal period, form, filing date and accession number when valid. If an accession number is missing or malformed, the link falls back to the issuer's SEC page rather than constructing an untrusted filing URL.

## 8. Network policy, retries and caching

### Request pacing

The adapter serializes SEC request starts and enforces a minimum 250 ms interval within each running backend process (at most four request starts per second per process). The SEC currently publishes a maximum rate of 10 requests per second per user across machines. The local limiter is deliberately below that ceiling.

**Important deployment constraint:** this limiter is process-local. Multiple server instances do not share its queue. Before horizontally scaling the backend, move SEC request pacing to a shared egress limiter or a single SEC-fetch service so the aggregate rate stays below the SEC limit.

### Timeouts and retries

- Each outbound SEC request has a 12-second timeout.
- The adapter makes at most three attempts in total.
- Network failures, HTTP 429 and HTTP 5xx are eligible for bounded retry.
- Network retry delays use exponential backoff (1.5 seconds, then 3 seconds).
- For 429/5xx, a valid `Retry-After` value is respected and bounded to 1–60 seconds. Without it, the backoff is bounded to 15 seconds.
- Other non-success HTTP statuses are not retried.
- Response bodies for 3xx, retryable statuses and other non-retryable HTTP failures are cancelled before returning or waiting.
- No automatic retry is performed by the desktop UI after the backend reports a terminal error; the user gets an explicit retry action.

### Cache behaviour

| Data | SEC fetch cache | Desktop endpoint response |
| --- | ---: | --- |
| Company ticker index | 24 hours | 5 minutes, stale-while-revalidate up to 1 hour |
| Company Facts by CIK | 1 hour | 5 minutes, stale-while-revalidate up to 1 hour |

The Next.js fetch cache is keyed by the fixed upstream URL and configured revalidation interval. Error responses from the GIA route use `Cache-Control: no-store`. The app does not persist Company Facts locally or include them in its Saved records store.

### Response-size and redirect protection

- SEC JSON is capped at 12 MiB.
- A valid oversized `Content-Length` is rejected before reading the body.
- If the header is missing or inaccurate, the streaming reader enforces the same limit.
- Invalid UTF-8, invalid JSON, empty bodies and oversized bodies fail closed; partial JSON is never normalized.
- Redirects are not followed. Any 3xx response is rejected so the configured User-Agent is not forwarded to a new host.
- The adapter uses fixed SEC HTTPS URLs and never accepts a caller-supplied upstream URL.

## 9. Error contract

The route returns a stable `error` code and safe `message`. It does not return upstream response bodies, stack traces, User-Agent values or contact details.

| Condition | HTTP | Error code | Client behaviour |
| --- | ---: | --- | --- |
| Invalid ticker | 400 | `invalid_ticker` | Ask for a valid ticker; do not retry automatically |
| SEC User-Agent missing/invalid | 503 | `sec_edgar_not_configured` | Show backend configuration guidance |
| Ticker absent from SEC index | 404 | `sec_ticker_not_found` | Show not found |
| Ticker resolves ambiguously | 409 | `sec_ticker_ambiguous` | Show ambiguity; no guessed result |
| Company Facts CIK mismatch | 502 | `sec_company_identity_mismatch` | Reject data and show temporary provider error |
| SEC redirects | 502 | `sec_edgar_redirect_blocked` | Reject redirect; verify upstream endpoint configuration |
| SEC rejects request | 502 | `sec_edgar_rejected` | Check SEC User-Agent configuration and provider availability |
| SEC rate limit persists after retries | 429 | `sec_edgar_rate_limited` | Return `Retry-After`; do not retry before it |
| SEC timeout | 504 | `sec_edgar_timeout` | Show timeout and offer explicit retry |
| SEC network/5xx failure | 502 | `sec_edgar_unavailable` | Show temporary unavailability and offer retry |
| Response exceeds 12 MiB | 502 | `sec_edgar_response_too_large` | Reject response; do not render partial data |
| Invalid UTF-8, JSON or empty response | 502 | `sec_edgar_invalid_response` | Reject response; do not render partial data |

Unexpected exceptions are translated to a generic `sec_edgar_unavailable` response. Internal exception text is not returned to the desktop client.

For HTTP 429, the route sets the `Retry-After` header and disables caching. Do not strip this header in a reverse proxy.

## 10. Desktop client behaviour

The Tauri Financial data view validates and normalizes the ticker before calling the same read-only backend endpoint. It displays the selected annual measures, fiscal periods, reported currency, filing form and filed date, and opens only validated SEC issuer/filing links. Loading, invalid ticker, backend configuration, provider failure and empty-data states are shown explicitly. This view is part of the upcoming 0.4.1 source build; the published 0.4.0 installer remains unchanged.

The native Rust client:

1. validates and normalizes the ticker before sending a request;
2. sends the request asynchronously through its shared backend HTTP client;
3. keeps the UI responsive while the request runs;
4. displays loading, configuration, not-found, error and empty-data states;
5. ignores stale responses after a newer lookup;
6. provides a deliberate retry action after terminal errors;
7. verifies that the returned ticker matches the requested ticker;
8. rejects metric/observation counts above the supported bounds;
9. renders the reported numeric value and unit without currency conversion;
10. opens only HTTPS SEC issuer/filing links on `sec.gov` or `www.sec.gov`.

A company with no supported facts must show the explicit “no supported annual facts” state. It must not display fabricated zeroes or carry forward a previous issuer's facts. The current Tauri release remains independent of this native prototype.

## 11. Deployment checklist

Before enabling the feature on a hosted backend:

- [ ] Configure `SEC_EDGAR_USER_AGENT` with the application name and monitored contact email.
- [ ] Verify `GET /api/desktop/health` reports `providers.secEdgar.configured = true`.
- [ ] Verify the desktop client's configured backend URL points to the deployed GIA API, not GitHub Pages.
- [ ] Verify no SEC User-Agent/contact identity is present in client assets, logs or published Pages files.
- [ ] Verify outbound requests use only the two fixed SEC HTTPS destinations.
- [ ] Verify the SEC index and Company Facts cache policies are active.
- [ ] Verify that SEC 429 responses preserve `Retry-After`.
- [ ] Verify that the deployment is a single SEC egress process, or provide a shared limiter before running multiple instances.
- [ ] Confirm the backend can serve SEC research without requiring PostgreSQL or an SEC API key.
- [ ] Confirm no Company Facts payload is inserted into the canonical database or static snapshot.

## 12. Verification commands and coverage

Run from the repository root:

```powershell
npm run validate:app
npm run validate:docs
npm run web:test

cargo fmt --manifest-path apps/desktop/native-rust/Cargo.toml -- --check
cargo test --manifest-path apps/desktop/native-rust/Cargo.toml --locked
cargo clippy --manifest-path apps/desktop/native-rust/Cargo.toml --all-targets --locked -- -D warnings
cargo build --manifest-path apps/desktop/native-rust/Cargo.toml --release --locked
```

The SEC adapter tests cover descriptive User-Agent/contact validation, ticker normalization and ambiguous/not-found resolution, annual/quarterly filtering, duration validation, exact issuer CIK consistency, fixed upstream destinations, redirect blocking, HTTP 403 rejection, transient 503 retry success, bounded 429 and 5xx retries, safe error-body handling, invalid JSON/UTF-8, declared and streamed response-size limits, and annual amendments. Native Rust tests cover ticker validation, typed response parsing, numeric-value preservation, response-size bounds, backend error handling, all 3xx redirect statuses and official SEC link restrictions.

The CI workflow also builds the existing Tauri installer. A successful native compile is not, by itself, proof that the prototype is ready to replace the Tauri release.

## 13. Known limitations and work required before release

1. **Shared rate limiting:** the SEC request queue is process-local. A shared limiter is required before multiple backend instances can issue SEC requests.
2. **Data coverage:** only selected US-GAAP concepts and annual filings are included. IFRS-only and issuer-specific custom tags are not normalized.
3. **Comparability:** values retain reported units and currencies. The UI does not normalize or compare different currencies.
4. **Limited history:** the response is capped at five observations per metric and does not expose a full amendment/restatement history.
5. **Issuer lookup:** the SEC ticker index is an association file and may be incomplete or ambiguous. The app deliberately refuses to guess.
6. **Production desktop release:** the SEC workspace is included in the Tauri 0.4.1 development source and the native Rust prototype. The published Tauri 0.4.0 release remains unchanged; native Rust must not replace Tauri until parity and Windows acceptance are complete.
7. **Acceptance testing:** keyboard navigation, accessibility, high-DPI rendering, clean install, upgrade, uninstall, crash recovery and real-device performance measurements remain release gates.

Do not mark the desktop migration complete, remove Tauri, or claim a native performance improvement until the remaining release gates have passing evidence.
