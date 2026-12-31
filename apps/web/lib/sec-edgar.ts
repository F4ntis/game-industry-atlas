const FACTS_URL = "https://data.sec.gov/api/xbrl/companyfacts/";
const ALLOWED_FORMS = new Set(["10-K", "20-F", "40-F"]);
const MIN_INTERVAL_MS = 250;
const MAX_SEC_RESPONSE_BYTES = 12 * 1024 * 1024;

type SecFetchInit = RequestInit & { next?: { revalidate: number } };
type SecFetcher = (url: string, init?: SecFetchInit) => Promise<Response>;

export class SecEdgarError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAfterSeconds: number | null;

  constructor(code: string, message: string, status: number, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = "SecEdgarError";
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const METRICS = [
  { key: "revenue", label: "Revenue", concepts: [
    "RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet",
    "RevenueFromContractWithCustomerIncludingAssessedTax",
  ], duration: true },
  { key: "operatingIncome", label: "Operating income", concepts: ["OperatingIncomeLoss"], duration: true },
  { key: "netIncome", label: "Net income", concepts: ["NetIncomeLoss"], duration: true },
  { key: "totalAssets", label: "Total assets", concepts: ["Assets"], duration: false },
] as const;

let lastRequestAt = 0;
let requestQueue: Promise<void> = Promise.resolve();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForRequestSlot(): Promise<void> {
  const slot = requestQueue.then(async () => {
    const delay = Math.max(0, MIN_INTERVAL_MS - (Date.now() - lastRequestAt));
    if (delay) await sleep(delay);
    lastRequestAt = Date.now();
  });
  requestQueue = slot.catch(() => undefined);
  await slot;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function isoDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? null : value;
}

export function normalizeSecTicker(value: unknown): string {
  if (typeof value !== "string") {
    throw new SecEdgarError("invalid_ticker", "Provide a valid SEC-listed company ticker.", 400);
  }
  const ticker = value.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9.-]{0,9}$/.test(ticker)) {
    throw new SecEdgarError("invalid_ticker", "Ticker must contain 1–10 letters, numbers, dots or hyphens.", 400);
  }
  return ticker;
}

export function normalizeSecUserAgent(value: unknown): string {
  if (typeof value !== "string") {
    throw new SecEdgarError("sec_edgar_not_configured", "SEC_EDGAR_USER_AGENT is not configured.", 503);
  }
  const agent = value.trim();
  const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(agent);
  if (agent.length < 10 || agent.length > 300 || /[\r\n]/.test(agent) || !email) {
    throw new SecEdgarError(
      "sec_edgar_not_configured",
      "SEC_EDGAR_USER_AGENT must identify the application and include a valid contact email address.",
      503,
    );
  }
  return agent;
}

function retryDelay(response: Response, attempt: number): number {
  const value = response.headers.get("retry-after");
  if (value) {
    const seconds = Number(value);
    if (Number.isFinite(seconds)) return Math.max(1000, Math.min(60_000, seconds * 1000));
    const date = Date.parse(value);
    if (Number.isFinite(date)) return Math.max(1000, Math.min(60_000, date - Date.now()));
  }
  return Math.min(15_000, 1500 * (2 ** attempt));
}


async function readSecJson(response: Response): Promise<unknown> {
  const declaredLength = response.headers.get("content-length");
  if (
    declaredLength &&
    /^\\d+$/.test(declaredLength) &&
    Number(declaredLength) > MAX_SEC_RESPONSE_BYTES
  ) {
    try {
      await response.body?.cancel();
    } catch {}
    throw new SecEdgarError(
      "sec_edgar_response_too_large",
      "SEC EDGAR returned a response larger than the configured safety limit.",
      502,
    );
  }

  if (!response.body) {
    throw new SecEdgarError(
      "sec_edgar_invalid_response",
      "SEC EDGAR returned an empty response.",
      502,
    );
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_SEC_RESPONSE_BYTES) {
        try {
          await reader.cancel();
        } catch {}
        throw new SecEdgarError(
          "sec_edgar_response_too_large",
          "SEC EDGAR returned a response larger than the configured safety limit.",
          502,
        );
      }
      chunks.push(value);
    }
  } catch (error) {
    try {
      await reader.cancel();
    } catch {}
    throw error;
  }

  const payload = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    payload.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(payload)) as unknown;
  } catch {
    throw new SecEdgarError(
      "sec_edgar_invalid_response",
      "SEC EDGAR returned invalid JSON.",
      502,
    );
  }
}

async function fetchSecJson(
  url: string,
  agent: string,
  revalidate: number,
  fetcher: SecFetcher,
): Promise<unknown> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await waitForRequestSlot();
    let response: Response;
    try {
      response = await fetcher(url, {
        method: "GET",
        headers: { Accept: "application/json", "User-Agent": agent },
        cache: "force-cache",
        next: { revalidate },
        signal: AbortSignal.timeout(12_000),
      });
    } catch (error) {
      if (attempt < 2) {
        await sleep(1500 * (2 ** attempt));
        continue;
      }
      const code = error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)
        ? "sec_edgar_timeout" : "sec_edgar_unavailable";
      throw new SecEdgarError(code, "SEC EDGAR could not be reached within the allowed time.", code === "sec_edgar_timeout" ? 504 : 502);
    }
    if (response.status === 429 || response.status >= 500) {
      const delay = retryDelay(response, attempt);
      if (attempt < 2) {
        await sleep(delay);
        continue;
      }
      if (response.status === 429) {
        throw new SecEdgarError("sec_edgar_rate_limited", "SEC EDGAR rate limit reached. Try again later.", 429, Math.ceil(delay / 1000));
      }
      throw new SecEdgarError("sec_edgar_unavailable", "SEC EDGAR is temporarily unavailable.", 502);
    }
    if (!response.ok) {
      throw new SecEdgarError("sec_edgar_rejected", "SEC EDGAR rejected the request. Check the configured User-Agent.", 502);
    }
    return readSecJson(response);
  }
  throw new SecEdgarError("sec_edgar_unavailable", "SEC EDGAR request did not complete.", 502);
}

