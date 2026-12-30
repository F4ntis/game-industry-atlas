import { auth } from "@/auth";
import type { AppRoleKey } from "@gia/database/user-access";

export type ApiPermission =
  | "read_review_queues"
  | "review_candidates"
  | "submit_field_proposal"
  | "submit_canonical_draft"
  | "submit_lineage"
  | "review_field_proposal"
  | "apply_field_proposal"
  | "manage_sources"
  | "publish_canonical"
  | "manage_lineage"
  | "submit_newsroom"
  | "review_newsroom"
  | "manage_users";

const ROLE_PERMISSIONS: Record<AppRoleKey, ReadonlySet<ApiPermission>> = {
  administrator: new Set([
    "read_review_queues",
    "review_candidates",
    "submit_field_proposal",
    "submit_canonical_draft",
    "submit_lineage",
    "review_field_proposal",
    "apply_field_proposal",
    "manage_sources",
    "publish_canonical",
    "manage_lineage",
    "submit_newsroom",
    "review_newsroom",
    "manage_users",
  ]),
  submitter: new Set(["read_review_queues", "submit_field_proposal", "submit_canonical_draft", "submit_lineage", "submit_newsroom"]),
  reviewer: new Set(["read_review_queues", "review_candidates", "review_field_proposal", "manage_lineage", "review_newsroom"]),
  publisher: new Set(["read_review_queues", "apply_field_proposal", "publish_canonical", "manage_lineage", "review_newsroom"]),
  source_manager: new Set(["manage_sources"]),
};

export function hasAppPermission(roles: readonly AppRoleKey[], permission: ApiPermission) {
  return roles.some((role) => ROLE_PERMISSIONS[role]?.has(permission) ?? false);
}

export async function authorizeApiRequest(
  request: Request,
  permission: ApiPermission,
  mutation = false,
) {
  const session = await auth();
  if (!session?.user?.id || !session.user.githubUserId) {
    return Response.json(
      { error: "authentication_required", message: "Sign in with an authorized GitHub account to continue." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (session.user.accountStatus !== "active") {
    return Response.json(
      { error: "account_not_active", message: "This account is awaiting administrator access or has been suspended." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (mutation) {
    const origin = request.headers.get("origin");
    const fetchSite = request.headers.get("sec-fetch-site");
    if ((origin && origin !== new URL(request.url).origin) || (!origin && fetchSite === "cross-site")) {
      return Response.json(
        { error: "origin_not_allowed", message: "Cross-origin actions are not allowed." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  }
  if (!hasAppPermission(session.user.roles, permission)) {
    return Response.json(
      { error: "permission_denied", message: "Your account does not have permission to perform this action." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  return session;
}
