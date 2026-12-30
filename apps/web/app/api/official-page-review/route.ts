import { isDatabaseConfigured } from "@gia/database";
import {
  OfficialPageDiscoveryError,
  listOfficialPageCandidates,
  listOfficialPageCandidateEvents,
  reviewOfficialPageCandidate,
  type OfficialPageCandidateFilters,
} from "@gia/database/official-pages";
import { authorizeApiRequest } from "@/lib/api-auth";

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
  const session = await authorizeApiRequest(request, "read_review_queues");
  if (session instanceof Response) return session;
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
  const session = await authorizeApiRequest(request, "review_candidates", true);
  if (session instanceof Response) return session;
  const parsed = await parseBody(request);
  if (parsed instanceof Response) return parsed;
  if (
    parsed.action !== "review" ||
    typeof parsed.candidateId !== "string" ||
    (parsed.decision !== "accepted" && parsed.decision !== "rejected") ||
    typeof parsed.reviewerLabel !== "string" ||
    typeof parsed.rationale !== "string"
  ) {
    return Response.json({ error: "invalid_request", message: "action=review, candidateId, decision and rationale are required." }, {
      status: 400, headers: noStore,
    });
  }
  try {
    const data = await reviewOfficialPageCandidate(
      parsed.candidateId,
      parsed.decision,
      session.user.githubLogin,
      parsed.rationale,
    );
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
