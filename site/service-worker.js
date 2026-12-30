/* Public, same-origin PWA shell only. Never cache API or authenticated content. */
"use strict";

const CACHE_PREFIX = "gia-pages-";
const CACHE_NAME = `${CACHE_PREFIX}v3`;
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/app.css",
  "./assets/workspace-refinement.css",
  "./assets/workspace-design.css",
  "./assets/app.js",
  "./assets/workspace-enhancements.js",
  "./assets/workspace-local-data.js",
  "./assets/updater-config.js",
  "./assets/desktop-updater.js",
  "./assets/pwa.js",
  "./assets/app-icon.svg",
  "./assets/logo.webp",
  "./data/snapshot.json"
];

function scopedUrl(path) {
  return new URL(path, self.registration.scope).href;
}

async function cachePublicResponse(request, response) {
  if (!response || !response.ok || response.type === "opaque") return response;
  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response.clone());
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL.map(scopedUrl)))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("authorization")) return;

  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  // API/auth responses are always network-only and are never placed in Cache Storage.
  if (url.pathname.includes("/api/") || request.credentials === "include") return;

  if (url.pathname.endsWith("/data/snapshot.json")) {
    event.respondWith(
      fetch(request)
        .then((response) => cachePublicResponse(request, response))
        .catch(async () => (await caches.match(request)) || Response.error())
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => response)
        .catch(async () => (await caches.match(scopedUrl("./index.html"))) || Response.error())
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => cachePublicResponse(request, response));
    })
  );
});
