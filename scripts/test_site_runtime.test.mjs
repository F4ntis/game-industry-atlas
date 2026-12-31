import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const workerSource = await readFile(
  new URL("../site/service-worker.js", import.meta.url),
  "utf8",
);
const appSource = await readFile(
  new URL("../site/assets/app.js", import.meta.url),
  "utf8",
);
const enhancerSource = await readFile(
  new URL("../site/assets/workspace-enhancements.js", import.meta.url),
  "utf8",
);

const scopeUrl = "https://f4ntis.github.io/game-industry-atlas/";

function request(url, options = {}) {
  return {
    url,
    method: options.method ?? "GET",
    headers: new Headers(options.headers ?? {}),
    credentials: options.credentials ?? "same-origin",
    mode: options.mode ?? "cors",
    destination: options.destination ?? "",
  };
}

function cacheKey(value) {
  return typeof value === "string" ? value : value.url;
}

function createWorker(options = {}) {
  const handlers = new Map();
  const records = new Map(
    (options.seed ?? []).map(([url, response]) => [url, response.clone()]),
  );
  const calls = { fetch: [], cachePut: [], cacheDelete: [], skipWaiting: 0, claimed: 0 };
  const cache = {
    async put(key, response) {
      calls.cachePut.push(cacheKey(key));
      if (options.cachePutFails) throw new Error("QuotaExceededError");
      records.set(cacheKey(key), response.clone());
    },
  };
  const cachesApi = {
    async open() {
      if (options.cacheOpenFails) throw new Error("Cache Storage unavailable");
      return cache;
    },
    async match(key) {
      const response = records.get(cacheKey(key));
      return response ? response.clone() : undefined;
    },
    async keys() {
      return ["gia-pages-old", "unrelated-cache", ...(records.size ? ["gia-pages-test"] : [])];
    },
    async delete(key) {
      calls.cacheDelete.push(key);
      return true;
    },
  };
  const fetchImpl = options.fetchImpl ?? (async () => {
    return new Response("network", { status: 200 });
  });
  const self = {
    registration: { scope: scopeUrl },
    clients: { claim: async () => { calls.claimed += 1; } },
    skipWaiting: async () => { calls.skipWaiting += 1; },
    addEventListener(name, handler) {
      handlers.set(name, handler);
    },
  };
  vm.runInNewContext(workerSource, {
    self,
    caches: cachesApi,
    fetch: async (input, init) => {
      calls.fetch.push(typeof input === "string" ? input : input.url);
      return fetchImpl(input, init);
    },
    URL,
    Response,
    Headers,
    TextDecoder,
    Promise,
    console,
  });
  return { handlers, records, calls, cachesApi };
}

async function dispatchFetch(worker, incomingRequest) {
  let responsePromise;
  worker.handlers.get("fetch")({
    request: incomingRequest,
    respondWith(value) {
      responsePromise = Promise.resolve(value);
    },
  });
  return responsePromise;
}

