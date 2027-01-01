import { auth } from "@/auth";
import { authorizeApiSession } from "@/lib/api-authorization";
import { isSameOriginMutation } from "@/lib/request-origin";
import { hasAppPermission, type ApiPermission } from "@/lib/api-permissions";

export { hasAppPermission, type ApiPermission };

export async function authorizeApiRequest(
  request: Request,
  permission: ApiPermission,
  mutation = false,
) {
  return authorizeApiSession(
    auth,
    permission,
    mutation,
    mutation ? () => isSameOriginMutation(request) : true,
  );
}
