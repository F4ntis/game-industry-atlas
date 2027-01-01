import assert from "node:assert/strict";
import test from "node:test";
import {
  authorizeApiSession,
  getApiAuthorizationFailure,
} from "../lib/api-authorization.ts";

const activeSubmitter = {
  user: {
    id: "app-user-1",
    githubUserId: "12345",
    githubLogin: "gia-submitter",
    accountStatus: "active",
    roles: ["submitter"],
  },
};

async function expectFailure(result, status, code) {
  assert.ok(result instanceof Response, "the guard must return an HTTP denial");
  assert.equal(result.status, status);
  assert.equal(result.headers.get("cache-control"), "no-store");
  assert.deepEqual(await result.json(), {
    error: code,
    message: {
      authentication_unavailable: "Authentication is temporarily unavailable. Please try again.",
      authentication_required: "Sign in with an authorized GitHub account to continue.",
      account_not_active: "This account is awaiting administrator access or has been suspended.",
      origin_not_allowed: "Cross-origin actions are not allowed.",
      permission_denied: "Your account does not have permission to perform this action.",
    }[code],
  });
}

test("authentication provider failures return a sanitized no-store 503", async () => {
  let originCheckCalled = false;
  const failure = await authorizeApiSession(
    async () => {
      throw new Error("private database hostname and session secret");
    },
    "read_review_queues",
    true,
    () => {
      originCheckCalled = true;
      return false;
    },
  );

  const payloadResponse = failure.clone();
  await expectFailure(failure, 503, "authentication_unavailable");
  const payload = await payloadResponse.json();
  assert.equal(JSON.stringify(payload).includes("private database hostname"), false);
  assert.equal(JSON.stringify(payload).includes("session secret"), false);
  assert.equal(originCheckCalled, false);
});

test("unauthenticated requests fail with 401 before checking mutation origin", async () => {
  let originCheckCalled = false;
  const failure = getApiAuthorizationFailure(
    null,
    "read_review_queues",
    true,
    () => {
      originCheckCalled = true;
      return false;
    },
  );

  await expectFailure(failure, 401, "authentication_required");
  assert.equal(originCheckCalled, false);
});

test("incomplete GitHub identity fails closed with 401", async () => {
  for (const session of [
    {},
    { user: {} },
    { user: { id: "app-user-1" } },
    { user: { githubUserId: "12345" } },
    { user: { id: "app-user-1", githubUserId: "12345" } },
    { user: { id: "", githubUserId: "12345" } },
    { user: { id: "app-user-1", githubUserId: "" } },
  ]) {
    const failure = getApiAuthorizationFailure(
      session,
      "read_review_queues",
      false,
      true,
    );
    await expectFailure(failure, 401, "authentication_required");
  }
});

test("pending, suspended and malformed account statuses fail closed with 403", async () => {
  for (const accountStatus of ["pending", "suspended", undefined, null, "unknown"]) {
    const failure = getApiAuthorizationFailure(
      { user: { ...activeSubmitter.user, accountStatus } },
      "submit_field_proposal",
      false,
      true,
    );
    await expectFailure(failure, 403, "account_not_active");
  }
});

test("same-origin mutation check runs after authentication and account-state validation", async () => {
  let originCheckCalled = false;
  const pending = getApiAuthorizationFailure(
    { user: { ...activeSubmitter.user, accountStatus: "pending" } },
    "submit_field_proposal",
    true,
    () => {
      originCheckCalled = true;
      return false;
    },
  );
  await expectFailure(pending, 403, "account_not_active");
  assert.equal(originCheckCalled, false);

  const active = getApiAuthorizationFailure(
    activeSubmitter,
    "manage_users",
    true,
    () => {
      originCheckCalled = true;
      return false;
    },
  );
  await expectFailure(active, 403, "origin_not_allowed");
  assert.equal(originCheckCalled, true);
});

test("cross-origin mutation is denied before checking the user's permission", async () => {
  const failure = getApiAuthorizationFailure(
    activeSubmitter,
    "manage_users",
    true,
    false,
  );
  await expectFailure(failure, 403, "origin_not_allowed");
});

test("authenticated active users without the requested role permission receive 403", async () => {
  const failure = getApiAuthorizationFailure(
    activeSubmitter,
    "manage_users",
    false,
    true,
  );
  await expectFailure(failure, 403, "permission_denied");

  const malformedRoles = getApiAuthorizationFailure(
    { user: { ...activeSubmitter.user, roles: ["unknown_role", "__proto__"] } },
    "publish_canonical",
    false,
    true,
  );
  await expectFailure(malformedRoles, 403, "permission_denied");
});

test("authorized read and same-origin mutation requests pass the shared guard", () => {
  assert.equal(
    getApiAuthorizationFailure(activeSubmitter, "submit_field_proposal", false, false),
    null,
  );
  assert.equal(
    getApiAuthorizationFailure(activeSubmitter, "submit_field_proposal", true, true),
    null,
  );
});

test("read-only requests never execute the mutation-origin callback", () => {
  let originCheckCalled = false;
  const result = getApiAuthorizationFailure(
    activeSubmitter,
    "submit_field_proposal",
    false,
    () => {
      originCheckCalled = true;
      return false;
    },
  );
  assert.equal(result, null);
  assert.equal(originCheckCalled, false);
});
