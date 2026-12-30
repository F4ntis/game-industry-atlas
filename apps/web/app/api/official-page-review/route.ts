import { timingSafeEqual } from "node:crypto";
import { isDatabaseConfigured } from "@gia/database";
import {
  OfficialPageDiscoveryError,
  listOfficialPageCandidates,
  listOfficialPageCandidateEvents,
  reviewOfficialPageCandidate,
  type OfficialPageCandidateFilters,
} from "@gia/database/official-pages";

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

function authorize(request: Request, mutation = false) {
  const state = authState(request);
  if (state !== "authorized") {
    return Response.json({
      error: state === "not_configured" ? "review_access_not_configured" : "unauthorized",
      message: state === "not_configured"
        ? "Official page review access is not configured on this server."
        : "A valid review token is required.",
    }, { status: state === "not_configured" ? 503 : 401, headers: noStore });
  }
  const origin = request.headers.get("origin");
  if (mutation && origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: "origin_not_allowed", message: "Cross-origin review requests are not allowed." }, {
      status: 403, headers: noStore,
    });
  }
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "database_not_configured", message: "The official page review database is not configured." }, {
      status: 503, headers: noStore,
    });
  }
  return null;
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

function errorResponse(error: unknown) {
  if (error instanceof OfficialPageDiscoveryError) {
    const status = error.code === "candidate_not_found" || error.code === "source_not_found" || error.code === "entity_not_found"
      ? 404
      : error.code === "invalid_request"
        ? 400
        : 409;
    return Response.json({ error: error.code, message: error.message }, { status, headers: noStore });
  }
  return Response.json(
    { error: "official_page_review_failed", message: "The official page review request could not be completed." },
    { status: 503, headers: noStore },
  );
}

export async function GET(request: Request) {
  const failure = authorize(request);
  if (failure) return failure;
  const params = new URL(request.url).searchParams;
  try {
    if (params.get("lookup") === "events") {
      const candidateId = params.get("candidateId");
      if (!candidateId) {
        return Response.json({ error: "invalid_request", message: "candidateId is required for history." }, {
          status: 400, headers: noStore,
        });
      }
      const data = await listOfficialPageCandidateEvents(candidateId);
      return Response.json({ data }, { status: 200, headers: noStore });
    }

    const status = params.get("status") ?? "pending";
    const entityKind = params.get("kind") ?? "all";
    const page = Number(params.get("page") ?? "1");
    const pageSize = Number(params.get("pageSize") ?? "20");
    const filters: OfficialPageCandidateFilters = {
      status: status as OfficialPageCandidateFilters["status"],
      entityKind: entityKind as OfficialPageCandidateFilters["entityKind"],
      query: params.get("q") ?? "",
      page,
      pageSize,
    };
    const result = await listOfficialPageCandidates(filters);
    return Response.json({
      data: result.items,
      pagination: { page: result.page, pageSize: result.pageSize, total: result.total, totalPages: result.totalPages },
    }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  const failure = authorize(request, true);
  if (failure) return failure;
  const parsed = await parseBody(request);
  if (parsed instanceof Response) return parsed;
  if (
    parsed.action !== "review" ||
    typeof parsed.candidateId !== "string" ||
    (parsed.decision !== "accepted" && parsed.decision !== "rejected") ||
    typeof parsed.reviewerLabel !== "string" ||
    typeof parsed.rationale !== "string"
  ) {
    return Response.json({ error: "invalid_request", message: "action=review, candidateId, decision, reviewerLabel and rationale are required." }, {
      status: 400, headers: noStore,
    });
  }
  try {
    const data = await reviewOfficialPageCandidate(
      parsed.candidateId,
      parsed.decision,
      parsed.reviewerLabel,
      parsed.rationale,
    );
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
