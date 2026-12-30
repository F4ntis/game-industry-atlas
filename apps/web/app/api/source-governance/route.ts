import { timingSafeEqual } from "node:crypto";
import { isDatabaseConfigured } from "@gia/database";
import {
  SourceGovernanceError,
  listSourceGovernanceSources,
  listSourcePolicyEvents,
  registerDataSource,
  reviewDataSourcePolicy,
  setDataSourceEnabled,
  type SourcePolicyReviewInput,
  type SourceRegistrationInput,
} from "@gia/database/source-governance";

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
  return Response.json({
    error: state === "not_configured" ? "review_access_not_configured" : "unauthorized",
    message: state === "not_configured"
      ? "Source governance access is not configured on this server."
      : "A valid review token is required.",
  }, { status: state === "not_configured" ? 503 : 401, headers: noStore });
}

function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

function authorizedRequest(request: Request, mutation = false) {
  const state = authState(request);
  if (state !== "authorized") return authFailure(state);
  if (mutation && !hasSameOrigin(request)) {
    return Response.json({ error: "origin_not_allowed", message: "Cross-origin source governance requests are not allowed." }, {
      status: 403, headers: noStore,
    });
  }
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "database_not_configured", message: "The source governance database is not configured." }, {
      status: 503, headers: noStore,
    });
  }
  return null;
}

async function parseBody(request: Request): Promise<Record<string, unknown> | Response> {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 12_288) {
    return Response.json({ error: "invalid_request", message: "Request body must be 12 KiB or smaller." }, {
      status: 400, headers: noStore,
    });
  }
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 12_288) {
      return Response.json({ error: "invalid_request", message: "Request body must be 12 KiB or smaller." }, {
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
  if (error instanceof SourceGovernanceError) {
    const status = error.code === "source_not_found" ? 404
      : error.code === "invalid_request" ? 400
        : 409;
    return Response.json({ error: error.code, message: error.message }, { status, headers: noStore });
  }
  if ((error as { code?: string })?.code === "23505") {
    return Response.json({ error: "source_key_exists", message: "A data source with this key is already registered." }, {
      status: 409, headers: noStore,
    });
  }
  return Response.json(
    { error: "source_governance_failed", message: "The source governance request could not be completed." },
    { status: 503, headers: noStore },
  );
}

export async function GET(request: Request) {
  const failure = authorizedRequest(request);
  if (failure) return failure;
  const params = new URL(request.url).searchParams;
  try {
    if (params.get("lookup") === "events") {
      const sourceId = params.get("sourceId");
      if (!sourceId) {
        return Response.json({ error: "invalid_request", message: "sourceId is required for audit history." }, {
          status: 400, headers: noStore,
        });
      }
      const data = await listSourcePolicyEvents(sourceId, undefined, 100);
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    const data = await listSourceGovernanceSources();
    return Response.json({ data, count: data.length }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const failure = authorizedRequest(request, true);
  if (failure) return failure;
  const parsed = await parseBody(request);
  if (parsed instanceof Response) return parsed;
  if (
    !parsed.source || typeof parsed.source !== "object" || Array.isArray(parsed.source) ||
    typeof parsed.actorLabel !== "string" || typeof parsed.rationale !== "string"
  ) {
    return Response.json({ error: "invalid_request", message: "source, actorLabel and rationale are required." }, {
      status: 400, headers: noStore,
    });
  }
  try {
    const data = await registerDataSource(
      parsed.source as SourceRegistrationInput,
      parsed.actorLabel,
      parsed.rationale,
    );
    return Response.json({ data }, { status: 201, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  const failure = authorizedRequest(request, true);
  if (failure) return failure;
  const parsed = await parseBody(request);
  if (parsed instanceof Response) return parsed;

  if (typeof parsed.sourceId !== "string" || typeof parsed.actorLabel !== "string" ||
      typeof parsed.rationale !== "string" || typeof parsed.action !== "string") {
    return Response.json({ error: "invalid_request", message: "action, sourceId, actorLabel and rationale are required." }, {
      status: 400, headers: noStore,
    });
  }

  try {
    if (parsed.action === "review_policy") {
      if (!parsed.policy || typeof parsed.policy !== "object" || Array.isArray(parsed.policy)) {
        return Response.json({ error: "invalid_request", message: "policy must be an object." }, {
          status: 400, headers: noStore,
        });
      }
      const data = await reviewDataSourcePolicy(
        parsed.sourceId,
        parsed.policy as SourcePolicyReviewInput,
        parsed.actorLabel,
        parsed.rationale,
      );
      return Response.json({ data }, { status: 200, headers: noStore });
    }

    if (parsed.action === "set_enabled") {
      if (typeof parsed.enabled !== "boolean") {
        return Response.json({ error: "invalid_request", message: "enabled must be a boolean." }, {
          status: 400, headers: noStore,
        });
      }
      const data = await setDataSourceEnabled(
        parsed.sourceId,
        parsed.enabled,
        parsed.actorLabel,
        parsed.rationale,
      );
      return Response.json({ data }, { status: 200, headers: noStore });
    }

    return Response.json({ error: "invalid_action", message: "action must be review_policy or set_enabled." }, {
      status: 400, headers: noStore,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
