import {
  lookupSecFinancials,
  normalizeSecUserAgent,
  normalizeSecTicker,
  SecEdgarError,
} from "@/lib/sec-edgar";
import { desktopOptions, withDesktopCors } from "@/lib/desktop-cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respond(request: Request, body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return withDesktopCors(request, Response.json(body, {
    status,
    headers: {
      "Cache-Control": status === 200
        ? "public, max-age=300, stale-while-revalidate=3600"
        : "no-store",
      ...extraHeaders,
    },
  }));
}

export function OPTIONS(request: Request) {
  return desktopOptions(request);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  let ticker: string;
  let userAgent: string;
  try {
    ticker = normalizeSecTicker(url.searchParams.get("ticker"));
    userAgent = normalizeSecUserAgent(process.env.SEC_EDGAR_USER_AGENT);
  } catch (error) {
    if (error instanceof SecEdgarError) {
      return respond(request, { error: error.code, message: error.message }, error.status);
    }
    return respond(request, { error: "invalid_ticker", message: "Provide a valid SEC-listed company ticker." }, 400);
  }

  try {
    const data = await lookupSecFinancials(ticker, userAgent);
    return respond(request, {
      data,
      attribution: {
        provider: "U.S. Securities and Exchange Commission (SEC) EDGAR",
        url: "https://www.sec.gov/edgar",
      },
      scope: "annual_us_gaap_facts_research_preview",
    });
  } catch (error) {
    if (error instanceof SecEdgarError) {
      const headers: Record<string, string> = {};
      if (error.retryAfterSeconds !== null) {
        headers["Retry-After"] = String(error.retryAfterSeconds);
        headers["Cache-Control"] = "no-store";
      }
      return respond(request, { error: error.code, message: error.message }, error.status, headers);
    }
    return respond(request, {
      error: "sec_edgar_unavailable",
      message: "SEC financial data is temporarily unavailable.",
    }, 502);
  }
}
