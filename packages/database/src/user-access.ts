import type { Pool, PoolClient } from "pg";
import { getDatabasePool } from "./index.ts";

export type AppRoleKey = "administrator" | "submitter" | "reviewer" | "publisher" | "source_manager";
export type AppAccountStatus = "pending" | "active" | "suspended";

type Queryable = Pick<Pool, "query">;
type Executor = Queryable | PoolClient;

const ROLE_KEYS: AppRoleKey[] = ["administrator", "submitter", "reviewer", "publisher", "source_manager"];
const GITHUB_ID_PATTERN = /^[1-9][0-9]{0,18}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class AppUserAccessError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "AppUserAccessError";
    this.code = code;
  }
}

export type GitHubProfileInput = {
  githubUserId: string;
  githubLogin: string;
  displayName?: string | null;
  avatarUrl?: string | null;
};

export type AppUserAccess = {
  id: string;
  githubUserId: string;
  githubLogin: string;
  displayName: string | null;
  avatarUrl: string | null;
  accountStatus: AppAccountStatus;
  roles: AppRoleKey[];
  firstLoginAt: string;
  lastLoginAt: string;
};

export type AppUserDirectoryItem = AppUserAccess & {
  grantedRoles: Array<{ roleKey: AppRoleKey; grantedAt: string; grantedByLogin: string | null }>;
};

function fail(code: string, message: string): never {
  throw new AppUserAccessError(code, message);
}

function normalizeGitHubId(value: string) {
  if (typeof value !== "string" || !GITHUB_ID_PATTERN.test(value)) {
    fail("invalid_github_id", "GitHub user ID must be a positive numeric identifier.");
  }
  return value;
}

function normalizeLogin(value: string) {
  if (typeof value !== "string" || !/^[A-Za-z0-9-]{1,39}$/.test(value)) {
    fail("invalid_github_login", "GitHub login is invalid.");
  }
  return value;
}

function normalizeText(value: string | null | undefined, maximum: number, field: string) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") fail("invalid_request", field + " must be text.");
  const normalized = value.trim();
  if (normalized.length > maximum) fail("invalid_request", field + " is too long.");
  return normalized || null;
}

function normalizeAvatar(value: string | null | undefined) {
  const avatar = normalizeText(value, 500, "avatarUrl");
  if (avatar === null) return null;
  try {
    const url = new URL(avatar);
    if (url.protocol !== "https:" || url.username || url.password) fail("invalid_request", "Avatar URL must be a public HTTPS URL.");
    return url.toString();
  } catch {
    fail("invalid_request", "Avatar URL must be a public HTTPS URL.");
  }
}

function normalizeUuid(value: string, field: string) {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) fail("invalid_request", field + " must be a UUID.");
  return value;
}

function normalizeRole(value: string): AppRoleKey {
  if (!ROLE_KEYS.includes(value as AppRoleKey)) fail("invalid_role", "The requested role is not supported.");
  return value as AppRoleKey;
}

function normalizeRationale(value: string) {
  if (typeof value !== "string") fail("invalid_request", "A rationale is required.");
  const rationale = value.trim();
  if (rationale.length < 8 || rationale.length > 2000) {
    fail("invalid_request", "Rationale must contain 8–2000 characters.");
  }
  return rationale;
}

