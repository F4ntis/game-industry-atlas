import { isDatabaseConfigured } from "@gia/database";
import {
  ExternalEntityCandidateError,
  listExternalEntityCandidates,
  linkExternalEntityCandidate,
  reviewExternalEntityCandidate,
  searchExternalEntityLinkEvidence,
  searchExternalEntityLinkTargets,
  type ExternalEntityCandidateKind,
  type ExternalEntityCandidateReviewStatus,
} from "@gia/database/external-candidates";
import { authorizeApiRequest, hasAppPermission } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

function errorResponse(error: unknown) {
  if (error instanceof ExternalEntityCandidateError) {
    const status = error.code === "candidate_not_found"
      ? 404
      : error.code === "invalid_request" || error.code === "invalid_status" || error.code === "invalid_entity_kind"
        ? 400
        : 409;
    return Response.json({ error: error.code, message: error.message }, { status, headers: noStore });
  }
  return Response.json(
    { error: "external_candidate_review_failed", message: "The external candidate review request could not be completed." },
    { status: 503, headers: noStore },
  );
}

export async function GET(request: Request) {
  const session = await authorizeApiRequest(request, "read_review_queues");
  if (session instanceof Response) return session;

  const params = new URL(request.url).searchParams;
  const lookup = params.get("lookup");
  const lookupQuery = params.get("q")?.trim() ?? "";
  if (lookup === "targets") {
    const kind = params.get("kind");
    if (kind !== "game" && kind !== "organization_unit") {
      return Response.json({ error: "invalid_kind", message: "kind must be game or organization_unit." }, {
        status: 400, headers: noStore,
      });
    }
    try {
      const data = await searchExternalEntityLinkTargets(kind, lookupQuery);
      return Response.json({ data }, { status: 200, headers: noStore });
    } catch (error) {
      return errorResponse(error);
    }
  }
  if (lookup === "evidence") {
    try {
      const data = await searchExternalEntityLinkEvidence(lookupQuery);
      return Response.json({ data }, { status: 200, headers: noStore });
    } catch (error) {
      return errorResponse(error);
    }
  }
  if (lookup !== null) {
    return Response.json({ error: "invalid_lookup", message: "lookup must be targets or evidence." }, {
      status: 400, headers: noStore,
    });
  }

  const statusValue = params.get("status") ?? "pending";
  const allowedStatuses: Array<ExternalEntityCandidateReviewStatus | "all"> = [
    "pending", "approved", "rejected", "duplicate", "all",
  ];
  if (!allowedStatuses.includes(statusValue as ExternalEntityCandidateReviewStatus | "all")) {
    return Response.json({ error: "invalid_status", message: "status must be pending, approved, rejected, duplicate or all." }, {
      status: 400, headers: noStore,
    });
  }

  const kindValue = params.get("kind") ?? "all";
  const allowedKinds: Array<ExternalEntityCandidateKind | "all"> = ["game", "organization_unit", "all"];
  if (!allowedKinds.includes(kindValue as ExternalEntityCandidateKind | "all")) {
    return Response.json({ error: "invalid_kind", message: "kind must be game, organization_unit or all." }, {
      status: 400, headers: noStore,
    });
  }

  const query = params.get("q")?.trim() || undefined;
  if (query && query.length > 100) {
    return Response.json({ error: "invalid_query", message: "q must be 100 characters or fewer." }, {
      status: 400, headers: noStore,
    });
  }

  const page = Number(params.get("page") ?? "1");
  const pageSize = Number(params.get("pageSize") ?? "20");
  if (!Number.isSafeInteger(page) || page < 1 || page > 10_000 ||
      !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return Response.json({ error: "invalid_pagination", message: "page and pageSize are outside the allowed range." }, {
      status: 400, headers: noStore,
    });
  }

  try {
    const result = await listExternalEntityCandidates({
      reviewStatus: statusValue as ExternalEntityCandidateReviewStatus | "all",
      entityKind: kindValue as ExternalEntityCandidateKind | "all",
      query,
      page,
      pageSize,
    });
    return Response.json({
      data: result.items,
      pagination: {
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: result.totalPages,
      },
    }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  const session = await authorizeApiRequest(request, "read_review_queues", true);
  if (session instanceof Response) return session;

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 8_192) {
    return Response.json({ error: "invalid_request", message: "Request body must be 8 KiB or smaller." }, {
      status: 400, headers: noStore,
    });
  }

  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 8_192) {
      return Response.json({ error: "invalid_request", message: "Request body must be 8 KiB or smaller." }, {
        status: 400, headers: noStore,
      });
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return Response.json({ error: "invalid_request", message: "Request body must be a JSON object." }, {
        status: 400, headers: noStore,
      });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: "invalid_request", message: "Request body must be valid JSON." }, {
      status: 400, headers: noStore,
    });
  }

  if (body.action === "link") {
    if (!hasAppPermission(session.user.roles, "publish_canonical")) {
      return Response.json({ error: "permission_denied", message: "Publisher permission is required to link canonical entities." }, { status: 403, headers: noStore });
    }
    if (
      typeof body.candidateId !== "string" ||
      typeof body.canonicalEntityId !== "string" ||
      typeof body.evidenceRecordId !== "string"
    ) {
      return Response.json({ error: "invalid_request", message: "candidateId, canonicalEntityId and evidenceRecordId are required for linking." }, {
        status: 400, headers: noStore,
      });
    }
    if (body.linkNote !== undefined && body.linkNote !== null && typeof body.linkNote !== "string") {
      return Response.json({ error: "invalid_request", message: "linkNote must be a string or null." }, {
        status: 400, headers: noStore,
      });
    }
    try {
      const data = await linkExternalEntityCandidate({
        candidateId: body.candidateId,
        canonicalEntityId: body.canonicalEntityId,
        evidenceRecordId: body.evidenceRecordId,
        reviewerLabel: session.user.githubLogin,
        linkNote: typeof body.linkNote === "string" ? body.linkNote : null,
      });
      return Response.json({ data }, { status: 200, headers: noStore });
    } catch (error) {
      return errorResponse(error);
    }
  }

  if (typeof body.reviewStatus !== "string" ||
      !["approved", "rejected", "duplicate"].includes(body.reviewStatus)) {
    return Response.json({ error: "invalid_review_status", message: "reviewStatus must be approved, rejected or duplicate." }, {
      status: 400, headers: noStore,
    });
  }
  if (!hasAppPermission(session.user.roles, "review_candidates")) {
    return Response.json({ error: "permission_denied", message: "Reviewer permission is required to decide external candidates." }, { status: 403, headers: noStore });
  }
  if (typeof body.candidateId !== "string") {
    return Response.json({ error: "invalid_request", message: "candidateId is required." }, {
      status: 400, headers: noStore,
    });
  }
  if (body.reviewNote !== undefined && body.reviewNote !== null && typeof body.reviewNote !== "string") {
    return Response.json({ error: "invalid_request", message: "reviewNote must be a string or null." }, {
      status: 400, headers: noStore,
    });
  }

  try {
    const data = await reviewExternalEntityCandidate({
      candidateId: body.candidateId,
      reviewStatus: body.reviewStatus as "approved" | "rejected" | "duplicate",
      reviewerLabel: session.user.githubLogin,
      reviewNote: typeof body.reviewNote === "string" ? body.reviewNote : null,
    });
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
