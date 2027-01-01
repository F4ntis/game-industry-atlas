import { hasAppPermission, type ApiPermission } from "./api-permissions.ts";

export type ApiAuthorizationSession = {
  user?: {
    id?: string | null;
    githubUserId?: string | null;
    accountStatus?: string | null;
    roles?: unknown;
  } | null;
};

type SameOriginCheck = boolean | (() => boolean);

function deny(status: number, error: string, message: string): Response {
  return Response.json(
    { error, message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Resolve a session and fail closed when the authentication provider is unavailable.
 * Provider/database diagnostics are deliberately not returned to the caller.
 */
export async function authorizeApiSession<T extends ApiAuthorizationSession>(
  loadSession: () => Promise<T | null | undefined>,
  permission: ApiPermission,
  mutation: boolean,
  sameOriginMutation: SameOriginCheck,
): Promise<T | Response> {
  let session: T | null | undefined;
  try {
    session = await loadSession();
  } catch {
    return deny(
      503,
      "authentication_unavailable",
      "Authentication is temporarily unavailable. Please try again.",
    );
  }

  const failure = getApiAuthorizationFailure(
    session,
    permission,
    mutation,
    sameOriginMutation,
  );
  if (failure) return failure;
  return session as T;
}

/**
 * Pure authorization decision shared by every protected API route.
 * The origin callback is lazy so unauthenticated/inactive sessions are rejected
 * before request-origin processing, preserving the guard's fail-closed order.
 */
export function getApiAuthorizationFailure(
  session: ApiAuthorizationSession | null | undefined,
  permission: ApiPermission,
  mutation: boolean,
  sameOriginMutation: SameOriginCheck,
): Response | null {
  if (!session?.user?.id || !session.user.githubUserId) {
    return deny(
      401,
      "authentication_required",
      "Sign in with an authorized GitHub account to continue.",
    );
  }

  if (session.user.accountStatus !== "active") {
    return deny(
      403,
      "account_not_active",
      "This account is awaiting administrator access or has been suspended.",
    );
  }

  if (mutation) {
    const originAllowed = typeof sameOriginMutation === "function"
      ? sameOriginMutation()
      : sameOriginMutation;
    if (!originAllowed) {
      return deny(
        403,
        "origin_not_allowed",
        "Cross-origin actions are not allowed.",
      );
    }
  }

  if (!hasAppPermission(session.user.roles, permission)) {
    return deny(
      403,
      "permission_denied",
      "Your account does not have permission to perform this action.",
    );
  }

  return null;
}
