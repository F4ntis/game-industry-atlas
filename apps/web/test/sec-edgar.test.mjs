import assert from "node:assert/strict";
import test from "node:test";
import {
  lookupSecFinancials,
  normalizeSecFinancialMetrics,
  normalizeSecUserAgent,
  normalizeSecTicker,
  SecEdgarError,
} from "../lib/sec-edgar.ts";

const userAgent = "GAME INDUSTRY ATLAS test contact@example.com";
const tickerIndex = {
  "0": { cik_str: 320193, ticker: "AAPL", title: "Apple Inc." },
  "1": { cik_str: 789019, ticker: "MSFT", title: "Microsoft Corporation" },
};
function fact(value, start, end, form = "10-K", fp = "FY", filed = "2025-10-30", accession = "0000320193-25-000001") {
  return { val: value, start, end, form, fp, filed, accn: accession };
}
const companyFacts = {
  cik: 320193,
  entityName: "Apple Inc.",
  facts: {
    "us-gaap": {
      RevenueFromContractWithCustomerExcludingAssessedTax: {
        units: { USD: [
          fact(391_000_000_000, "2024-09-29", "2025-09-27"),
          fact(80_000_000_000, "2025-06-29", "2025-09-27", "10-Q", "Q4"),
        ] },
      },
      OperatingIncomeLoss: { units: { USD: [fact(120_000_000_000, "2024-09-29", "2025-09-27")] } },
      NetIncomeLoss: { units: { USD: [fact(100_000_000_000, "2024-09-29", "2025-09-27")] } },
      Assets: { units: { USD: [{
        val: 360_000_000_000, end: "2025-09-27", form: "10-K", fp: "FY",
        filed: "2025-10-30", accn: "0000320193-25-000001",
      }] } },
    },
  },
};

test("requires a declared SEC user agent with a contact email", () => {
  assert.equal(normalizeSecUserAgent(userAgent), userAgent);
  assert.throws(() => normalizeSecUserAgent("GAME INDUSTRY ATLAS"), (error) =>
    error instanceof SecEdgarError && error.code === "sec_edgar_not_configured");
  assert.throws(() => normalizeSecUserAgent("contact@example.com"), /must identify/);
  assert.throws(() => normalizeSecUserAgent("invalid\nheader contact@example.com"), /must identify/);
});

test("normalizes ticker input and rejects unsafe values", () => {
  assert.equal(normalizeSecTicker(" msft "), "MSFT");
  assert.throws(() => normalizeSecTicker("MSFT/../../"), /Ticker must contain/);
  assert.throws(() => normalizeSecTicker(""), /Ticker must contain/);
});

test("keeps annual reported facts and ignores quarterly values", () => {
  const metrics = normalizeSecFinancialMetrics(companyFacts, "0000320193");
  const revenue = metrics.find((metric) => metric.key === "revenue");
  assert.equal(revenue?.observations.length, 1);
  assert.equal(revenue?.observations[0].value, 391_000_000_000);
  assert.equal(revenue?.observations[0].form, "10-K");
  assert.equal(metrics.find((metric) => metric.key === "totalAssets")?.observations[0].value, 360_000_000_000);
  assert.equal(metrics.find((metric) => metric.key === "netIncome")?.observations.length, 1);
});

test("ignores incomplete, non-annual and implausible duration facts", () => {
  const invalidFacts = {
    facts: { "us-gaap": { RevenueFromContractWithCustomerExcludingAssessedTax: { units: { USD: [
      fact(50, "2025-01-01", "2025-09-30"),
      fact(75, "2025-01-01", "2025-12-31", "10-Q", "FY"),
      { val: 100, end: "not-a-date", form: "10-K", fp: "FY", filed: "2026-02-01" },
    ] } } } },
  };
  assert.equal(normalizeSecFinancialMetrics(invalidFacts, "0000000001")
    .find((metric) => metric.key === "revenue")?.observations.length, 0);
});

test("resolves exact ticker through SEC index and only uses fixed SEC endpoints", async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, init });
    if (url === "https://www.sec.gov/files/company_tickers.json") {
      return new Response(JSON.stringify(tickerIndex), { status: 200 });
    }
    if (url === "https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json") {
      return new Response(JSON.stringify(companyFacts), { status: 200 });
    }
    throw new Error("Unexpected URL");
  };
  const result = await lookupSecFinancials("aapl", userAgent, fetcher);
  assert.equal(result.company.ticker, "AAPL");
  assert.equal(result.company.cik, "0000320193");
  assert.equal(result.company.name, "Apple Inc.");
  assert.equal(result.metrics.find((metric) => metric.key === "revenue")?.observations[0].value, 391_000_000_000);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.init.headers["User-Agent"] === userAgent));
  assert.ok(calls.every((call) => call.init.next.revalidate > 0));
  assert.ok(calls.every((call) => call.init.redirect === "manual"));
});

