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
const cacheNameMatch = workerSource.match(/const CACHE_NAME = .\$\{CACHE_PREFIX\}([^\x60]+)\x60;/);
assert.ok(cacheNameMatch, "the service worker must declare its build-scoped cache name");
const activeCacheName = `gia-pages-${cacheNameMatch[1]}`;

const boundedReaderStart = appSource.indexOf("  async function readBoundedSnapshotJson(response) {");
const boundedReaderEnd = appSource.indexOf("  async function loadSnapshot()", boundedReaderStart);
assert.ok(boundedReaderStart >= 0 && boundedReaderEnd > boundedReaderStart);
const boundedReaderSource = appSource.slice(boundedReaderStart, boundedReaderEnd);
const readBoundedSnapshotJson = await vm.runInNewContext(
  `(async () => {
    const SNAPSHOT_MAX_BYTES = 10 * 1024 * 1024;
    ${boundedReaderSource}
    return readBoundedSnapshotJson;
  })()`,
  { TextDecoder, Uint8Array, JSON },
);

const freshnessStart = appSource.indexOf("  function snapshotFreshnessStatus(snapshotData, currentStatus, now = Date.now()) {");
const freshnessEnd = appSource.indexOf("\n  function scheduleSnapshotFreshnessUpdate", freshnessStart);
assert.ok(freshnessStart >= 0 && freshnessEnd > freshnessStart);
const freshnessSource = appSource.slice(freshnessStart, freshnessEnd);
const snapshotFreshnessStatus = vm.runInNewContext(
  `(() => {
    const SNAPSHOT_STALE_AFTER_MS = 90 * 60 * 1000;
    const SNAPSHOT_CLOCK_SKEW_TOLERANCE_MS = 5 * 60 * 1000;
    ${freshnessSource}
    return snapshotFreshnessStatus;
  })()`,
);

const coordinatesStart = appSource.indexOf("  function publicCoordinates(location) {");
const coordinatesEnd = appSource.indexOf("\n  function publicLocationCount", coordinatesStart);
assert.ok(coordinatesStart >= 0 && coordinatesEnd > coordinatesStart);
const coordinatesSource = appSource.slice(coordinatesStart, coordinatesEnd);
const publicCoordinates = vm.runInNewContext(
  `(() => { ${coordinatesSource}; return publicCoordinates; })()`,
);
const attributionStart = appSource.indexOf("  function hasMapAttribution(location) {");
const attributionEnd = appSource.indexOf("\n  function publicLocationCount", attributionStart);
assert.ok(attributionStart >= 0 && attributionEnd > attributionStart);
const attributionSource = appSource.slice(attributionStart, attributionEnd);
const hasMapAttribution = vm.runInNewContext(
  `(() => { ${attributionSource}; return hasMapAttribution; })()`,
);

