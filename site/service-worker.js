/* Public, same-origin PWA shell only. Never cache API or authenticated content. */
"use strict";

const CACHE_PREFIX = "gia-pages-";
const CACHE_NAME = `${CACHE_PREFIX}__GIA_BUILD_ID__`;
const MAX_SNAPSHOT_BYTES = 10 * 1024 * 1024;
const SNAPSHOT_ARRAYS = [
  "organizations", "games", "countries", "cities",
  "mapLocations", "sources", "activity"
];
const APP_SHELL = [
  "./",
  "./index.html",
  "./about.html",
  "./404.html",
  "./manifest.webmanifest",
  "./assets/app.css",
  "./assets/workspace-refinement.css",
  "./assets/site.css",
  "./assets/app.js",
  "./assets/site.js",
  "./assets/workspace-enhancements.js",
  "./assets/pwa.js",
  "./assets/app-icon.svg",
  "./assets/logo.webp",
  "./data/snapshot.json"
];
const PRECACHE_COMPLETE_PATH = "./__gia_precache_complete__";

function scopedUrl(path) {
  return new URL(path, self.registration.scope).href;
}

function isPublicAppShellRequest(url) {
  return APP_SHELL.some((path) => scopedUrl(path) === url.href);
}

function isSnapshotRequest(request) {
  try {
    const value = typeof request === "string" ? request : request.url;
    return new URL(value, self.registration.scope).pathname.endsWith("/data/snapshot.json");
  } catch {
    return false;
  }
}

async function isValidSnapshotResponse(response) {
  if (!response || !response.ok || response.type === "opaque" || !response.body) return false;

  const declaredLength = response.headers.get("content-length");
  if (
    declaredLength &&
    /^\d+$/.test(declaredLength.trim()) &&
    Number(declaredLength.trim()) > MAX_SNAPSHOT_BYTES
  ) {
    return false;
  }

  let reader;
  try {
    reader = response.clone().body.getReader();
    const chunks = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_SNAPSHOT_BYTES) {
        try { await reader.cancel(); } catch {}
        return false;
      }
      chunks.push(value);
    }

    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const snapshot = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (
      !snapshot ||
      typeof snapshot !== "object" ||
      Array.isArray(snapshot) ||
      snapshot.schemaVersion !== 1 ||
      !["static-preview", "published"].includes(snapshot.mode) ||
      SNAPSHOT_ARRAYS.some((key) => !Array.isArray(snapshot[key]))
    ) {
      return false;
    }

    if (snapshot.mode === "published") {
      const timestamp = typeof snapshot.generatedAt === "string"
        ? new Date(snapshot.generatedAt)
        : null;
      if (
        !timestamp ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(snapshot.generatedAt) ||
        Number.isNaN(timestamp.getTime()) ||
        timestamp.toISOString().slice(0, 19) !== snapshot.generatedAt.slice(0, 19)
      ) {
        return false;
      }
    } else if (
      snapshot.generatedAt !== null &&
      snapshot.generatedAt !== undefined &&
      (typeof snapshot.generatedAt !== "string" || Number.isNaN(Date.parse(snapshot.generatedAt)))
    ) {
      return false;
    }

    return true;
  } catch {
    if (reader) {
      try { await reader.cancel(); } catch {}
    }
    return false;
  }
}

async function cachePublicResponse(request, response, snapshotValidated = false) {
  if (!response || !response.ok || response.type === "opaque") return response;
  if (isSnapshotRequest(request) && !snapshotValidated && !(await isValidSnapshotResponse(response))) {
    return response;
  }
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  } catch {
    // Cache quota and storage failures must never discard a successful network response.
  }
  return response;
}

async function precachePublicShell() {
  let cache;
  try {
    cache = await caches.open(CACHE_NAME);
  } catch {
    // The website remains available online even when Cache Storage is unavailable.
    return false;
  }

  const results = await Promise.allSettled(APP_SHELL.map(async (path) => {
    const url = scopedUrl(path);
    const response = await fetch(url, { cache: "reload" });
    if (
      !response.ok ||
      response.type === "opaque" ||
      (isSnapshotRequest(url) && !(await isValidSnapshotResponse(response)))
    ) {
      return false;
    }

    await cache.put(url, response);
    return true;
  }));

  const complete = results.every((result) =>
    result.status === "fulfilled" && result.value === true
  );
  if (!complete) return false;

  try {
    await cache.put(scopedUrl(PRECACHE_COMPLETE_PATH), new Response(CACHE_NAME));
    return true;
  } catch {
    // An update without a completion marker must not replace the active worker.
    return false;
  }
}

async function readCachedResponse(request) {
  try {
    const response = await caches.match(request);
    if (!response) return undefined;
    if (isSnapshotRequest(request) && !(await isValidSnapshotResponse(response))) {
      return undefined;
    }
    return response;
  } catch {
    return undefined;
  }
}

async function networkFirst(request, fallbackPath) {
  let networkResponse;
  try {
    networkResponse = await fetch(request);
    if (networkResponse.ok) {
      const snapshotRequest = isSnapshotRequest(request);
      if (snapshotRequest && !(await isValidSnapshotResponse(networkResponse))) {
        const lastKnownGood = await readCachedResponse(request);
        return lastKnownGood || networkResponse;
      }
      return await cachePublicResponse(request, networkResponse, snapshotRequest);
    }
  } catch {
    // Use the last known-good public response below.
  }

  const cached = await readCachedResponse(request);
  if (cached) return cached;
  if (fallbackPath) {
    const fallback = await readCachedResponse(scopedUrl(fallbackPath));
    if (fallback) return fallback;
  }
  return networkResponse || Response.error();
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const complete = await precachePublicShell();
    if (!complete) {
      try {
        await caches.delete(CACHE_NAME);
      } catch {
        // Failed-cache cleanup must not interfere with the previous active worker.
      }
      throw new Error("The public app shell could not be cached completely; the previous service worker remains active.");
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    let precacheComplete = false;
    try {
      const currentCache = await caches.open(CACHE_NAME);
      precacheComplete = Boolean(
        await currentCache.match(scopedUrl(PRECACHE_COMPLETE_PATH))
      );
    } catch {
      // A partial or inaccessible new cache must not invalidate the previous version.
    }

    if (precacheComplete) {
      try {
        const keys = await caches.keys();
        await Promise.allSettled(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        );
      } catch {
        // Keep obsolete caches until a later activation can clean them safely.
      }
    }

    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("authorization")) return;

  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  const isNavigation = request.mode === "navigate";
  const isAppShellAsset = isPublicAppShellRequest(url);

  // Browser navigations and public app-shell assets may use credentials="include" by default.
  // Only these explicitly static Pages resources are cacheable; other credentialed requests remain network-only.
  if (
    url.pathname.includes("/api/") ||
    (request.credentials === "include" && !isNavigation && !isAppShellAsset)
  ) return;

  if (
    url.pathname.endsWith("/data/snapshot.json") ||
    isNavigation ||
    request.destination === "script" ||
    request.destination === "style"
  ) {
    event.respondWith(networkFirst(
      request,
      isNavigation ? "./index.html" : null
    ));
    return;
  }

  event.respondWith((async () => {
    const cached = await readCachedResponse(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      return await cachePublicResponse(request, response);
    } catch {
      return Response.error();
    }
  })());
});
