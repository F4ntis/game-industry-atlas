import { timingSafeEqual } from "node:crypto";
import { isDatabaseConfigured } from "@gia/database";
import {
  applyOfficialFieldProposal,
  createOfficialFieldProposal,
  getEligibleOfficialPageSnapshot,
  listOfficialFieldProposalEvents,
  listOfficialFieldProposals,
  OfficialFieldProposalError,
  reviewOfficialFieldProposal,
  type OfficialFieldProposalStatus,
  type OfficialFieldProposalEntityKind,
} from "@gia/database/official-field-proposals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

function authState(request: Request): "authorized" | "unauthorized" | "not_configured" {
  const expected = process.env.GIA_REVIEW_TOKEN?.trim();
  if (!expected || expected.length < 32) return "not_configured";
  const provided = (request.headers.get("authorization") ?? "").match(/^Bearer (.+)$/i)?.[1];
  if (!provided) return "unauthorized";
  const expectedBytes = Buffer.from(expected, "utf8");
  const providedBytes = Buffer.from(provided, "utf8");
  if (expectedBytes.length !== providedBytes.length) return "unauthorized";
  return timingSafeEqual(expectedBytes, providedBytes) ? "authorized" : "unauthorized";
}

function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

function authorizedRequest(request: Request, mutation = false) {
  const expected = authState(request);
  if (expected !== "authorized") {
    return Response.json({
      error: expected === "not_configured" ? "review_access_not_configured" : "unauthorized",
      message: expected === "not_configured"
        ? "Field proposal review access is not configured on this server."
        : "A valid review token is required.",
    }, { status: expected === "not_configured" ? 503 : 401, headers: noStore });
  }
  if (mutation && !hasSameOrigin(request)) {
    return Response.json({ error: "origin_not_allowed", message: "Cross-origin field proposal requests are not allowed." }, {
      status: 403, headers: noStore,
    });
  }
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "database_not_configured", message: "The field proposal database is not configured." }, {
      status: 503, headers: noStore,
    });
  }
  return null;
}

function errorResponse(error: unknown) {
  if (error instanceof OfficialFieldProposalError) {
    const notFound = ["candidate_not_found", "proposal_not_found", "entity_not_found"];
    const badRequest = ["invalid_request", "invalid_status", "invalid_entity_kind", "invalid_decision", "unsupported_field", "field_not_available"];
    const status = notFound.includes(error.code) ? 404 : badRequest.includes(error.code) ? 400 : 409;
    return Response.json({ error: error.code, message: error.message }, { status, headers: noStore });
  }
  return Response.json(
    { error: "field_proposal_failed", message: "The official field proposal request could not be completed." },
    { status: 503, headers: noStore },
  );
}

async function parseBody(request: Request, maximumBytes: number): Promise<Record<string, unknown> | Response> {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > maximumBytes) {
    return Response.json({ error: "invalid_request", message: "Request body exceeds the allowed size." }, {
      status: 400, headers: noStore,
    });
  }
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > maximumBytes) {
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

function parseStatus(value: string | null): OfficialFieldProposalStatus | "all" {
  const status = value ?? "pending_review";
  if (["pending_review", "approved", "rejected", "applied", "stale", "all"].includes(status)) {
    return status as OfficialFieldProposalStatus | "all";
  }
  throw new OfficialFieldProposalError("invalid_status", "Unsupported proposal status.");
}

function parseEntityKind(value: string | null): OfficialFieldProposalEntityKind | "all" {
  if (value === "game" || value === "organization_unit" || value === "all" || value === null) return value ?? "all";
  throw new OfficialFieldProposalError("invalid_entity_kind", "kind must be game, organization_unit or all.");
}

export async function GET(request: Request) {
  const failure = authorizedRequest(request);
  if (failure) return failure;
  const params = new URL(request.url).searchParams;
  try {
    const lookup = params.get("lookup");
    if (lookup === "candidate") {
      const candidateId = params.get("candidateId") ?? "";
      const data = await getEligibleOfficialPageSnapshot(candidateId);
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    if (lookup === "events") {
      const proposalId = params.get("proposalId") ?? "";
      const data = await listOfficialFieldProposalEvents(proposalId);
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    if (lookup !== null) {
      return Response.json({ error: "invalid_lookup", message: "lookup must be candidate or events." }, {
        status: 400, headers: noStore,
      });
    }
    const page = Number(params.get("page") ?? "1");
    const pageSize = Number(params.get("pageSize") ?? "20");
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000 ||
        !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) {
      return Response.json({ error: "invalid_pagination", message: "page and pageSize are outside the allowed range." }, {
        status: 400, headers: noStore,
      });
    }
    const result = await listOfficialFieldProposals({
      status: parseStatus(params.get("status")),
      entityKind: parseEntityKind(params.get("kind")),
      query: params.get("q") ?? "",
      page,
      pageSize,
    });
    return Response.json({
      data: result.items,
      pagination: { page: result.page, pageSize: result.pageSize, total: result.total, totalPages: result.totalPages },
    }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const failure = authorizedRequest(request, true);
  if (failure) return failure;
  const parsed = await parseBody(request, 8_192);
  if (parsed instanceof Response) return parsed;
  if (
    typeof parsed.candidateId !== "string" ||
    typeof parsed.fieldPath !== "string" ||
    typeof parsed.submittedByLabel !== "string" ||
    typeof parsed.rationale !== "string"
  ) {
    return Response.json({ error: "invalid_request", message: "candidateId, fieldPath, submittedByLabel and rationale are required." }, {
      status: 400, headers: noStore,
    });
  }
  try {
    const data = await createOfficialFieldProposal({
      candidateId: parsed.candidateId,
      fieldPath: parsed.fieldPath,
      submittedByLabel: parsed.submittedByLabel,
      rationale: parsed.rationale,
    });
    return Response.json({ data }, { status: 201, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  const failure = authorizedRequest(request, true);
  if (failure) return failure;
  const parsed = await parseBody(request, 8_192);
  if (parsed instanceof Response) return parsed;
  try {
    if (
      parsed.action === "review" &&
      typeof parsed.proposalId === "string" &&
      (parsed.decision === "approved" || parsed.decision === "rejected") &&
      typeof parsed.reviewerLabel === "string" &&
      typeof parsed.rationale === "string"
    ) {
      const data = await reviewOfficialFieldProposal(
        parsed.proposalId,
        parsed.decision,
        parsed.reviewerLabel,
        parsed.rationale,
      );
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    if (
      parsed.action === "apply" &&
      typeof parsed.proposalId === "string" &&
      typeof parsed.applierLabel === "string" &&
      typeof parsed.rationale === "string"
    ) {
      const data = await applyOfficialFieldProposal(
        parsed.proposalId,
        parsed.applierLabel,
        parsed.rationale,
      );
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    return Response.json({
      error: "invalid_request",
      message: "Provide either a complete review decision or a separate apply action.",
    }, { status: 400, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
