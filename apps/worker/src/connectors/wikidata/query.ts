const ENDPOINT = "https://query-next.wikidata.org/sparql";
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;
const MAX_RETRIES = 2;

export type WikidataBindingValue = {
  value?: string;
  type?: string;
  datatype?: string;
};

export type WikidataOrganizationBinding = {
  item?: WikidataBindingValue;
  itemLabel?: WikidataBindingValue;
  kind?: WikidataBindingValue;
  countryCode?: WikidataBindingValue;
  countryLabel?: WikidataBindingValue;
  inception?: WikidataBindingValue;
};

export class WikidataQueryError extends Error {
  readonly safeCode: string;

  constructor(message: string, safeCode: string) {
    super(message);
    this.name = "WikidataQueryError";
    this.safeCode = safeCode;
  }
}

export function buildWikidataOrganizationQuery(
  limit = DEFAULT_LIMIT,
  afterQid?: string,
): string {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new Error("Wikidata page size must be an integer between 1 and 500");
  }
  if (afterQid && !/^Q[1-9][0-9]*$/.test(afterQid)) {
    throw new Error("Wikidata cursor must be a valid QID");
  }

  const cursorFilter = afterQid
    ? 'FILTER(STR(?item) > "http://www.wikidata.org/entity/' + afterQid + '")'
    : "";

  return [
    "PREFIX wd: <http://www.wikidata.org/entity/>",
    "PREFIX wdt: <http://www.wikidata.org/prop/direct/>",
    "PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>",
    "SELECT DISTINCT ?item ?itemLabel ?kind ?countryCode ?countryLabel ?inception",
    "WHERE {",
    "  {",
    "    SELECT ?item (SAMPLE(?candidateLabel) AS ?itemLabel)",
    "    WHERE {",
    "      VALUES ?candidateKind { wd:Q210167 wd:Q1137109 }",
    "      ?item wdt:P31 ?candidateKind ; rdfs:label ?candidateLabel .",
    '      FILTER(LANG(?candidateLabel) = "en")',
    "      " + cursorFilter,
    "    }",
    "    GROUP BY ?item",
    "    ORDER BY STR(?item)",
    "    LIMIT " + String(limit),
    "  }",
    "  ?item wdt:P31 ?kind .",
    "  VALUES ?kind { wd:Q210167 wd:Q1137109 }",
    "  OPTIONAL {",
    "    ?item wdt:P17 ?country .",
    "    OPTIONAL { ?country wdt:P297 ?countryCode . }",
    '    OPTIONAL { ?country rdfs:label ?countryLabel . FILTER(LANG(?countryLabel) = "en") }',
    "  }",
    "  OPTIONAL { ?item wdt:P571 ?inception . }",
    "}",
    "ORDER BY STR(?item)",
  ].filter(Boolean).join("\n");
}

function retryDelayMs(response: Response, attempt: number): number {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) return Math.max(1000, Math.min(60_000, seconds * 1000));
    const date = Date.parse(retryAfter);
    if (Number.isFinite(date)) return Math.max(1000, Math.min(60_000, date - Date.now()));
  }
  return Math.min(15_000, 1500 * (2 ** attempt));
}

const sleep = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export async function fetchWikidataOrganizations(
  query: string,
  contactUrl = "https://github.com/F4ntis/game-industry-atlas",
): Promise<WikidataOrganizationBinding[]> {
  const safeContact = contactUrl.trim().replace(/[\r\n]/g, "").slice(0, 200);
  if (!/^https:\/\//.test(safeContact)) {
    throw new Error("A public HTTPS project contact URL is required");
  }

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          Accept: "application/sparql-results+json",
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "User-Agent": "GAME-INDUSTRY-ATLAS/0.1 (" + safeContact + ")",
        },
        body: new URLSearchParams({ query }),
        signal: AbortSignal.timeout(45_000),
      });
    } catch (error) {
      if (attempt < MAX_RETRIES) {
        await sleep(Math.min(15_000, 1500 * (2 ** attempt)));
        continue;
      }
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
        throw new WikidataQueryError("Wikidata query timed out", "query_timeout");
      }
      throw new WikidataQueryError("Wikidata network request failed", "network_error");
    }

    if (response.status === 429 || response.status >= 500) {
      if (attempt < MAX_RETRIES) {
        await sleep(retryDelayMs(response, attempt));
        continue;
      }
      if (response.status === 429) {
        throw new WikidataQueryError("Wikidata rate limit reached after bounded retries", "http_429");
      }
      throw new WikidataQueryError("Wikidata service is temporarily unavailable", "http_5xx");
    }

    if (!response.ok) {
      throw new WikidataQueryError("Wikidata rejected the discovery query", "http_error");
    }

    let payload: {
      results?: {
        bindings?: WikidataOrganizationBinding[];
      };
    };
    try {
      payload = await response.json() as typeof payload;
    } catch {
      throw new WikidataQueryError("Wikidata returned an invalid response", "invalid_json");
    }

    if (!Array.isArray(payload.results?.bindings)) {
      throw new WikidataQueryError("Wikidata response did not contain result bindings", "invalid_shape");
    }
    return payload.results.bindings;
  }

  throw new WikidataQueryError("Wikidata request did not complete", "request_failed");
}

export function getLastWikidataQid(bindings: readonly WikidataOrganizationBinding[]): string | null {
  let lastQid: string | null = null;
  for (const binding of bindings) {
    const match = binding.item?.value?.match(/\/entity\/(Q[1-9][0-9]*)$/);
    if (match) lastQid = match[1];
  }
  return lastQid;
}
