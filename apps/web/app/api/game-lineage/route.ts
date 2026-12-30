import { timingSafeEqual } from "node:crypto";
import { isDatabaseConfigured } from "@gia/database";
import {
  GameLineageCurationError,
  createPendingGameLineage,
  listGameLineageForCuration,
  searchGameLineageGames,
  searchGameLineageEvidence,
  reviewGameLineage,
  previewGameLineageImport,
  importGameLineageBatch,
  type GameLineageReviewStatus,
  type GameLineageKind,
} from "@gia/database/game-lineage";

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
        ? "Game lineage curation access is not configured on this server."
        : "A valid review token is required.",
    },
    { status: state === "not_configured" ? 503 : 401, headers: noStore },
  );
}

function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

async function parseBody(request: Request, maxBytes = 8_192): Promise<Record<string, unknown> | Response> {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > maxBytes) {
    return Response.json({ error: "invalid_request", message: "Request body exceeds the allowed size." }, {
      status: 400, headers: noStore,
    });
  }

  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > maxBytes) {
      return Response.json({ error: "invalid_request", message: "Request body exceeds the allowed size." }, {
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
    { error: "database_not_configured", message: "The curation database is not configured." },
    { status: 503, headers: noStore },
  );
}

function errorResponse(error: unknown) {
  if (error instanceof GameLineageCurationError) {
    const status = error.code === "relation_not_found" || error.code === "game_not_found" || error.code === "evidence_not_found"
      ? 404
      : error.code === "invalid_request" || error.code === "invalid_relation_kind" || error.code === "invalid_import"
        ? 400
        : 409;
    return Response.json({ error: error.code, message: error.message }, { status, headers: noStore });
  }
  if ((error as { code?: string })?.code === "23505") {
    return Response.json({ error: "relation_exists", message: "This relationship already exists." }, {
      status: 409, headers: noStore,
    });
  }
  return Response.json({ error: "game_lineage_request_failed", message: "The game relationship request could not be completed." }, {
    status: 503, headers: noStore,
  });
}

function authorizedRequest(request: Request) {
  const state = authState(request);
  if (state !== "authorized") return authFailure(state);
  if (!hasSameOrigin(request)) {
    return Response.json(
      { error: "origin_not_allowed", message: "Cross-origin curation requests are not allowed." },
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
    if (lookup === "games") {
      const data = await searchGameLineageGames(query);
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    if (lookup === "evidence") {
      const data = await searchGameLineageEvidence(query);
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    if (lookup !== null) {
      return Response.json({
        error: "invalid_lookup",
        message: "lookup must be games or evidence.",
      }, { status: 400, headers: noStore });
    }

    const statusValue = params.get("status") ?? "pending";
    const allowed: GameLineageReviewStatus[] = ["pending", "approved", "rejected"];
    const status = statusValue === "all" ? "all" : allowed.includes(statusValue as GameLineageReviewStatus)
      ? statusValue as GameLineageReviewStatus
      : null;
    if (!status) {
      return Response.json({
        error: "invalid_status",
        message: "status must be pending, approved, rejected or all.",
      }, { status: 400, headers: noStore });
    }

    const data = await listGameLineageForCuration(status);
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const failure = authorizedRequest(request);
  if (failure) return failure;

  const body = await parseBody(request, 256 * 1024);
  if (body instanceof Response) return body;

  try {
    if (body.mode === "bulk_preview") {
      const data = await previewGameLineageImport(body.rows);
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    if (body.mode === "bulk_commit") {
      const data = await importGameLineageBatch({
        batchLabel: typeof body.batchLabel === "string" ? body.batchLabel : "",
        submittedByLabel: typeof body.submittedByLabel === "string" ? body.submittedByLabel : "",
        rows: body.rows,
      });
      return Response.json({ data }, { status: 201, headers: noStore });
    }

    const created = await createPendingGameLineage({
      sourceGameId: typeof body.sourceGameId === "string" ? body.sourceGameId : "",
      targetGameId: typeof body.targetGameId === "string" ? body.targetGameId : "",
      relationKind: typeof body.relationKind === "string" ? body.relationKind as GameLineageKind : "" as GameLineageKind,
      evidenceRecordId: typeof body.evidenceRecordId === "string" ? body.evidenceRecordId : "",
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

  if (body.reviewStatus !== "approved" && body.reviewStatus !== "rejected") {
    return Response.json({ error: "invalid_review_status", message: "reviewStatus must be approved or rejected." }, {
      status: 400, headers: noStore,
    });
  }

  try {
    const data = await reviewGameLineage({
      relationId: typeof body.relationId === "string" ? body.relationId : "",
      reviewStatus: body.reviewStatus,
      reviewerLabel: typeof body.reviewerLabel === "string" ? body.reviewerLabel : "",
      reviewNote: typeof body.reviewNote === "string" ? body.reviewNote : null,
    });
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
