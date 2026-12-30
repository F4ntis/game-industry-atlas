const OAUTH_URL = "https://id.twitch.tv/oauth2/token";
const API_BASE_URL = "https://api.igdb.com/v4";
const MAX_RETRIES = 2;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_PAGE_SIZE = 250;

export type IgdbEntityKind = "games" | "companies";
export type IgdbRecord = Record<string, unknown>;

export class IgdbApiError extends Error {
  readonly safeCode: string;

  constructor(message: string, safeCode: string) {
    super(message);
    this.name = "IgdbApiError";
    this.safeCode = safeCode;
  }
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

const pause = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

async function readJson(response: Response): Promise<unknown> {
  const declaredLength = Number(response.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_RESPONSE_BYTES) {
    throw new IgdbApiError("IGDB response exceeded the configured size limit", "response_too_large");
  }
  const raw = await response.text();
  if (Buffer.byteLength(raw, "utf8") > MAX_RESPONSE_BYTES) {
    throw new IgdbApiError("IGDB response exceeded the configured size limit", "response_too_large");
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new IgdbApiError("IGDB returned invalid JSON", "invalid_json");
  }
}

function positiveInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new IgdbApiError(label + " must be a positive safe integer", "invalid_request");
  }
  return value;
}

export function buildIgdbQuery(
  entityKind: IgdbEntityKind,
  limit = 100,
  afterId?: number,
): string {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
    throw new IgdbApiError("IGDB page size must be an integer between 1 and 250", "invalid_request");
  }
  const cursor = afterId === undefined ? "" : " where id > " + String(positiveInteger(afterId, "Cursor"));
  const fields = entityKind === "games"
    ? "id,name,slug,url,first_release_date,game_type.name,platforms.name,genres.name,involved_companies.company.name,involved_companies.developer,involved_companies.publisher"
    : "id,name,slug,url,websites.url";

  if (entityKind !== "games" && entityKind !== "companies") {
    throw new IgdbApiError("The requested IGDB endpoint is not supported", "invalid_request");
  }
  return "fields " + fields + ";" + cursor + " sort id asc; limit " + String(limit) + ";";
}

async function requestWithRetry(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  providerName: "Twitch OAuth" | "IGDB",
): Promise<Response> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        ...init,
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      if (attempt < MAX_RETRIES) {
        await pause(Math.min(15_000, 1500 * (2 ** attempt)));
        continue;
      }
      const code = error instanceof Error && error.name === "TimeoutError" ? "request_timeout" : "network_error";
      throw new IgdbApiError(providerName + " request failed", code);
    }

    if (response.status === 429 || response.status >= 500) {
      if (attempt < MAX_RETRIES) {
        await pause(retryDelayMs(response, attempt));
        continue;
      }
      throw new IgdbApiError(
        providerName + (response.status === 429 ? " rate limit reached after bounded retries" : " is temporarily unavailable"),
        response.status === 429 ? "http_429" : "http_5xx",
      );
    }
    if (!response.ok) {
      throw new IgdbApiError(providerName + " rejected the request", "http_error");
    }
    return response;
  }

  throw new IgdbApiError(providerName + " request did not complete", "request_failed");
}

export async function fetchIgdbAccessToken(
  clientId: string,
  clientSecret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ accessToken: string; expiresIn: number }> {
  const normalizedClientId = clientId.trim();
  const normalizedClientSecret = clientSecret.trim();
  if (!normalizedClientId || !normalizedClientSecret || normalizedClientId.length > 200 || normalizedClientSecret.length > 500) {
    throw new IgdbApiError("IGDB client credentials are missing or invalid", "credentials_missing");
  }

  const body = new URLSearchParams({
    client_id: normalizedClientId,
    client_secret: normalizedClientSecret,
    grant_type: "client_credentials",
  });
  const response = await requestWithRetry(
    OAUTH_URL,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    },
    fetchImpl,
    "Twitch OAuth",
  );
  const payload = await readJson(response);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new IgdbApiError("Twitch OAuth returned an invalid response", "invalid_shape");
  }

  const accessToken = (payload as Record<string, unknown>).access_token;
  const expiresIn = (payload as Record<string, unknown>).expires_in;
  if (
    typeof accessToken !== "string" ||
    accessToken.length < 10 ||
    accessToken.length > 20_000 ||
    typeof expiresIn !== "number" ||
    !Number.isSafeInteger(expiresIn) ||
    expiresIn < 60
  ) {
    throw new IgdbApiError("Twitch OAuth response did not contain a valid access token", "invalid_shape");
  }

  return { accessToken, expiresIn };
}

export async function fetchIgdbPage(
  entityKind: IgdbEntityKind,
  clientId: string,
  accessToken: string,
  limit = 100,
  afterId?: number,
  fetchImpl: typeof fetch = fetch,
): Promise<IgdbRecord[]> {
  const normalizedClientId = clientId.trim();
  const normalizedToken = accessToken.trim();
  if (!normalizedClientId || !normalizedToken) {
    throw new IgdbApiError("IGDB Client ID and access token are required", "credentials_missing");
  }

  const response = await requestWithRetry(
    API_BASE_URL + "/" + entityKind,
    {
      method: "POST",
      headers: {
        "Client-ID": normalizedClientId,
        Authorization: "Bearer " + normalizedToken,
        Accept: "application/json",
        "Content-Type": "text/plain; charset=utf-8",
      },
      body: buildIgdbQuery(entityKind, limit, afterId),
    },
    fetchImpl,
    "IGDB",
  );

  const payload = await readJson(response);
  if (!Array.isArray(payload)) {
    throw new IgdbApiError("IGDB response must be an array of records", "invalid_shape");
  }
  return payload.filter((row): row is IgdbRecord =>
    Boolean(row) && typeof row === "object" && !Array.isArray(row),
  );
}
