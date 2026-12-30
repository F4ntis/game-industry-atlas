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
import { authorizeApiRequest } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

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
  const session = await authorizeApiRequest(request, "manage_sources");
  if (session instanceof Response) return session;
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
  const session = await authorizeApiRequest(request, "manage_sources", true);
  if (session instanceof Response) return session;
  const parsed = await parseBody(request);
  if (parsed instanceof Response) return parsed;
  if (
    !parsed.source || typeof parsed.source !== "object" || Array.isArray(parsed.source) ||
    typeof parsed.rationale !== "string"
  ) {
    return Response.json({ error: "invalid_request", message: "source and rationale are required." }, {
      status: 400, headers: noStore,
    });
  }
  try {
    const data = await registerDataSource(
      parsed.source as SourceRegistrationInput,
      session.user.githubLogin,
      parsed.rationale,
    );
    return Response.json({ data }, { status: 201, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  const session = await authorizeApiRequest(request, "manage_sources", true);
  if (session instanceof Response) return session;
  const parsed = await parseBody(request);
  if (parsed instanceof Response) return parsed;

  if (typeof parsed.sourceId !== "string" ||
      typeof parsed.rationale !== "string" || typeof parsed.action !== "string") {
    return Response.json({ error: "invalid_request", message: "action, sourceId and rationale are required." }, {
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
        session.user.githubLogin,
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
        session.user.githubLogin,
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
