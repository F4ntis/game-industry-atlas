import { isDatabaseConfigured } from "@gia/database";
import {
  ExternalCanonicalPublicationError,
  createExternalCanonicalDraft,
  listExternalCanonicalDrafts,
  listExternalPublicationCandidates,
  publishExternalCanonicalDraft,
  reviewExternalCanonicalDraft,
  searchExternalPublicationEvidence,
  type ExternalCanonicalEntityKind,
  type ExternalCanonicalDraftStatus,
} from "@gia/database/external-publication";
import { authorizeApiRequest, hasAppPermission } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

function errorResponse(error: unknown) {
  if (error instanceof ExternalCanonicalPublicationError) {
    const notFound = ["candidate_not_found", "draft_not_found"];
    const badRequest = ["invalid_request", "invalid_draft", "invalid_field_evidence", "missing_field_evidence", "invalid_entity_kind", "invalid_status"];
    const status = notFound.includes(error.code) ? 404 : badRequest.includes(error.code) ? 400 : 409;
    return Response.json({ error: error.code, message: error.message }, { status, headers: noStore });
  }
  return Response.json(
    { error: "canonical_publication_failed", message: "The canonical publication request could not be completed." },
    { status: 503, headers: noStore },
  );
}

function parseEntityKind(value: string | null): ExternalCanonicalEntityKind | "all" {
  if (value === "game" || value === "organization_unit" || value === "all" || value === null) return value ?? "all";
  throw new ExternalCanonicalPublicationError("invalid_entity_kind", "kind must be game, organization_unit or all.");
}

export async function GET(request: Request) {
  const session = await authorizeApiRequest(request, "read_review_queues");
  if (session instanceof Response) return session;
  const params = new URL(request.url).searchParams;
  const lookup = params.get("lookup");
  const query = params.get("q")?.trim() ?? "";

  try {
    if (lookup === "candidates") {
      const kind = parseEntityKind(params.get("kind"));
      const page = Number(params.get("page") ?? "1");
      const pageSize = Number(params.get("pageSize") ?? "20");
      if (!Number.isSafeInteger(page) || page < 1 || page > 10_000 ||
          !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) {
        return Response.json({ error: "invalid_pagination", message: "page and pageSize are outside the allowed range." }, {
          status: 400, headers: noStore,
        });
      }
      const result = await listExternalPublicationCandidates({ entityKind: kind, query, page, pageSize });
      return Response.json({
        data: result.items,
        pagination: { page: result.page, pageSize: result.pageSize, total: result.total, totalPages: result.totalPages },
      }, { status: 200, headers: noStore });
    }

    if (lookup === "evidence") {
      const data = await searchExternalPublicationEvidence(query);
      return Response.json({ data }, { status: 200, headers: noStore });
    }

    if (lookup !== null) {
      return Response.json({ error: "invalid_lookup", message: "lookup must be candidates or evidence." }, {
        status: 400, headers: noStore,
      });
    }

    const statusValue = params.get("status") ?? "pending_review";
    const allowedStatuses: Array<ExternalCanonicalDraftStatus | "all"> = [
      "pending_review", "approved", "rejected", "published", "all",
    ];
    if (!allowedStatuses.includes(statusValue as ExternalCanonicalDraftStatus | "all")) {
      return Response.json({ error: "invalid_status", message: "Unsupported canonical publication status." }, {
        status: 400, headers: noStore,
      });
    }
    const kind = parseEntityKind(params.get("kind"));
    const data = await listExternalCanonicalDrafts({
      status: statusValue as ExternalCanonicalDraftStatus | "all",
      entityKind: kind,
      query,
    });
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const session = await authorizeApiRequest(request, "submit_canonical_draft", true);
  if (session instanceof Response) return session;

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 16_384) {
    return Response.json({ error: "invalid_request", message: "Request body must be 16 KiB or smaller." }, {
      status: 400, headers: noStore,
    });
  }

  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 16_384) {
      return Response.json({ error: "invalid_request", message: "Request body must be 16 KiB or smaller." }, {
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

  if (
    typeof body.candidateId !== "string" ||
    (body.entityKind !== "game" && body.entityKind !== "organization_unit") ||
    !body.draftData || typeof body.draftData !== "object" || Array.isArray(body.draftData) ||
    !body.fieldEvidence || typeof body.fieldEvidence !== "object" || Array.isArray(body.fieldEvidence)
  ) {
    return Response.json({ error: "invalid_request", message: "candidateId, entityKind, draftData and fieldEvidence are required." }, {
      status: 400, headers: noStore,
    });
  }
  if (Object.values(body.fieldEvidence as Record<string, unknown>).some((value) => typeof value !== "string")) {
    return Response.json({ error: "invalid_request", message: "fieldEvidence values must be evidence UUID strings." }, {
      status: 400, headers: noStore,
    });
  }

  try {
    const data = await createExternalCanonicalDraft({
      candidateId: body.candidateId,
      entityKind: body.entityKind,
      draftData: body.draftData as Record<string, unknown>,
      fieldEvidence: body.fieldEvidence as Record<string, string>,
      submittedByLabel: session.user.githubLogin,
    });
    return Response.json({ data }, { status: 201, headers: noStore });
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

  try {
    if (body.action === "review") {
      if (!hasAppPermission(session.user.roles, "review_candidates")) {
        return Response.json({ error: "permission_denied", message: "Reviewer permission is required to review canonical drafts." }, { status: 403, headers: noStore });
      }
      if (typeof body.draftId !== "string" ||
          (body.decision !== "approved" && body.decision !== "rejected") ||
          (body.reviewNote !== undefined && body.reviewNote !== null && typeof body.reviewNote !== "string")) {
        return Response.json({ error: "invalid_request", message: "draftId, decision and an optional reviewNote are required." }, {
          status: 400, headers: noStore,
        });
      }
      const data = await reviewExternalCanonicalDraft({
        draftId: body.draftId,
        decision: body.decision,
        reviewerLabel: session.user.githubLogin,
        reviewNote: typeof body.reviewNote === "string" ? body.reviewNote : null,
      });
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    if (body.action === "publish") {
      if (!hasAppPermission(session.user.roles, "publish_canonical")) {
        return Response.json({ error: "permission_denied", message: "Publisher permission is required to publish canonical drafts." }, { status: 403, headers: noStore });
      }
      if (typeof body.draftId !== "string") {
        return Response.json({ error: "invalid_request", message: "draftId is required." }, {
          status: 400, headers: noStore,
        });
      }
      const data = await publishExternalCanonicalDraft({
        draftId: body.draftId,
        publisherLabel: session.user.githubLogin,
      });
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    return Response.json({ error: "invalid_action", message: "action must be review or publish." }, {
      status: 400, headers: noStore,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
