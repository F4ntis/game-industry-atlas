import { isDatabaseConfigured } from "@gia/database";
import {
  listImportCandidates,
  reviewImportCandidate,
  type CandidateReviewStatus,
} from "@gia/database/imports";
import { authorizeApiRequest } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const reviewStatuses = new Set<CandidateReviewStatus | "all">([
  "pending",
  "approved",
  "rejected",
  "duplicate",
  "all",
]);
const decisions = new Set(["approved", "rejected", "duplicate"]);

function badRequest(message: string) {
  return Response.json({ error: "invalid_request", message }, { status: 400, headers: noStore });
}

export async function GET(request: Request) {
  const session = await authorizeApiRequest(request, "read_review_queues");
  if (session instanceof Response) return session;

  if (!isDatabaseConfigured()) {
    return Response.json(
      { error: "database_not_configured", message: "The candidate review database is not configured." },
      { status: 503, headers: noStore },
    );
  }

  const url = new URL(request.url);
  const statusValue = url.searchParams.get("status") ?? "pending";
  if (!reviewStatuses.has(statusValue as CandidateReviewStatus | "all")) {
    return badRequest("status must be pending, approved, rejected, duplicate or all");
  }

  const query = url.searchParams.get("q")?.trim() || undefined;
  if (query && query.length > 100) return badRequest("q must be 100 characters or fewer");

  const page = Number(url.searchParams.get("page") ?? "1");
  const pageSize = Number(url.searchParams.get("pageSize") ?? "20");
  if (!Number.isSafeInteger(page) || page < 1 || page > 10_000) {
    return badRequest("page must be an integer between 1 and 10000");
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return badRequest("pageSize must be an integer between 1 and 50");
  }

  try {
    const result = await listImportCandidates({
      reviewStatus: statusValue as CandidateReviewStatus | "all",
      query,
      page,
      pageSize,
    });
    return Response.json({ data: result.items, pagination: {
      page: result.page,
      pageSize: result.pageSize,
      total: result.total,
      totalPages: result.totalPages,
    } }, { status: 200, headers: noStore });
  } catch {
    return Response.json(
      { error: "review_inbox_unavailable", message: "The candidate review inbox is temporarily unavailable." },
      { status: 503, headers: noStore },
    );
  }
}

export async function POST(request: Request) {
  const session = await authorizeApiRequest(request, "review_candidates", true);
  if (session instanceof Response) return session;

  if (!isDatabaseConfigured()) {
    return Response.json(
      { error: "database_not_configured", message: "The candidate review database is not configured." },
      { status: 503, headers: noStore },
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 8_192) return badRequest("Request body must be 8 KiB or smaller");

  let body: Record<string, unknown>;
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > 8_192) {
      return badRequest("Request body must be 8 KiB or smaller");
    }
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return badRequest("Request body must be a JSON object");
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return badRequest("Request body must be valid JSON");
  }

  const candidateId = typeof body.candidateId === "string" ? body.candidateId : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidateId)) {
    return badRequest("candidateId must be a UUID");
  }

  const reviewStatus = typeof body.reviewStatus === "string" ? body.reviewStatus : "";
  if (!decisions.has(reviewStatus)) {
    return badRequest("reviewStatus must be approved, rejected or duplicate");
  }

  const reviewNote = body.reviewNote;
  if (reviewNote !== undefined && reviewNote !== null && typeof reviewNote !== "string") {
    return badRequest("reviewNote must be a string or null");
  }
  if (typeof reviewNote === "string" && reviewNote.length > 1_000) {
    return badRequest("reviewNote must be 1,000 characters or fewer");
  }

  const resolvedOrganizationUnitId = body.resolvedOrganizationUnitId;
  if (resolvedOrganizationUnitId !== undefined && resolvedOrganizationUnitId !== null &&
      typeof resolvedOrganizationUnitId !== "string") {
    return badRequest("resolvedOrganizationUnitId must be a UUID or null");
  }

  try {
    const candidate = await reviewImportCandidate(candidateId, {
      reviewStatus: reviewStatus as "approved" | "rejected" | "duplicate",
      reviewerLabel: session.user.githubLogin,
      reviewNote: reviewNote as string | null | undefined,
      resolvedOrganizationUnitId: resolvedOrganizationUnitId as string | null | undefined,
    });
    if (!candidate) {
      return Response.json(
        { error: "candidate_already_reviewed", message: "The candidate was not found or has already been reviewed." },
        { status: 409, headers: noStore },
      );
    }
    return Response.json({ data: candidate }, { status: 200, headers: noStore });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The review decision could not be saved.";
    if (message.includes("does not exist") || message.includes("must be a UUID") ||
        message.includes("1,000 characters") || message.includes("review decision")) {
      return badRequest(message);
    }
    return Response.json(
      { error: "review_save_failed", message: "The review decision could not be saved." },
      { status: 503, headers: noStore },
    );
  }
}