function filingUrl(cik: string, accession: string | null): string {
  if (!accession || !/^\d{10}-\d{2}-\d{6}$/.test(accession)) {
    return "https://www.sec.gov/edgar/browse/?CIK=" + encodeURIComponent(cik);
  }
  const compact = accession.replace(/-/g, "");
  return "https://www.sec.gov/Archives/edgar/data/" + String(Number(cik)) + "/" + compact + "/" + accession + "-index.htm";
}

function normalizeConcept(
  concepts: Record<string, unknown>,
  name: string,
  isDuration: boolean,
  cik: string,
) {
  const units = record(record(concepts[name])?.units);
  if (!units) return [];
  const entries = Object.entries(units)
    .filter(([unit, rows]) => /^[A-Z]{3}$/.test(unit) && Array.isArray(rows))
    .sort(([a], [b]) => (a === "USD" ? -1 : b === "USD" ? 1 : a.localeCompare(b)));
  for (const [unit, rawRows] of entries) {
    const facts = (rawRows as unknown[]).flatMap((raw) => {
      const item = record(raw);
      if (
        !item || typeof item.val !== "number" || !Number.isFinite(item.val) ||
        typeof item.form !== "string" || !ALLOWED_FORMS.has(item.form) || item.fp !== "FY"
      ) return [];
      const end = isoDate(item.end);
      const filed = isoDate(item.filed);
      if (!end || !filed) return [];
      const start = isoDate(item.start);
      if (isDuration) {
        if (!start) return [];
        const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
        if (days < 330 || days > 400) return [];
      } else if (item.start !== undefined && item.start !== null) {
        return [];
      }
      const accession = typeof item.accn === "string" && /^\d{10}-\d{2}-\d{6}$/.test(item.accn)
        ? item.accn : null;
      return [{
        periodStart: start,
        periodEnd: end,
        value: item.val,
        unit,
        form: item.form,
        filedAt: filed,
        accessionNumber: accession,
        filingUrl: filingUrl(cik, accession),
      }];
    });
    if (facts.length) {
      const latest = new Map<string, typeof facts[number]>();
      for (const fact of facts) {
        const previous = latest.get(fact.periodEnd);
        if (!previous || fact.filedAt > previous.filedAt) latest.set(fact.periodEnd, fact);
      }
      return [...latest.values()].sort((a, b) => b.periodEnd.localeCompare(a.periodEnd)).slice(0, 5);
    }
  }
  return [];
}

export function normalizeSecFinancialMetrics(payload: unknown, cik: string) {
  const root = record(payload);
  const usGaap = record(record(root?.facts)?.["us-gaap"]);
  return METRICS.map((metric) => {
    let observations: ReturnType<typeof normalizeConcept> = [];
    if (usGaap) {
      for (const concept of metric.concepts) {
        observations = normalizeConcept(usGaap, concept, metric.duration, cik);
        if (observations.length) break;
      }
    }
    return { key: metric.key, label: metric.label, observations };
  });
}

export async function lookupSecFinancials(
  tickerValue: unknown,
  userAgentValue: unknown,
  fetcher: SecFetcher = (url, init) => fetch(url, init as RequestInit),
) {
  const ticker = normalizeSecTicker(tickerValue);
  const agent = normalizeSecUserAgent(userAgentValue);
  const index = record(await fetchSecJson("https://www.sec.gov/files/company_tickers.json", agent, 86_400, fetcher));
  const matches = index ? Object.values(index).flatMap((raw) => {
    const item = record(raw);
    if (
      !item || typeof item.ticker !== "string" || typeof item.title !== "string" ||
      typeof item.cik_str !== "number" || !Number.isSafeInteger(item.cik_str) ||
      item.cik_str <= 0 || item.ticker.trim().toUpperCase() !== ticker
    ) return [];
    return [{ cik: String(item.cik_str).padStart(10, "0"), name: item.title.trim().slice(0, 200) }];
  }) : [];
  if (!matches.length) throw new SecEdgarError("sec_ticker_not_found", "No SEC-listed company matched ticker " + ticker + ".", 404);
  if (matches.length > 1) throw new SecEdgarError("sec_ticker_ambiguous", "This ticker is ambiguous in the SEC company index.", 409);

  const company = matches[0];
  const facts = await fetchSecJson(FACTS_URL + "CIK" + company.cik + ".json", agent, 3600, fetcher);
  const factsRoot = record(facts);
  const cik = typeof factsRoot?.cik === "number" && Number.isSafeInteger(factsRoot.cik)
    ? String(factsRoot.cik).padStart(10, "0") : company.cik;
  const name = typeof factsRoot?.entityName === "string" ? factsRoot.entityName.trim().slice(0, 200) : company.name;
  return {
    company: { ticker, cik, name, url: "https://www.sec.gov/edgar/browse/?CIK=" + encodeURIComponent(cik) },
    taxonomy: "us-gaap" as const,
    metrics: normalizeSecFinancialMetrics(facts, cik),
    observedAt: new Date().toISOString(),
  };
}
