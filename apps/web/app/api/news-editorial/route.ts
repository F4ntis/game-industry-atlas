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
import { authorizeApiRequest, hasAppPermission } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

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

export async function GET(request: Request) {
  const session = await authorizeApiRequest(request, "read_review_queues");
  if (session instanceof Response) return session;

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
  const session = await authorizeApiRequest(request, "submit_newsroom", true);
  if (session instanceof Response) return session;

  const body = await parseBody(request);
  if (body instanceof Response) return body;

  try {
    const created = await createPendingNewsItem({
      actorUserId: session.user.id,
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
  const session = await authorizeApiRequest(request, "review_newsroom", true);
  if (session instanceof Response) return session;

  const body = await parseBody(request);
  if (body instanceof Response) return body;

  const allowedActions: NewsEditorialAction[] = ["approve", "reject", "publish", "withdraw"];
  if (typeof body.action !== "string" || !allowedActions.includes(body.action as NewsEditorialAction)) {
    return Response.json({ error: "invalid_action", message: "action must be approve, reject, publish or withdraw." }, {
      status: 400, headers: noStore,
    });
  }

  if ((body.action === "publish" || body.action === "withdraw") &&
      !hasAppPermission(session.user.roles, "publish_canonical")) {
    return Response.json({ error: "permission_denied", message: "Publisher permission is required to publish or withdraw newsroom items." }, { status: 403, headers: noStore });
  }

  try {
    const data = await reviewNewsItem({
      actorUserId: session.user.id,
      newsItemId: typeof body.newsItemId === "string" ? body.newsItemId : "",
      action: body.action as NewsEditorialAction,
      reviewNote: typeof body.reviewNote === "string" ? body.reviewNote : null,
    });
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
