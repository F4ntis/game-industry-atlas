import assert from "node:assert/strict";
import test from "node:test";
import { hasAppPermission } from "../lib/api-permissions.ts";

const expectedPermissions = {
  administrator: [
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
  ],
  submitter: [
    "read_review_queues",
    "submit_field_proposal",
    "submit_canonical_draft",
    "submit_lineage",
    "submit_newsroom",
  ],
  reviewer: [
    "read_review_queues",
    "review_candidates",
    "review_field_proposal",
    "manage_lineage",
    "review_newsroom",
  ],
  publisher: [
    "read_review_queues",
    "apply_field_proposal",
    "publish_canonical",
    "manage_lineage",
    "review_newsroom",
  ],
  source_manager: ["manage_sources"],
};

const allPermissions = [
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
];

for (const [role, allowed] of Object.entries(expectedPermissions)) {
  test(`RBAC: ${role} receives only its documented permissions`, () => {
    for (const permission of allPermissions) {
      assert.equal(
        hasAppPermission([role], permission),
        allowed.includes(permission),
        `${role} -> ${permission}`,
      );
    }
  });
}

test("multiple assigned roles grant the union of their permissions", () => {
  assert.equal(hasAppPermission(["submitter", "reviewer"], "submit_newsroom"), true);
  assert.equal(hasAppPermission(["submitter", "reviewer"], "review_candidates"), true);
  assert.equal(hasAppPermission(["submitter", "reviewer"], "manage_users"), false);
});

test("unknown and malformed session roles fail closed without throwing", () => {
  for (const roles of [
    null,
    undefined,
    "administrator",
    {},
    42,
    [null],
    [42],
    ["unknown_role"],
    ["__proto__"],
    ["constructor"],
    ["toString"],
  ]) {
    assert.equal(hasAppPermission(roles, "manage_users"), false);
    assert.equal(hasAppPermission(roles, "publish_canonical"), false);
  }
});
