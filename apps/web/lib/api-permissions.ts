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
  submitter: new Set([
    "read_review_queues",
    "submit_field_proposal",
    "submit_canonical_draft",
    "submit_lineage",
    "submit_newsroom",
  ]),
  reviewer: new Set([
    "read_review_queues",
    "review_candidates",
    "review_field_proposal",
    "manage_lineage",
    "review_newsroom",
  ]),
  publisher: new Set([
    "read_review_queues",
    "apply_field_proposal",
    "publish_canonical",
    "manage_lineage",
    "review_newsroom",
  ]),
  source_manager: new Set(["manage_sources"]),
};

export function hasAppPermission(roles: unknown, permission: ApiPermission): boolean {
  if (!Array.isArray(roles)) return false;

  return roles.some((role: unknown) =>
    typeof role === "string" &&
    Object.hasOwn(ROLE_PERMISSIONS, role) &&
    ROLE_PERMISSIONS[role as AppRoleKey].has(permission)
  );
}
