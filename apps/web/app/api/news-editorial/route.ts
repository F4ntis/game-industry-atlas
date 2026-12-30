import { timingSafeEqual } from "node:crypto";
import { isDatabaseConfigured } from "@gia/database";
import {
  NewsEditorialError,
  createPendingNewsItem,
  listNewsForEditorial,
  reviewNewsItem,
  searchNewsEditorialEvidence,
  searchNewsEditorialGames,
  type NewsEditorialStatus,
  type NewsEditorialAction,
} from "@gia/database/newsroom-editorial";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

function authState(request: Request): "authorized" | "unauthorized" | "not_configured" {
  const expected = process.env.GIA_REVIEW_TOKEN?.trim();
  if (!expected || expected.length < 32) return "not_configured";

  const authorization = request.headers.get("authorization") ?? "";
  const provided = authorization.match(/^Bearer (.+)$/i)?.[1];
  if (!provided) return "unauthorized";

  const expectedBytes = Buffer.from(expected, "utf8");
  const providedBytes = Buffer.from(provided, "utf8");
  if (expectedBytes.length !== providedBytes.length) return "unauthorized";
  return timingSafeEqual(expectedBytes, providedBytes) ? "authorized" : "unauthorized";
}

function authFailure(state: "unauthorized" | "not_configured") {
  return Response.json(
    {
      error: state === "not_configured" ? "review_access_not_configured" : "unauthorized",
      message: state === "not_configured"
        ? "Newsroom editorial access is not configured on this server."
        : "A valid review token is required.",
    },
    { status: state === "not_configured" ? 503 : 401, headers: noStore },
  );
}

function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

async function parseBody(request: Request): Promise<Record<string, unknown> | Response> {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 8_192) {
    return Response.json({ error: "invalid_request", message: "Request body must be 8 KiB or smaller." }, {
      status: 400, headers: noStore,
    });
  }

  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 8_192) {
      return Response.json({ error: "invalid_request", message: "Request body must be 8 KiB or smaller." }, {
        status: 400, headers: noStore,
      });
    }
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return Response.json({ error: "invalid_request", message: "Request body must be a JSON object." }, {
        status: 400, headers: noStore,
      });
    }
    return value as Record<string, unknown>;
  } catch {
    return Response.json({ error: "invalid_request", message: "Request body must be valid JSON." }, {
      status: 400, headers: noStore,
    });
  }
}

function databaseUnavailable() {
  return Response.json(
    { error: "database_not_configured", message: "The newsroom editorial database is not configured." },
    { status: 503, headers: noStore },
  );
}

function errorResponse(error: unknown) {
  if (error instanceof NewsEditorialError) {
    const status = error.code === "news_not_found" || error.code === "evidence_not_found" || error.code === "game_not_found"
      ? 404
      : error.code === "invalid_request"
        ? 400
        : 409;
    return Response.json({ error: error.code, message: error.message }, { status, headers: noStore });
  }
  if ((error as { code?: string })?.code === "23505") {
    return Response.json({ error: "duplicate_url", message: "A newsroom item already uses this canonical URL." }, {
      status: 409, headers: noStore,
    });
  }
  return Response.json({ error: "newsroom_request_failed", message: "The newsroom editorial request could not be completed." }, {
    status: 503, headers: noStore,
  });
}

function authorizedRequest(request: Request) {
  const state = authState(request);
  if (state !== "authorized") return authFailure(state);
  if (!hasSameOrigin(request)) {
    return Response.json(
      { error: "origin_not_allowed", message: "Cross-origin editorial requests are not allowed." },
      { status: 403, headers: noStore },
    );
  }
  if (!isDatabaseConfigured()) return databaseUnavailable();
  return null;
}

export async function GET(request: Request) {
  const failure = authorizedRequest(request);
  if (failure) return failure;

  const params = new URL(request.url).searchParams;
  const lookup = params.get("lookup");
  const query = params.get("q") ?? "";

  try {
    if (lookup === "evidence") {
      const data = await searchNewsEditorialEvidence(query);
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    if (lookup === "games") {
      const data = await searchNewsEditorialGames(query);
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    if (lookup !== null) {
      return Response.json({ error: "invalid_lookup", message: "lookup must be evidence or games." }, {
        status: 400, headers: noStore,
      });
    }

    const statusValue = params.get("status") ?? "pending_review";
    const allowed: NewsEditorialStatus[] = ["pending_review", "approved", "published", "rejected", "withdrawn"];
    const status = statusValue === "all" ? "all" : allowed.includes(statusValue as NewsEditorialStatus)
      ? statusValue as NewsEditorialStatus
      : null;
    if (!status) {
      return Response.json({
        error: "invalid_status",
        message: "status must be pending_review, approved, published, rejected, withdrawn or all.",
      }, { status: 400, headers: noStore });
    }
    const data = await listNewsForEditorial(status);
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const failure = authorizedRequest(request);
  if (failure) return failure;

  const body = await parseBody(request);
  if (body instanceof Response) return body;

  try {
    const created = await createPendingNewsItem({
      evidenceRecordId: typeof body.evidenceRecordId === "string" ? body.evidenceRecordId : "",
      headline: typeof body.headline === "string" ? body.headline : "",
      summary: typeof body.summary === "string" ? body.summary : null,
      eventDate: typeof body.eventDate === "string" ? body.eventDate : null,
      sourcePublishedAt: typeof body.sourcePublishedAt === "string" ? body.sourcePublishedAt : null,
      relatedGameId: typeof body.relatedGameId === "string" && body.relatedGameId ? body.relatedGameId : null,
    });
    return Response.json({ data: created }, { status: 201, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  const failure = authorizedRequest(request);
  if (failure) return failure;

  const body = await parseBody(request);
  if (body instanceof Response) return body;

  const allowedActions: NewsEditorialAction[] = ["approve", "reject", "publish", "withdraw"];
  if (typeof body.action !== "string" || !allowedActions.includes(body.action as NewsEditorialAction)) {
    return Response.json({ error: "invalid_action", message: "action must be approve, reject, publish or withdraw." }, {
      status: 400, headers: noStore,
    });
  }

  try {
    const data = await reviewNewsItem({
      newsItemId: typeof body.newsItemId === "string" ? body.newsItemId : "",
      action: body.action as NewsEditorialAction,
      reviewNote: typeof body.reviewNote === "string" ? body.reviewNote : null,
    });
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