test("returns a not-found error for tickers outside the SEC index", async () => {
  const fetcher = async () => new Response(JSON.stringify(tickerIndex), { status: 200 });
  await assert.rejects(() => lookupSecFinancials("NOPE", userAgent, fetcher), (error) =>
    error instanceof SecEdgarError && error.status === 404);
});

test("blocks SEC redirects without following an off-origin Location", async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, init });
    return new Response(null, {
      status: 302,
      headers: { location: "https://example.invalid/redirected" },
    });
  };

  await assert.rejects(
    () => lookupSecFinancials("AAPL", userAgent, fetcher),
    (error) => error instanceof SecEdgarError &&
      error.code === "sec_edgar_redirect_blocked" && error.status === 502,
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://www.sec.gov/files/company_tickers.json");
  assert.equal(calls[0].init.redirect, "manual");
});

test("rejects Company Facts whose CIK differs from the exact ticker match", async () => {
  const mismatchedFacts = { ...companyFacts, cik: 789019 };
  const fetcher = async (url) => url === "https://www.sec.gov/files/company_tickers.json"
    ? new Response(JSON.stringify(tickerIndex), { status: 200 })
    : new Response(JSON.stringify(mismatchedFacts), { status: 200 });

  await assert.rejects(
    () => lookupSecFinancials("AAPL", userAgent, fetcher),
    (error) => error instanceof SecEdgarError &&
      error.code === "sec_company_identity_mismatch" && error.status === 502,
  );
});

test("keeps the most recently filed annual amendment for a fiscal period", () => {
  const amendedConcept = {
    ...companyFacts.facts["us-gaap"].RevenueFromContractWithCustomerExcludingAssessedTax,
    units: {
      USD: [
        ...companyFacts.facts["us-gaap"].RevenueFromContractWithCustomerExcludingAssessedTax.units.USD,
        fact(
          392_000_000_000,
          "2024-09-29",
          "2025-09-27",
          "10-K/A",
          "FY",
          "2025-11-05",
          "0000320193-25-000002",
        ),
      ],
    },
  };
  const payload = {
    facts: { "us-gaap": { RevenueFromContractWithCustomerExcludingAssessedTax: amendedConcept } },
  };
  const revenue = normalizeSecFinancialMetrics(payload, "0000320193")
    .find((metric) => metric.key === "revenue");

  assert.equal(revenue?.observations.length, 1);
  assert.equal(revenue?.observations[0].value, 392_000_000_000);
  assert.equal(revenue?.observations[0].form, "10-K/A");
});

test("returns an explicit conflict for duplicate exact ticker matches", async () => {
  const ambiguousIndex = {
    ...tickerIndex,
    "2": { cik_str: 1000045, ticker: "AAPL", title: "Another Apple issuer" },
  };
  let requests = 0;
  const fetcher = async () => {
    requests += 1;
    return new Response(JSON.stringify(ambiguousIndex), { status: 200 });
  };

  await assert.rejects(
    () => lookupSecFinancials("AAPL", userAgent, fetcher),
    (error) => error instanceof SecEdgarError &&
      error.code === "sec_ticker_ambiguous" && error.status === 409,
  );
  assert.equal(requests, 1, "an ambiguous ticker must not trigger Company Facts lookup");
});

test("rejects forbidden upstream HTTP responses without exposing provider bodies", async () => {
  const fetcher = async () => new Response("private upstream diagnostic", { status: 403 });

  await assert.rejects(
    () => lookupSecFinancials("AAPL", userAgent, fetcher),
    (error) => error instanceof SecEdgarError &&
      error.code === "sec_edgar_rejected" &&
      error.status === 502 &&
      !error.message.includes("private upstream diagnostic"),
  );
});

test("cancels the body of rejected non-retryable SEC HTTP responses", async () => {
  let cancelled = false;
  const body = new ReadableStream({
    cancel() {
      cancelled = true;
    },
  });
  const fetcher = async () => new Response(body, { status: 403 });

  await assert.rejects(
    () => lookupSecFinancials("AAPL", userAgent, fetcher),
    (error) => error instanceof SecEdgarError &&
      error.code === "sec_edgar_rejected" &&
      error.status === 502,
  );
  assert.equal(cancelled, true, "the rejected HTTP response body must be cancelled");
});

