/* Don AI offline application shell. API requests are deliberately never cached. */
const CACHE_PREFIX = "don-ai-pwa-";
const CACHE_VERSION = "shell-v1";
const SHELL_CACHE = `${CACHE_PREFIX}${CACHE_VERSION}`;
const APP_SHELL_URL = "/";
const PRECACHE_URLS = ["/offline.html", "/manifest.webmanifest", "/joseph-logo.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(PRECACHE_URLS);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== SHELL_CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === "basic") {
      await cache.put(APP_SHELL_URL, response.clone());
    }
    return response;
  } catch {
    return (await cache.match(APP_SHELL_URL)) || (await cache.match("/offline.html"));
  }
}

async function cacheFirstStatic(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  if (cached) {
    fetch(request).then((response) => {
      if (response && response.ok && response.type === "basic") cache.put(request, response.clone());
    }).catch(() => undefined);
    return cached;
  }
  const response = await fetch(request);
  if (response && response.ok && response.type === "basic") await cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API responses, auth/session material, uploads, or streaming data.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_next/data/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || /\.(?:css|js|mjs|woff2?|ttf|otf|svg|png|jpe?g|webp|ico)$/i.test(url.pathname)) {
    event.respondWith(cacheFirstStatic(request).catch(async () => {
      const cache = await caches.open(SHELL_CACHE);
      return (await cache.match("/offline.html"));
    }));
  }
});
