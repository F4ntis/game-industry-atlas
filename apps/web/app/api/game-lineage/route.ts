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
import { authorizeApiRequest } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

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

export async function GET(request: Request) {
  const session = await authorizeApiRequest(request, "read_review_queues");
  if (session instanceof Response) return session;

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
  const session = await authorizeApiRequest(request, "submit_lineage", true);
  if (session instanceof Response) return session;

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
        submittedByLabel: session.user.githubLogin,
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
  const session = await authorizeApiRequest(request, "review_candidates", true);
  if (session instanceof Response) return session;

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
      reviewerLabel: session.user.githubLogin,
      reviewNote: typeof body.reviewNote === "string" ? body.reviewNote : null,
    });
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
