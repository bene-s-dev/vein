// VEIN Lightweight PWA Service Worker (ermöglicht Homescreen-Installation & späteres TWA/APK-Packaging)
// __VEIN_BUILD_ID__ wird beim Vite-Build (vite.config.js) durch eine versions- und inhaltsabhängige ID ersetzt.
// Im Dev-Server bleibt der Platzhalter stehen und fällt auf 'dev' zurück.
const BUILD_ID = (typeof __VEIN_BUILD_ID__ !== 'undefined' && __VEIN_BUILD_ID__) || 'dev';
const CACHE_PREFIX = 'vein-pwa-';
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}`;
const MAX_CACHE_ENTRIES = 150;
const NETWORK_TIMEOUT_MS = 4500;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function isCacheableResponse(res) {
  return Boolean(res && res.status === 200 && res.type === 'basic');
}

function trimCache(cache) {
  return cache.keys().then((keys) => {
    if (keys.length <= MAX_CACHE_ENTRIES) return undefined;
    const excess = keys.slice(0, keys.length - MAX_CACHE_ENTRIES);
    return Promise.all(excess.map((key) => cache.delete(key)));
  });
}

function putInCache(cacheKey, response) {
  const clone = response.clone();
  return caches.open(CACHE_NAME)
    .then((cache) => cache.put(cacheKey, clone).then(() => trimCache(cache)))
    .catch(() => {});
}

function fetchWithTimeout(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
  return fetch(request, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

async function handleNavigation(event, request) {
  const url = new URL(request.url);
  const cacheKey = url.pathname === '/' ? '/index.html' : url.pathname;

  try {
    const res = await fetchWithTimeout(request);
    if (isCacheableResponse(res)) {
      event.waitUntil(putInCache(cacheKey, res));
    }
    return res;
  } catch (_) {
    const cached = (await caches.match(request))
      || (await caches.match(cacheKey))
      || (await caches.match('/index.html'));
    if (cached) return cached;
    return new Response('Offline', {
      status: 503,
      statusText: 'Offline',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

async function handleAsset(event, request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  if (cached) {
    // Stale-while-revalidate: sofort aus dem Cache antworten und im Hintergrund aktualisieren.
    event.waitUntil(
      fetchWithTimeout(request)
        .then((res) => (isCacheableResponse(res) ? putInCache(request, res) : undefined))
        .catch(() => {})
    );
    return cached;
  }

  try {
    const res = await fetchWithTimeout(request);
    if (isCacheableResponse(res)) {
      event.waitUntil(putInCache(request, res));
    }
    return res;
  } catch (_) {
    const fallback = await caches.match(request);
    if (fallback) return fallback;
    return new Response('', { status: 504, statusText: 'Gateway Timeout' });
  }
}

// Navigationen: Network-First mit Timeout und Offline-Fallback auf die App-Shell.
// Statische Assets (inkl. gehashter /assets/*): Cache-First mit Revalidierung im Hintergrund.
// API-Aufrufe (/api/*), sw.js selbst und Cross-Origin-Requests werden nie gecacht.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/sw.js') return;
  if (req.headers.has('range')) return;

  if (req.mode === 'navigate') {
    event.respondWith(handleNavigation(event, req));
    return;
  }

  event.respondWith(handleAsset(event, req));
});