test("the public website uses one validated snapshot request for both scripts", () => {
  assert.match(appSource, /window\.GIA_PUBLIC_SNAPSHOT_READY\s*=\s*loadSnapshot\(\)/);
  assert.match(appSource, /data\.schemaVersion\s*!==\s*1/);
  assert.match(appSource, /requiredArrays\.some\(\(key\)\s*=>\s*!Array\.isArray\(data\[key\]\)\)/);
  assert.match(enhancerSource, /await ready/);
  assert.match(enhancerSource, /window\.GIA_PUBLIC_SNAPSHOT_READY/);
  assert.doesNotMatch(enhancerSource, /fetch\s*\(/);
});

test("the service worker does not intercept API, private, cross-origin or non-GET traffic", async () => {
  const worker = createWorker();
  const bypassed = [
    request(scopeUrl + "api/desktop/health"),
    request(scopeUrl + "private/data.json", { headers: { Authorization: "Bearer test" } }),
    request(scopeUrl + "private/data.json", { credentials: "include" }),
    request(scopeUrl + "mutate", { method: "POST" }),
    request("https://tiles.openfreemap.org/styles/dark"),
  ];

  for (const incoming of bypassed) {
    const result = await dispatchFetch(worker, incoming);
    assert.equal(result, undefined);
  }
  assert.equal(worker.calls.fetch.length, 0);
  assert.equal(worker.calls.cachePut.length, 0);
});

test("same-origin scripts and styles use network-first and update their cached copies", async () => {
  for (const destination of ["script", "style"]) {
    const worker = createWorker({
      fetchImpl: async () => new Response("fresh asset", { status: 200 }),
    });
    const assetUrl = scopeUrl + (destination === "script" ? "assets/app.js" : "assets/app.css");
    const result = await dispatchFetch(worker, request(assetUrl, { destination }));

    assert.equal(await result.text(), "fresh asset");
    assert.equal(worker.calls.fetch.length, 1);
    assert.equal(worker.calls.cachePut[0], assetUrl);
  }
});

test("offline snapshot reads fall back to the last known-good cached snapshot", async () => {
  const snapshotUrl = scopeUrl + "data/snapshot.json";
  const validSnapshot = {
    schemaVersion: 1,
    generatedAt: null,
    mode: "static-preview",
    organizations: [],
    games: [],
    countries: [],
    cities: [],
    mapLocations: [],
    sources: [],
    activity: [],
  };
  const worker = createWorker({
    seed: [[snapshotUrl, new Response(JSON.stringify(validSnapshot))]],
    fetchImpl: async () => { throw new Error("network offline"); },
  });

  const result = await dispatchFetch(worker, request(snapshotUrl));
  assert.deepEqual(await result.json(), validSnapshot);
  assert.equal(worker.calls.fetch.length, 1);
});

test("offline navigation falls back to the cached application shell", async () => {
  const indexUrl = scopeUrl + "index.html";
  const worker = createWorker({
    seed: [[indexUrl, new Response("<main>cached workspace</main>")]],
    fetchImpl: async () => { throw new Error("network offline"); },
  });

  const result = await dispatchFetch(worker, request(scopeUrl, { mode: "navigate" }));
  assert.equal(await result.text(), "<main>cached workspace</main>");
});

test("cache quota failure never breaks a successful network response", async () => {
  const worker = createWorker({
    cachePutFails: true,
    fetchImpl: async () => new Response("still available", { status: 200 }),
  });
  const result = await dispatchFetch(
    worker,
    request(scopeUrl + "assets/app.js", { destination: "script" }),
  );

  assert.equal(await result.text(), "still available");
  assert.equal(worker.calls.fetch.length, 1);
});

test("a failed Cache Storage open does not prevent the service worker from installing", async () => {
  const worker = createWorker({ cacheOpenFails: true });
  let installPromise;
  worker.handlers.get("install")({
    waitUntil(promise) {
      installPromise = Promise.resolve(promise);
    },
  });

  await assert.doesNotReject(installPromise);
  assert.equal(worker.calls.skipWaiting, 1);
});

test("individual precache failures are isolated and do not prevent worker activation", async () => {
  const worker = createWorker({
    fetchImpl: async () => { throw new Error("offline during first install"); },
  });
  let installPromise;
  worker.handlers.get("install")({
    waitUntil(promise) {
      installPromise = Promise.resolve(promise);
    },
  });

  await assert.doesNotReject(installPromise);
  assert.equal(worker.calls.skipWaiting, 1);
});

test("activation removes only obsolete GAME INDUSTRY ATLAS caches", async () => {
  const worker = createWorker();
  let activationPromise;
  worker.handlers.get("activate")({
    waitUntil(promise) {
      activationPromise = Promise.resolve(promise);
    },
  });

  await activationPromise;
  assert.deepEqual(worker.calls.cacheDelete, ["gia-pages-old"]);
  assert.equal(worker.calls.claimed, 1);
});

test("an invalid HTTP 200 snapshot never replaces the last known-good cache entry", async () => {
  const snapshotUrl = scopeUrl + "data/snapshot.json";
  const validSnapshot = {
    schemaVersion: 1,
    generatedAt: null,
    mode: "static-preview",
    organizations: [],
    games: [],
    countries: [],
    cities: [],
    mapLocations: [],
    sources: [],
    activity: [],
  };
  const invalidSnapshot = { ...validSnapshot, schemaVersion: 99 };
  const worker = createWorker({
    seed: [[snapshotUrl, new Response(JSON.stringify(validSnapshot))]],
    fetchImpl: async () => new Response(JSON.stringify(invalidSnapshot), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  });

  const result = await dispatchFetch(worker, request(snapshotUrl));
  assert.deepEqual(await result.json(), validSnapshot);
  assert.equal(worker.calls.cachePut.includes(snapshotUrl), false);
});

test("a malformed first-install snapshot is not added to the offline cache", async () => {
  const worker = createWorker({
    fetchImpl: async (input) => {
      const url = typeof input === "string" ? input : input.url;
      return url.endsWith("/data/snapshot.json")
        ? new Response('{"schemaVersion":1,"mode":"static-preview"}', { status: 200 })
        : new Response("asset", { status: 200 });
    },
  });
  let installPromise;
  worker.handlers.get("install")({
    waitUntil(promise) {
      installPromise = Promise.resolve(promise);
    },
  });

  await assert.doesNotReject(installPromise);
  const snapshotUrl = scopeUrl + "data/snapshot.json";
  assert.equal(worker.calls.cachePut.includes(snapshotUrl), false);
  assert.equal(worker.records.has(snapshotUrl), false);
});

test("oversized snapshot Content-Length is rejected before caching", async () => {
  const snapshotUrl = scopeUrl + "data/snapshot.json";
  const validSnapshot = {
    schemaVersion: 1,
    generatedAt: null,
    mode: "static-preview",
    organizations: [],
    games: [],
    countries: [],
    cities: [],
    mapLocations: [],
    sources: [],
    activity: [],
  };
  const worker = createWorker({
    fetchImpl: async () => new Response(JSON.stringify(validSnapshot), {
      status: 200,
      headers: { "content-length": String(10 * 1024 * 1024 + 1) },
    }),
  });

  const result = await dispatchFetch(worker, request(snapshotUrl));
  assert.equal(await result.text(), JSON.stringify(validSnapshot));
  assert.equal(worker.calls.cachePut.includes(snapshotUrl), false);
});

test("an impossible published timestamp cannot replace a cached snapshot", async () => {
  const snapshotUrl = scopeUrl + "data/snapshot.json";
  const validSnapshot = {
    schemaVersion: 1,
    generatedAt: null,
    mode: "static-preview",
    organizations: [],
    games: [],
    countries: [],
    cities: [],
    mapLocations: [],
    sources: [],
    activity: [],
  };
  const invalidPublished = {
    ...validSnapshot,
    mode: "published",
    generatedAt: "2025-02-31T12:00:00.000Z",
  };
  const worker = createWorker({
    seed: [[snapshotUrl, new Response(JSON.stringify(validSnapshot))]],
    fetchImpl: async () => new Response(JSON.stringify(invalidPublished), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  });

  const result = await dispatchFetch(worker, request(snapshotUrl));
  assert.deepEqual(await result.json(), validSnapshot);
  assert.equal(worker.calls.cachePut.includes(snapshotUrl), false);
});

test("the browser snapshot loader uses a streaming byte limit before JSON parsing", () => {
  assert.ok(appSource.includes("async function readBoundedSnapshotJson(response)"));
  assert.ok(appSource.includes("totalBytes > SNAPSHOT_MAX_BYTES"));
  assert.ok(appSource.includes('new TextDecoder("utf-8", { fatal: true })'));
  assert.ok(appSource.includes('!["static-preview", "published"].includes(data.mode)'));
  assert.ok(appSource.includes('timestamp.toISOString().slice(0, 19) !== data.generatedAt.slice(0, 19)'));
});
