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
import { authorizeApiRequest, hasAppPermission } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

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
  const session = await authorizeApiRequest(request, "read_review_queues");
  if (session instanceof Response) return session;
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
  const session = await authorizeApiRequest(request, "submit_field_proposal", true);
  if (session instanceof Response) return session;
  const parsed = await parseBody(request, 8_192);
  if (parsed instanceof Response) return parsed;
  if (
    typeof parsed.candidateId !== "string" ||
    typeof parsed.fieldPath !== "string" ||
    typeof parsed.rationale !== "string"
  ) {
    return Response.json({ error: "invalid_request", message: "candidateId, fieldPath and rationale are required." }, {
      status: 400, headers: noStore,
    });
  }
  try {
    const data = await createOfficialFieldProposal({
      candidateId: parsed.candidateId,
      fieldPath: parsed.fieldPath,
      submittedByLabel: session.user.githubLogin,
      rationale: parsed.rationale,
    });
    return Response.json({ data }, { status: 201, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  const session = await authorizeApiRequest(request, "read_review_queues", true);
  if (session instanceof Response) return session;
  const parsed = await parseBody(request, 8_192);
  if (parsed instanceof Response) return parsed;
  try {
    if (
      parsed.action === "review" &&
      typeof parsed.proposalId === "string" &&
      (parsed.decision === "approved" || parsed.decision === "rejected") &&
      typeof parsed.rationale === "string"
    ) {
      if (!hasAppPermission(session.user.roles, "review_field_proposal")) {
        return Response.json({ error: "permission_denied", message: "Reviewer permission is required to approve or reject field proposals." }, { status: 403, headers: noStore });
      }
      const data = await reviewOfficialFieldProposal(
        parsed.proposalId,
        parsed.decision,
        session.user.githubLogin,
        parsed.rationale,
      );
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    if (
      parsed.action === "apply" &&
      typeof parsed.proposalId === "string" &&
      typeof parsed.rationale === "string"
    ) {
      if (!hasAppPermission(session.user.roles, "apply_field_proposal")) {
        return Response.json({ error: "permission_denied", message: "Publisher permission is required to apply an approved field proposal." }, { status: 403, headers: noStore });
      }
      const data = await applyOfficialFieldProposal(
        parsed.proposalId,
        session.user.githubLogin,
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
