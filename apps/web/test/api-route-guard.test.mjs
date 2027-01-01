import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const API_ROOT = fileURLToPath(new URL("../app/api/", import.meta.url));
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ROUTE_METHOD = /export\s+(?:async\s+)?function\s+(GET|HEAD|OPTIONS|POST|PUT|PATCH|DELETE)\s*\([^)]*\)\s*\{/g;
const REQUEST_BODY_READ = /\b(?:parseBody|readBounded(?:Json|Body)|request\.(?:text|json|arrayBuffer|formData)|request\.clone\(\)\.(?:text|json|arrayBuffer|formData))\s*\(/;

async function findRouteFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return findRouteFiles(path);
    return entry.isFile() && entry.name === "route.ts" ? [path] : [];
  }));
  return nested.flat();
}

test("every mutating API route authorizes before reading its request body", async () => {
  const routeFiles = await findRouteFiles(API_ROOT);
  const violations = [];
  let mutatingHandlerCount = 0;

  for (const routePath of routeFiles) {
    const source = await readFile(routePath, "utf8");
    const handlers = [...source.matchAll(ROUTE_METHOD)];

    for (let index = 0; index < handlers.length; index += 1) {
      const match = handlers[index];
      const method = match[1];
      if (!MUTATING_METHODS.has(method)) continue;
      mutatingHandlerCount += 1;

      const nextHandlerStart = handlers[index + 1]?.index ?? source.length;
      const handlerSource = source.slice(match.index, nextHandlerStart);
      const guards = [...handlerSource.matchAll(/authorizeApiRequest\(\s*request\s*,[\s\S]*?\)/g)];
      const mutationGuard = guards.find((guard) => /,\s*true\s*\)$/.test(guard[0]));
      const routeName = routePath.replace(API_ROOT, "").replaceAll("\\", "/");

      if (!mutationGuard) {
        violations.push(`${routeName} ${method}: missing authorizeApiRequest(..., true)`);
        continue;
      }

      const bodyReadIndex = handlerSource.search(REQUEST_BODY_READ);
      const guardIndex = mutationGuard.index ?? -1;
      if (bodyReadIndex >= 0 && guardIndex > bodyReadIndex) {
        violations.push(`${routeName} ${method}: request body is read before authorization`);
      }
    }
  }

  assert.ok(mutatingHandlerCount > 0, "the route scanner must discover mutation handlers");
  assert.deepEqual(violations, [], violations.join("\n"));
});

test("game-lineage decisions use the dedicated manage_lineage permission", async () => {
  const routePath = join(API_ROOT, "game-lineage", "route.ts");
  const source = await readFile(routePath, "utf8");
  const patchStart = source.indexOf("export async function PATCH(request: Request)");
  assert.ok(patchStart >= 0, "the game-lineage PATCH handler must exist");
  const patchSource = source.slice(patchStart);
  assert.match(
    patchSource,
    /authorizeApiRequest\(request,\s*"manage_lineage",\s*true\)/,
    "lineage review must use its dedicated permission rather than the generic candidate-review permission",
  );
});
