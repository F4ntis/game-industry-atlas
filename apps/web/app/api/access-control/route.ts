import { isDatabaseConfigured } from "@gia/database";
import {
  AppUserAccessError,
  listAppUsers,
  setAppUserRole,
  setAppUserStatus,
} from "@gia/database/user-access";
import { authorizeApiRequest } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

async function parseBody(request: Request): Promise<Record<string, unknown> | Response> {
  const size = Number(request.headers.get("content-length") ?? "0");
  if (size > 8_192) return Response.json({ error: "invalid_request", message: "Request body must be 8 KiB or smaller." }, { status: 400, headers: noStore });
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 8_192) {
      return Response.json({ error: "invalid_request", message: "Request body must be 8 KiB or smaller." }, { status: 400, headers: noStore });
    }
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return Response.json({ error: "invalid_request", message: "Request body must be a JSON object." }, { status: 400, headers: noStore });
    }
    return value as Record<string, unknown>;
  } catch {
    return Response.json({ error: "invalid_request", message: "Request body must be valid JSON." }, { status: 400, headers: noStore });
  }
}

function errorResponse(error: unknown) {
  if (error instanceof AppUserAccessError) {
    const notFound = ["user_not_found"];
    const badRequest = ["invalid_request", "invalid_github_id", "invalid_github_login", "invalid_role", "invalid_status"];
    const status = notFound.includes(error.code) ? 404 : badRequest.includes(error.code) ? 400 : 409;
    return Response.json({ error: error.code, message: error.message }, { status, headers: noStore });
  }
  return Response.json({ error: "access_control_failed", message: "The access-control request could not be completed." }, { status: 503, headers: noStore });
}

export async function GET(request: Request) {
  const session = await authorizeApiRequest(request, "manage_users");
  if (session instanceof Response) return session;
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "database_not_configured", message: "The access-control database is not configured." }, { status: 503, headers: noStore });
  }
  try {
    const data = await listAppUsers();
    return Response.json({ data }, { status: 200, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  const session = await authorizeApiRequest(request, "manage_users", true);
  if (session instanceof Response) return session;
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "database_not_configured", message: "The access-control database is not configured." }, { status: 503, headers: noStore });
  }
  const parsed = await parseBody(request);
  if (parsed instanceof Response) return parsed;
  try {
    if (
      parsed.action === "set_role" &&
      typeof parsed.targetUserId === "string" &&
      typeof parsed.roleKey === "string" &&
      typeof parsed.enabled === "boolean" &&
      typeof parsed.rationale === "string"
    ) {
      const data = await setAppUserRole({
        targetUserId: parsed.targetUserId,
        actorUserId: session.user.id,
        roleKey: parsed.roleKey,
        enabled: parsed.enabled,
        rationale: parsed.rationale,
      });
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    if (
      parsed.action === "set_status" &&
      typeof parsed.targetUserId === "string" &&
      (parsed.accountStatus === "active" || parsed.accountStatus === "suspended") &&
      typeof parsed.rationale === "string"
    ) {
      const data = await setAppUserStatus({
        targetUserId: parsed.targetUserId,
        actorUserId: session.user.id,
        accountStatus: parsed.accountStatus,
        rationale: parsed.rationale,
      });
      return Response.json({ data }, { status: 200, headers: noStore });
    }
    return Response.json({
      error: "invalid_request",
      message: "Provide a complete set_role action or an active/suspended set_status action.",
    }, { status: 400, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