async function withTransaction<T>(work: (client: PoolClient) => Promise<T>, executor?: PoolClient): Promise<T> {
  if (executor) return work(executor);
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function appendRoleEvent(
  client: PoolClient,
  input: {
    targetUserId: string;
    actorUserId: string | null;
    action: "account_created" | "role_granted" | "role_revoked" | "account_activated" | "account_suspended" | "bootstrap_administrator";
    roleKey?: AppRoleKey | null;
    previousStatus?: AppAccountStatus | null;
    nextStatus?: AppAccountStatus | null;
    rationale: string;
  },
) {
  await client.query(
    "INSERT INTO gia.app_user_role_events " +
    "(target_user_id, actor_user_id, action, role_key, previous_status, next_status, rationale) " +
    "VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7)",
    [
      input.targetUserId,
      input.actorUserId,
      input.action,
      input.roleKey ?? null,
      input.previousStatus ?? null,
      input.nextStatus ?? null,
      input.rationale,
    ],
  );
}

export async function syncGitHubUser(
  profile: GitHubProfileInput,
  bootstrapAdministrator = false,
  executor?: PoolClient,
): Promise<{ id: string; githubUserId: string; githubLogin: string; accountStatus: AppAccountStatus }> {
  const githubUserId = normalizeGitHubId(profile.githubUserId);
  const githubLogin = normalizeLogin(profile.githubLogin);
  const displayName = normalizeText(profile.displayName, 200, "displayName");
  const avatarUrl = normalizeAvatar(profile.avatarUrl);

  return withTransaction(async (client) => {
    // Bootstrap and all administrator role/status changes share the same lock,
    // acquired before touching the user row to keep lock ordering consistent.
    if (bootstrapAdministrator) {
      await lockActiveAdministratorAssignments(client);
    }

    const result = await client.query<{
      id: string; github_user_id: string; github_login: string; account_status: AppAccountStatus;
      created: boolean; previous_status: AppAccountStatus;
    }>(
      "INSERT INTO gia.app_users (github_user_id, github_login, display_name, avatar_url) " +
      "VALUES ($1::bigint, $2, $3, $4) " +
      "ON CONFLICT (github_user_id) DO UPDATE SET github_login = EXCLUDED.github_login, " +
      "display_name = COALESCE(EXCLUDED.display_name, gia.app_users.display_name), " +
      "avatar_url = COALESCE(EXCLUDED.avatar_url, gia.app_users.avatar_url), " +
      "last_login_at = now(), updated_at = now() " +
      "RETURNING id::text, github_user_id::text, github_login, account_status, " +
      "(xmax = 0) AS created, account_status AS previous_status",
      [githubUserId, githubLogin, displayName, avatarUrl],
    );
    const user = result.rows[0];
    if (user.created) {
      await appendRoleEvent(client, {
        targetUserId: user.id,
        actorUserId: null,
        action: "account_created",
        previousStatus: null,
        nextStatus: user.account_status,
        rationale: "Account created after a successful GitHub OAuth sign-in; access remains pending until an administrator grants a role.",
      });
    }
    if (user.account_status === "suspended") {
      return {
        id: user.id,
        githubUserId: user.github_user_id,
        githubLogin: user.github_login,
        accountStatus: user.account_status,
      };
    }

    let finalStatus = user.account_status;
    if (bootstrapAdministrator && await activeAdministratorCount(client) === 0) {
      await client.query(
        "UPDATE gia.app_users SET account_status = 'active', updated_at = now() WHERE id = $1::uuid AND account_status = 'pending'",
        [user.id],
      );
      finalStatus = "active";

      const existing = await client.query(
        "SELECT id FROM gia.app_user_roles WHERE user_id = $1::uuid AND role_key = 'administrator' AND revoked_at IS NULL",
        [user.id],
      );
      if (existing.rowCount === 0) {
        await client.query(
          "INSERT INTO gia.app_user_roles (user_id, role_key, granted_by_user_id) VALUES ($1::uuid, 'administrator', NULL)",
          [user.id],
        );
      }

      await appendRoleEvent(client, {
        targetUserId: user.id,
        actorUserId: null,
        action: "bootstrap_administrator",
        roleKey: "administrator",
        previousStatus: user.account_status,
        nextStatus: "active",
        rationale: "First active administrator activated under the server-side GitHub numeric-ID bootstrap allowlist; bootstrap is disabled once an active administrator exists.",
      });
    }
    return {
      id: user.id,
      githubUserId: user.github_user_id,
      githubLogin: user.github_login,
      accountStatus: finalStatus,
    };
  }, executor);
}

export async function getGitHubUserAccess(
  githubUserIdInput: string,
  executor: Executor = getDatabasePool(),
): Promise<AppUserAccess | null> {
  const githubUserId = normalizeGitHubId(githubUserIdInput);
  const result = await executor.query<{
    id: string; github_user_id: string; github_login: string; display_name: string | null;
    avatar_url: string | null; account_status: AppAccountStatus; first_login_at: Date; last_login_at: Date;
  }>(
    "SELECT id::text, github_user_id::text, github_login, display_name, avatar_url, account_status, first_login_at, last_login_at " +
    "FROM gia.app_users WHERE github_user_id = $1::bigint",
    [githubUserId],
  );
  const user = result.rows[0];
  if (!user) return null;
  const rolesResult = await executor.query<{ role_key: AppRoleKey }>(
    "SELECT role_key FROM gia.app_user_roles WHERE user_id = $1::uuid AND revoked_at IS NULL ORDER BY role_key",
    [user.id],
  );
  return {
    id: user.id,
    githubUserId: user.github_user_id,
    githubLogin: user.github_login,
    displayName: user.display_name,
    avatarUrl: user.avatar_url,
    accountStatus: user.account_status,
    roles: user.account_status === "active" ? rolesResult.rows.map((row) => row.role_key) : [],
    firstLoginAt: user.first_login_at.toISOString(),
    lastLoginAt: user.last_login_at.toISOString(),
  };
}

export async function listAppUsers(
  executor: Executor = getDatabasePool(),
): Promise<{ items: AppUserDirectoryItem[]; roles: Array<{ roleKey: AppRoleKey; displayName: string; description: string }> }> {
  const [users, roleCatalog, assignments] = await Promise.all([
    executor.query<{
      id: string; github_user_id: string; github_login: string; display_name: string | null;
      avatar_url: string | null; account_status: AppAccountStatus; first_login_at: Date; last_login_at: Date;
    }>(
      "SELECT id::text, github_user_id::text, github_login, display_name, avatar_url, account_status, first_login_at, last_login_at " +
      "FROM gia.app_users ORDER BY CASE account_status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END, github_login",
    ),
    executor.query<{ role_key: AppRoleKey; display_name: string; description: string }>(
      "SELECT role_key, display_name, description FROM gia.app_roles ORDER BY role_key",
    ),
    executor.query<{
      user_id: string; role_key: AppRoleKey; granted_at: Date; granted_by_login: string | null;
    }>(
      "SELECT assignment.user_id::text, assignment.role_key, assignment.granted_at, grantor.github_login AS granted_by_login " +
      "FROM gia.app_user_roles assignment LEFT JOIN gia.app_users grantor ON grantor.id = assignment.granted_by_user_id " +
      "WHERE assignment.revoked_at IS NULL ORDER BY assignment.granted_at DESC",
    ),
  ]);
  const byUser = new Map<string, AppUserDirectoryItem["grantedRoles"]>();
  for (const assignment of assignments.rows) {
    const list = byUser.get(assignment.user_id) ?? [];
    list.push({
      roleKey: assignment.role_key,
      grantedAt: assignment.granted_at.toISOString(),
      grantedByLogin: assignment.granted_by_login,
    });
    byUser.set(assignment.user_id, list);
  }
  return {
    items: users.rows.map((user) => {
      const grantedRoles = byUser.get(user.id) ?? [];
      return {
        id: user.id,
        githubUserId: user.github_user_id,
        githubLogin: user.github_login,
        displayName: user.display_name,
        avatarUrl: user.avatar_url,
        accountStatus: user.account_status,
        roles: user.account_status === "active" ? grantedRoles.map((item) => item.roleKey) : [],
        grantedRoles,
        firstLoginAt: user.first_login_at.toISOString(),
        lastLoginAt: user.last_login_at.toISOString(),
      };
    }),
    roles: roleCatalog.rows.map((role) => ({
      roleKey: role.role_key,
      displayName: role.display_name,
      description: role.description,
    })),
  };
}

async function lockActiveAdministratorAssignments(client: PoolClient) {
  const administratorRole = await client.query(
    "SELECT role_key FROM gia.app_roles WHERE role_key = 'administrator' FOR UPDATE",
  );
  if (administratorRole.rowCount !== 1) {
    fail("administrator_role_missing", "The administrator role catalog entry is missing.");
  }

  await client.query(
    "SELECT assignment.id FROM gia.app_user_roles assignment " +
    "JOIN gia.app_users user_record ON user_record.id = assignment.user_id " +
    "WHERE assignment.role_key = 'administrator' AND assignment.revoked_at IS NULL AND user_record.account_status = 'active' " +
    "ORDER BY user_record.id, assignment.id FOR UPDATE OF assignment, user_record",
  );
}

async function requireAdministratorActor(client: PoolClient, actorUserId: string) {
  const actor = await client.query<{ id: string }>(
    "SELECT user_record.id::text FROM gia.app_users user_record " +
    "JOIN gia.app_user_roles assignment ON assignment.user_id = user_record.id " +
    "AND assignment.role_key = 'administrator' AND assignment.revoked_at IS NULL " +
    "WHERE user_record.id = $1::uuid AND user_record.account_status = 'active' " +
    "FOR SHARE OF user_record, assignment",
    [actorUserId],
  );
  if (!actor.rows[0]) fail("actor_not_administrator", "An active administrator role is required to manage application access.");
}

async function activeAdministratorCount(client: PoolClient) {
  const result = await client.query<{ total: string }>(
    "SELECT count(DISTINCT user_record.id)::text AS total FROM gia.app_users user_record " +
    "JOIN gia.app_user_roles assignment ON assignment.user_id = user_record.id AND assignment.role_key = 'administrator' AND assignment.revoked_at IS NULL " +
    "WHERE user_record.account_status = 'active'",
  );
  return Number(result.rows[0]?.total ?? 0);
}

export async function setAppUserRole(
  input: {
    targetUserId: string;
    actorUserId: string;
    roleKey: string;
    enabled: boolean;
    rationale: string;
  },
  executor?: PoolClient,
) {
  const targetUserId = normalizeUuid(input.targetUserId, "targetUserId");
  const actorUserId = normalizeUuid(input.actorUserId, "actorUserId");
  const roleKey = normalizeRole(input.roleKey);
  const rationale = normalizeRationale(input.rationale);
  if (typeof input.enabled !== "boolean") fail("invalid_request", "enabled must be a boolean.");
  if (targetUserId === actorUserId && roleKey === "administrator" && !input.enabled) {
    fail("self_admin_revocation", "Administrators cannot revoke their own administrator role.");
  }

  return withTransaction(async (client) => {
    await lockActiveAdministratorAssignments(client);
    await requireAdministratorActor(client, actorUserId);
    const targetResult = await client.query<{ account_status: AppAccountStatus }>(
      "SELECT account_status FROM gia.app_users WHERE id = $1::uuid FOR UPDATE",
      [targetUserId],
    );
    if (!targetResult.rows[0]) fail("user_not_found", "The selected user was not found.");
    const currentStatus = targetResult.rows[0].account_status;
    if (currentStatus === "suspended" && input.enabled) fail("user_suspended", "A suspended account must be reactivated before it can receive roles.");

    const activeAssignment = await client.query<{ id: string }>(
      "SELECT id::text FROM gia.app_user_roles WHERE user_id = $1::uuid AND role_key = $2 AND revoked_at IS NULL FOR UPDATE",
      [targetUserId, roleKey],
    );
    if (input.enabled && activeAssignment.rows.length === 0) {
      if (currentStatus === "pending") {
        await client.query("UPDATE gia.app_users SET account_status = 'active', updated_at = now() WHERE id = $1::uuid", [targetUserId]);
        await appendRoleEvent(client, {
          targetUserId, actorUserId, action: "account_activated", previousStatus: "pending", nextStatus: "active",
          rationale: "Account activated when an administrator granted the first application role.",
        });
      }
      await client.query(
        "INSERT INTO gia.app_user_roles (user_id, role_key, granted_by_user_id) VALUES ($1::uuid, $2, $3::uuid)",
        [targetUserId, roleKey, actorUserId],
      );
      await appendRoleEvent(client, {
        targetUserId, actorUserId, action: "role_granted", roleKey, previousStatus: currentStatus,
        nextStatus: currentStatus === "pending" ? "active" : currentStatus, rationale,
      });
    } else if (!input.enabled && activeAssignment.rows.length > 0) {
      if (roleKey === "administrator" && await activeAdministratorCount(client) <= 1) {
        fail("last_administrator", "The last active administrator role cannot be revoked.");
      }
      await client.query(
        "UPDATE gia.app_user_roles SET revoked_at = now(), revoked_by_user_id = $2::uuid WHERE id = $1::uuid",
        [activeAssignment.rows[0].id, actorUserId],
      );
      await appendRoleEvent(client, {
        targetUserId, actorUserId, action: "role_revoked", roleKey, previousStatus: currentStatus,
        nextStatus: currentStatus, rationale,
      });
    }
    return { targetUserId, roleKey, enabled: input.enabled };
  }, executor);
}

export async function setAppUserStatus(
  input: {
    targetUserId: string;
    actorUserId: string;
    accountStatus: AppAccountStatus;
    rationale: string;
  },
  executor?: PoolClient,
) {
  const targetUserId = normalizeUuid(input.targetUserId, "targetUserId");
  const actorUserId = normalizeUuid(input.actorUserId, "actorUserId");
  const rationale = normalizeRationale(input.rationale);
  if (!["pending", "active", "suspended"].includes(input.accountStatus)) {
    fail("invalid_status", "accountStatus must be pending, active or suspended.");
  }
  if (targetUserId === actorUserId && input.accountStatus === "suspended") {
    fail("self_suspension", "An administrator cannot suspend their own account.");
  }

  return withTransaction(async (client) => {
    await lockActiveAdministratorAssignments(client);
    await requireAdministratorActor(client, actorUserId);
    const target = await client.query<{ account_status: AppAccountStatus }>(
      "SELECT account_status FROM gia.app_users WHERE id = $1::uuid FOR UPDATE",
      [targetUserId],
    );
    if (!target.rows[0]) fail("user_not_found", "The selected user was not found.");
    const previousStatus = target.rows[0].account_status;
    if (previousStatus === input.accountStatus) return { targetUserId, accountStatus: previousStatus };
    if (previousStatus === "active" && input.accountStatus !== "active") {
      const activeRole = await client.query(
        "SELECT 1 FROM gia.app_user_roles WHERE user_id = $1::uuid AND role_key = 'administrator' AND revoked_at IS NULL",
        [targetUserId],
      );
      if (activeRole.rows.length && await activeAdministratorCount(client) <= 1) {
        fail("last_administrator", "The last active administrator account cannot be deactivated.");
      }
    }
    await client.query(
      "UPDATE gia.app_users SET account_status = $2, updated_at = now() WHERE id = $1::uuid",
      [targetUserId, input.accountStatus],
    );
    await appendRoleEvent(client, {
      targetUserId,
      actorUserId,
      action: input.accountStatus === "suspended" ? "account_suspended" : "account_activated",
      previousStatus,
      nextStatus: input.accountStatus,
      rationale,
    });
    return { targetUserId, accountStatus: input.accountStatus };
  }, executor);
}
