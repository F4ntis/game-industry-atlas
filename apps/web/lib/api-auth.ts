import { auth } from "@/auth";
import { isSameOriginMutation } from "@/lib/request-origin";
import { hasAppPermission, type ApiPermission } from "@/lib/api-permissions";

export { hasAppPermission } from "@/lib/api-permissions";
export type { ApiPermission } from "@/lib/api-permissions";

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
  if (mutation && !isSameOriginMutation(request)) {
    return Response.json(
      { error: "origin_not_allowed", message: "Cross-origin actions are not allowed." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!hasAppPermission(session.user.roles, permission)) {
    return Response.json(
      { error: "permission_denied", message: "Your account does not have permission to perform this action." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  return session;
}
