import { timingSafeEqual } from "node:crypto";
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
        ? "External candidate review access is not configured on this server."
        : "A valid review token is required.",
    },
    { status: state === "not_configured" ? 503 : 401, headers: noStore },
  );
}

function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

function authorizedRequest(request: Request, mutation = false) {
  const state = authState(request);
  if (state !== "authorized") return authFailure(state);
  if (mutation && !hasSameOrigin(request)) {
    return Response.json({ error: "origin_not_allowed", message: "Cross-origin review requests are not allowed." }, {
      status: 403, headers: noStore,
    });
  }
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "database_not_configured", message: "The external candidate review database is not configured." }, {
      status: 503, headers: noStore,
    });
  }
  return null;
}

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
  const failure = authorizedRequest(request);
  if (failure) return failure;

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
  const failure = authorizedRequest(request, true);
  if (failure) return failure;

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
    if (
      typeof body.candidateId !== "string" ||
      typeof body.canonicalEntityId !== "string" ||
      typeof body.evidenceRecordId !== "string" ||
      typeof body.reviewerLabel !== "string"
    ) {
      return Response.json({ error: "invalid_request", message: "candidateId, canonicalEntityId, evidenceRecordId and reviewerLabel are required for linking." }, {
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
        reviewerLabel: body.reviewerLabel,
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
  if (typeof body.candidateId !== "string" || typeof body.reviewerLabel !== "string") {
    return Response.json({ error: "invalid_request", message: "candidateId and reviewerLabel are required." }, {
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
      reviewerLabel: body.reviewerLabel,
      reviewNote: typeof body.reviewNote === "string" ? body.reviewNote : null,
    });
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