test("rejects malformed JSON and invalid UTF-8 without retrying the upstream response", async () => {
  for (const response of [
    new Response("{not-json", { status: 200 }),
    new Response(new Uint8Array([0xff, 0xfe, 0xfd]), { status: 200 }),
  ]) {
    let requests = 0;
    const fetcher = async () => {
      requests += 1;
      return response;
    };

    await assert.rejects(
      () => lookupSecFinancials("AAPL", userAgent, fetcher),
      (error) => error instanceof SecEdgarError &&
        error.code === "sec_edgar_invalid_response" &&
        error.status === 502,
    );
    assert.equal(requests, 1, "malformed payloads must not be retried");
  }
});

test("retries a transient SEC 503 response and succeeds with bounded attempts", async () => {
  let indexRequests = 0;
  const fetcher = async (url) => {
    if (url === "https://www.sec.gov/files/company_tickers.json") {
      indexRequests += 1;
      if (indexRequests === 1) {
        return new Response("temporarily unavailable", {
          status: 503,
          headers: { "retry-after": "0" },
        });
      }
      return new Response(JSON.stringify(tickerIndex), { status: 200 });
    }
    return new Response(JSON.stringify(companyFacts), { status: 200 });
  };

  const result = await lookupSecFinancials("AAPL", userAgent, fetcher);
  assert.equal(result.company.ticker, "AAPL");
  assert.equal(indexRequests, 2);
});

test("returns a bounded 429 error and Retry-After after the final SEC rate-limit retry", async () => {
  let requests = 0;
  const fetcher = async () => {
    requests += 1;
    return new Response("rate limit diagnostic", {
      status: 429,
      headers: { "retry-after": "0" },
    });
  };

  await assert.rejects(
    () => lookupSecFinancials("AAPL", userAgent, fetcher),
    (error) => error instanceof SecEdgarError &&
      error.code === "sec_edgar_rate_limited" &&
      error.status === 429 &&
      error.retryAfterSeconds === 1 &&
      !error.message.includes("rate limit diagnostic"),
  );
  assert.equal(requests, 3, "the adapter must stop after three attempts");
});

test("returns a bounded unavailable error after the final SEC 5xx retry", async () => {
  let requests = 0;
  const fetcher = async () => {
    requests += 1;
    return new Response("provider diagnostic", {
      status: 503,
      headers: { "retry-after": "0" },
    });
  };

  await assert.rejects(
    () => lookupSecFinancials("AAPL", userAgent, fetcher),
    (error) => error instanceof SecEdgarError &&
      error.code === "sec_edgar_unavailable" &&
      error.status === 502 &&
      !error.message.includes("provider diagnostic"),
  );
  assert.equal(requests, 3, "the adapter must stop after three attempts");
});

test("uses one preferred GAAP revenue concept rather than summing alternatives", () => {
  const payload = { facts: { "us-gaap": {
    RevenueFromContractWithCustomerExcludingAssessedTax: { units: { USD: [fact(10, "2024-01-01", "2024-12-31")] } },
    Revenues: { units: { USD: [fact(20, "2024-01-01", "2024-12-31")] } },
  } } };
  const metric = normalizeSecFinancialMetrics(payload, "0000000001").find((item) => item.key === "revenue");
  assert.equal(metric?.observations.length, 1);
  assert.equal(metric?.observations[0].value, 10);
});


test("rejects SEC responses whose declared content length exceeds the memory limit", async () => {
  const oversized = new Response("{}", {
    status: 200,
    headers: { "content-length": String(12 * 1024 * 1024 + 1) },
  });
  let requestNumber = 0;
  const fetcher = async () => {
    requestNumber += 1;
    return requestNumber === 1
      ? new Response(JSON.stringify(tickerIndex), { status: 200 })
      : oversized;
  };

  await assert.rejects(
    () => lookupSecFinancials("AAPL", userAgent, fetcher),
    (error) => error instanceof SecEdgarError && error.code === "sec_edgar_response_too_large",
  );
});

test("enforces the SEC response limit while streaming without Content-Length", async () => {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(12 * 1024 * 1024));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  const fetcher = async () => new Response(stream, { status: 200 });

  await assert.rejects(
    () => lookupSecFinancials("AAPL", userAgent, fetcher),
    (error) => error instanceof SecEdgarError && error.code === "sec_edgar_response_too_large",
  );
});
