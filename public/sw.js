const CACHE_NAME = 'enghub-v5';
const OFFLINE_FILES_CACHE = 'enghub-offline-files-v1';
const STATIC_ASSETS = ['/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== OFFLINE_FILES_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Serve any explicitly saved offline file (even from R2 or Supabase Storage)
  event.respondWith(
    caches.open(OFFLINE_FILES_CACHE).then(async (offlineCache) => {
      const offlineHit = await offlineCache.match(event.request);
      if (offlineHit) return offlineHit;

      // Never intercept external API calls (Supabase DB, Gemini API, etc.)
      if (url.origin !== self.location.origin) {
        return fetch(event.request);
      }

      // Never serve stale HTML/navigation from cache when online
      if (event.request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
        return fetch(new Request(event.request, { cache: 'no-store' })).catch(() => caches.match('/'));
      }

      // Hashed Vite assets: Cache-First for instant refresh
      if (url.pathname.startsWith('/assets/')) {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        const res = await fetch(event.request);
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      }

      try {
        const res = await fetch(event.request);
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      } catch {
        const fallback = await caches.match(event.request);
        return fallback || Response.error();
      }
    })
  );
});
