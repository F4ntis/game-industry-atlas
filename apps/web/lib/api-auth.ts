import { auth } from "@/auth";
import { getApiAuthorizationFailure } from "@/lib/api-authorization";
import { isSameOriginMutation } from "@/lib/request-origin";
import { hasAppPermission, type ApiPermission } from "@/lib/api-permissions";

export { hasAppPermission, type ApiPermission };

export async function authorizeApiRequest(
  request: Request,
  permission: ApiPermission,
  mutation = false,
) {
  const session = await auth();
  const failure = getApiAuthorizationFailure(
    session,
    permission,
    mutation,
    mutation ? () => isSameOriginMutation(request) : true,
  );
  if (failure) return failure;
  return session!;
}
