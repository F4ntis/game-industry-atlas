import { timingSafeEqual } from "node:crypto";
import { isDatabaseConfigured } from "@gia/database";
import {
  CandidatePublicationError,
  publishApprovedImportCandidate,
} from "@gia/database/imports";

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
        ? "Candidate publication access is not configured on this server."
        : "A valid review token is required.",
    },
    { status: state === "not_configured" ? 503 : 401, headers: noStore },
  );
}

function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

export async function POST(request: Request) {
  const auth = authState(request);
  if (auth !== "authorized") return authFailure(auth);
  if (!hasSameOrigin(request)) {
    return Response.json(
      { error: "origin_not_allowed", message: "Cross-origin publication requests are not allowed." },
      { status: 403, headers: noStore },
    );
  }
  if (!isDatabaseConfigured()) {
    return Response.json(
      { error: "database_not_configured", message: "The publication database is not configured." },
      { status: 503, headers: noStore },
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 8_192) {
    return Response.json({ error: "invalid_request", message: "Request body must be 8 KiB or smaller." }, {
      status: 400,
      headers: noStore,
    });
  }

  let body: Record<string, unknown>;
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > 8_192) {
      return Response.json({ error: "invalid_request", message: "Request body must be 8 KiB or smaller." }, {
        status: 400,
        headers: noStore,
      });
    }
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return Response.json({ error: "invalid_request", message: "Request body must be a JSON object." }, {
        status: 400,
        headers: noStore,
      });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: "invalid_request", message: "Request body must be valid JSON." }, {
      status: 400,
      headers: noStore,
    });
  }

  const candidateId = typeof body.candidateId === "string" ? body.candidateId : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidateId)) {
    return Response.json({ error: "invalid_request", message: "candidateId must be a UUID." }, {
      status: 400,
      headers: noStore,
    });
  }

  try {
    const result = await publishApprovedImportCandidate(candidateId);
    return Response.json({ data: result }, { status: 200, headers: noStore });
  } catch (error) {
    if (error instanceof CandidatePublicationError) {
      const status = error.code === "candidate_not_found"
        ? 404
        : error.code === "invalid_candidate_id"
          ? 400
          : 409;
      return Response.json({ error: error.code, message: error.message }, { status, headers: noStore });
    }
    return Response.json(
      { error: "publication_failed", message: "The candidate could not be published. No partial changes were committed." },
      { status: 503, headers: noStore },
    );
  }
}