const csvHelperStart = enhancerSource.indexOf("  function neutralizeCsvFormula(value) {");
const csvHelperEnd = enhancerSource.indexOf("\n  function exportTable", csvHelperStart);
assert.ok(csvHelperStart >= 0 && csvHelperEnd > csvHelperStart);
const csvHelperSource = enhancerSource.slice(csvHelperStart, csvHelperEnd);
const neutralizeCsvFormula = vm.runInNewContext(
  `(() => { ${csvHelperSource}; return neutralizeCsvFormula; })()`,
);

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
    async match(key) {
      const response = records.get(cacheKey(key));
      return response ? response.clone() : undefined;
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
      return ["gia-pages-old", "unrelated-cache", ...(records.size ? [activeCacheName] : [])];
    },
    async delete(key) {
      calls.cacheDelete.push(key);
      if (key === activeCacheName) records.clear();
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

test("credentialed public app-shell assets can use last-known-good cache while private requests stay network-only", async () => {
  const assetUrl = scopeUrl + "assets/app.css";
  const worker = createWorker({
    seed: [[assetUrl, new Response("cached public css")]],
    fetchImpl: async () => { throw new Error("network offline"); },
  });

  const result = await dispatchFetch(
    worker,
    request(assetUrl, { credentials: "include", destination: "style" }),
  );
  assert.equal(await result.text(), "cached public css");
  assert.equal(worker.calls.fetch.length, 1);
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

  const result = await dispatchFetch(worker, request(scopeUrl, { mode: "navigate", credentials: "include" }));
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

test("a failed Cache Storage open rejects installation without taking over the active worker", async () => {
  const worker = createWorker({ cacheOpenFails: true });
  let installPromise;
  worker.handlers.get("install")({
    waitUntil(promise) {
      installPromise = Promise.resolve(promise);
    },
  });

  await assert.rejects(installPromise, /app shell could not be cached completely/);
  assert.equal(worker.calls.skipWaiting, 0);
});

test("a failed app-shell resource rejects the update and keeps the previous worker active", async () => {
  const worker = createWorker({
    fetchImpl: async () => { throw new Error("temporary asset outage"); },
  });
  let installPromise;
  worker.handlers.get("install")({
    waitUntil(promise) {
      installPromise = Promise.resolve(promise);
    },
  });

  await assert.rejects(installPromise, /app shell could not be cached completely/);
  assert.equal(worker.calls.skipWaiting, 0);
  assert.equal(worker.records.has(scopeUrl + "__gia_precache_complete__"), false);
});

test("a Cache Storage quota failure rejects the new worker before takeover", async () => {
  const snapshot = {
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
    cachePutFails: true,
    fetchImpl: async (input) => {
      const url = typeof input === "string" ? input : input.url;
      return url.endsWith("/data/snapshot.json")
        ? new Response(JSON.stringify(snapshot), { status: 200 })
        : new Response("asset", { status: 200 });
    },
  });
  let installPromise;
  worker.handlers.get("install")({
    waitUntil(promise) {
      installPromise = Promise.resolve(promise);
    },
  });

  await assert.rejects(installPromise, /app shell could not be cached completely/);
  assert.equal(worker.records.has(scopeUrl + "__gia_precache_complete__"), false);
  assert.deepEqual(worker.calls.cacheDelete, [activeCacheName]);
  assert.equal(worker.calls.skipWaiting, 0);
});

test("activation removes only obsolete GAME INDUSTRY ATLAS caches after a successful precache", async () => {
  const markerUrl = scopeUrl + "__gia_precache_complete__";
  const worker = createWorker({
    seed: [[markerUrl, new Response("complete")]],
  });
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

test("a complete app-shell precache writes a completion marker", async () => {
  const snapshot = {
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
  const markerUrl = scopeUrl + "__gia_precache_complete__";
  const worker = createWorker({
    fetchImpl: async (input) => {
      const url = typeof input === "string" ? input : input.url;
      return url.endsWith("/data/snapshot.json")
        ? new Response(JSON.stringify(snapshot), { status: 200 })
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
  assert.equal(worker.records.has(markerUrl), true);
  assert.equal(worker.calls.cachePut.at(-1), markerUrl);
  assert.equal(worker.calls.skipWaiting, 1);
});

test("a partial app-shell update is rejected before activation and preserves the previous cache", async () => {
  const snapshot = {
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
  const markerUrl = scopeUrl + "__gia_precache_complete__";
  const worker = createWorker({
    fetchImpl: async (input) => {
      const url = typeof input === "string" ? input : input.url;
      if (url.endsWith("/assets/app.js")) {
        throw new Error("transient asset fetch failure");
      }
      return url.endsWith("/data/snapshot.json")
        ? new Response(JSON.stringify(snapshot), { status: 200 })
        : new Response("asset", { status: 200 });
    },
  });

  let installPromise;
  worker.handlers.get("install")({
    waitUntil(promise) {
      installPromise = Promise.resolve(promise);
    },
  });
  await assert.rejects(installPromise, /app shell could not be cached completely/);

  assert.equal(worker.records.has(markerUrl), false);
  assert.equal(worker.records.size, 0, "the incomplete new cache must be removed after a failed update");
  assert.equal(worker.calls.skipWaiting, 0);
  assert.deepEqual(worker.calls.cacheDelete, [activeCacheName]);

  // Defensive check: even an unexpected activate event must not delete the previous cache.
  let activationPromise;
  worker.handlers.get("activate")({
    waitUntil(promise) {
      activationPromise = Promise.resolve(promise);
    },
  });
  await activationPromise;

  assert.deepEqual(worker.calls.cacheDelete, [activeCacheName]);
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

test("a malformed first-install snapshot rejects the worker without blocking the online website", async () => {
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

  await assert.rejects(installPromise, /app shell could not be cached completely/);
  const snapshotUrl = scopeUrl + "data/snapshot.json";
  assert.equal(worker.calls.cachePut.includes(snapshotUrl), false);
  assert.equal(worker.records.has(snapshotUrl), false);
  assert.deepEqual(worker.calls.cacheDelete, [activeCacheName]);
  assert.equal(worker.calls.skipWaiting, 0);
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

test("published snapshot freshness is retained and preview mode is labeled separately", () => {
  assert.ok(appSource.includes('generatedAt: data.mode === "published" ? data.generatedAt : null'));
  assert.ok(appSource.includes("snapshotFreshnessStatus(snapshot, snapshotStatus)"));
  assert.ok(appSource.includes("scheduleSnapshotFreshnessUpdate()"));
  assert.ok(appSource.includes("window.setTimeout"));
  assert.ok(appSource.includes("window.clearTimeout"));
  assert.ok(appSource.includes("Fresh · updated "));
  assert.ok(appSource.includes("Stale · last update "));
  assert.ok(appSource.includes("Clock mismatch · published time is in the future"));
  assert.ok(appSource.includes("(local)"));
  assert.ok(appSource.includes("Static preview · no published timestamp"));
  assert.ok(appSource.includes("Snapshot unavailable"));
});

test("snapshot freshness status distinguishes fresh, stale, future, preview and invalid data", () => {
  const generatedAt = "2026-12-31T12:00:00.000Z";
  const published = { mode: "published", generatedAt };
  const time = Date.parse(generatedAt);
  assert.equal(snapshotFreshnessStatus(published, "available", time), "fresh");
  assert.equal(snapshotFreshnessStatus(published, "available", time + 89 * 60 * 1000), "fresh");
  assert.equal(snapshotFreshnessStatus(published, "available", time + 90 * 60 * 1000 + 1), "stale");
  assert.equal(snapshotFreshnessStatus(
    { mode: "published", generatedAt: "2026-12-31T12:06:00.000Z" },
    "available",
    time,
  ), "future");
  assert.equal(snapshotFreshnessStatus(
    { mode: "published", generatedAt: "not-a-date" },
    "available",
    time,
  ), "invalid");
  assert.equal(snapshotFreshnessStatus(
    { mode: "static-preview", generatedAt: null },
    "available",
    time,
  ), "preview");
  assert.equal(snapshotFreshnessStatus(published, "unavailable", time), "unavailable");
});

test("public map coordinates reject null, empty, missing and out-of-range values", () => {
  assert.equal(publicCoordinates(null), null);
  assert.equal(publicCoordinates({ latitude: 0 }), null);
  assert.equal(publicCoordinates({ longitude: null, latitude: 0 }), null);
  assert.equal(publicCoordinates({ longitude: "", latitude: "" }), null);
  assert.equal(publicCoordinates({ longitude: "   ", latitude: "10" }), null);
  assert.equal(publicCoordinates({ longitude: false, latitude: 10 }), null);
  assert.equal(publicCoordinates({ longitude: 10, latitude: true }), null);
  assert.equal(publicCoordinates({ longitude: [], latitude: 10 }), null);
  assert.equal(publicCoordinates({ longitude: {}, latitude: 10 }), null);
  assert.equal(publicCoordinates({ longitude: 181, latitude: 0 }), null);
  assert.equal(publicCoordinates({ longitude: 0, latitude: -91 }), null);
  assert.deepEqual(Array.from(publicCoordinates({ longitude: 0, latitude: 0 })), [0, 0]);
  assert.deepEqual(Array.from(publicCoordinates({ longitude: -180, latitude: 90 })), [-180, 90]);
  assert.deepEqual(Array.from(publicCoordinates({ longitude: "12.5", latitude: "-33.25" })), [12.5, -33.25]);
});

test("public map markers require source attribution when the source policy requires it", () => {
  assert.equal(hasMapAttribution({ attributionRequired: false }), true);
  assert.equal(hasMapAttribution({ attributionRequired: true, sourceAttribution: "© Example" }), true);
  assert.equal(hasMapAttribution({ attributionRequired: true, sourceAttribution: "" }), false);
  assert.equal(hasMapAttribution({ attributionRequired: true, sourceAttribution: "   " }), false);
  assert.equal(hasMapAttribution({ attributionRequired: true }), false);
  assert.equal(hasMapAttribution({ sourceAttribution: "© Example" }), true);
  assert.equal(hasMapAttribution({}), false);
});

test("map role and popup fields tolerate malformed snapshot data without HTML injection", () => {
  assert.match(appSource, /Array\.isArray\(location\.roles\) && location\.roles\.includes\(role\)/);
  assert.match(appSource, /Array\.isArray\(location\.roles\) \? location\.roles\.filter/);
  assert.ok(appSource.includes("title.textContent = properties.name"));
  assert.ok(appSource.includes("detail.textContent ="));
  assert.ok(appSource.includes("source.textContent = properties.source"));
  assert.ok(appSource.includes("attribution.textContent = properties.sourceAttribution"));
  assert.ok(appSource.includes(".setDOMContent(popup)"));
  assert.ok(appSource.includes("escapeHtml(cells[index] ??"));
  assert.doesNotMatch(appSource, /\.setHTML\s*\(/);
});

test("CSV export neutralizes formula-leading cells including whitespace and BOM", () => {
  const cases = [
    ["=1+1", "'=1+1"],
    ["+SUM(A1:A2)", "'+SUM(A1:A2)"],
    ["-1+2", "'-1+2"],
    ["@SUM(A1:A2)", "'@SUM(A1:A2)"],
    [" \t=HYPERLINK(\"https://example.invalid\")", "' \t=HYPERLINK(\"https://example.invalid\")"],
    ["\uFEFF+1", "'\uFEFF+1"],
    ["ordinary studio name", "ordinary studio name"],
    ["", ""],
  ];
  for (const [input, expected] of cases) {
    assert.equal(neutralizeCsvFormula(input), expected);
  }
  assert.match(enhancerSource, /neutralizeCsvFormula\(value\)\.replace/);
});

test("the browser snapshot loader uses a streaming byte limit before JSON parsing", () => {
  assert.ok(appSource.includes("async function readBoundedSnapshotJson(response)"));
  assert.ok(appSource.includes("totalBytes > SNAPSHOT_MAX_BYTES"));
  assert.ok(appSource.includes('new TextDecoder("utf-8", { fatal: true })'));
  assert.ok(appSource.includes('!["static-preview", "published"].includes(data.mode)'));
  assert.ok(appSource.includes('timestamp.toISOString().slice(0, 19) !== data.generatedAt.slice(0, 19)'));
});

test("browser snapshot reader parses a valid bounded response", async () => {
  const expected = { schemaVersion: 1, mode: "static-preview" };
  const response = new Response(JSON.stringify(expected), {
    headers: { "content-type": "application/json" },
  });
  const result = await readBoundedSnapshotJson(response);
  assert.equal(JSON.stringify(result), JSON.stringify(expected));
});

test("browser snapshot reader rejects a declared body larger than 10 MiB", async () => {
  const response = new Response("{}", {
    headers: { "content-length": String(10 * 1024 * 1024 + 1) },
  });
  await assert.rejects(
    () => readBoundedSnapshotJson(response),
    /10 MiB safety limit/,
  );
});

test("browser snapshot reader cancels a streamed body as soon as it exceeds 10 MiB", async () => {
  const chunk = new Uint8Array(5 * 1024 * 1024);
  let cancelled = false;
  const response = new Response(new ReadableStream({
    pull(controller) {
      controller.enqueue(chunk);
      if (chunk.byteLength && !cancelled) {
        controller.enqueue(new Uint8Array(1));
      }
    },
    cancel() {
      cancelled = true;
    },
  }));

  await assert.rejects(
    () => readBoundedSnapshotJson(response),
    /10 MiB safety limit/,
  );
  assert.equal(cancelled, true);
});

test("browser snapshot reader rejects malformed UTF-8 rather than replacing bytes", async () => {
  const response = new Response(new Uint8Array([0xc3, 0x28]));
  await assert.rejects(
    () => readBoundedSnapshotJson(response),
    /encoded data|encoding|UTF-8/i,
  );
});

test("browser snapshot reader also caps array-buffer fallback responses", async () => {
  const response = {
    headers: new Headers(),
    body: null,
    async arrayBuffer() {
      return new Uint8Array(10 * 1024 * 1024 + 1).buffer;
    },
  };
  await assert.rejects(
    () => readBoundedSnapshotJson(response),
    /10 MiB safety limit/,
  );
});
