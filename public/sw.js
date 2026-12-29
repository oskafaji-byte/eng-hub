const CACHE_NAME = 'enghub-v12';
const OFFLINE_FILES_CACHE = 'enghub-offline-files-v1';
const STATIC_ASSETS = ['/', '/manifest.webmanifest', '/icon.svg', '/app-180.png', '/app-192.png', '/app-512.png'];

async function buildRangeResponse(cachedResponse, rangeHeader) {
  if (!rangeHeader || cachedResponse.type === 'opaque') return cachedResponse;
  const match = /^bytes=(\d+)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return cachedResponse;
  const buf = await cachedResponse.arrayBuffer();
  const total = buf.byteLength;
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  if (Number.isNaN(start) || start >= total || start > end) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` },
    });
  }
  const headers = new Headers(cachedResponse.headers);
  headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
  headers.set('Content-Length', String(end - start + 1));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers,
  });
}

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

  if(url.origin===self.location.origin&&url.pathname==='/lecture'){event.respondWith(fetch(event.request));return}
  // Serve any explicitly saved offline file (even from R2 or Supabase Storage)
  event.respondWith(
    caches.open(OFFLINE_FILES_CACHE).then(async (offlineCache) => {
      const offlineHit = await offlineCache.match(event.request.url, { ignoreVary: true });
      if (offlineHit) {
        const rangeHeader = event.request.headers.get('range');
        return rangeHeader ? buildRangeResponse(offlineHit, rangeHeader) : offlineHit;
      }

      // Never intercept external API calls (Supabase DB, Gemini API, etc.)
      if (url.origin !== self.location.origin) {
        return fetch(event.request);
      }

      // Never serve stale HTML/navigation from cache when online, but keep '/' updated for offline launch
      if (event.request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
        try {
          const res = await fetch(new Request(event.request, { cache: 'no-store' }));
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', clone));
          }
          return res;
        } catch {
          return (await caches.match('/', { ignoreSearch: true })) || Response.error();
        }
      }

      // Media elements usually request a byte range. Cache a whole short
      // narration clip once and serve subsequent ranges offline.
      if ((url.pathname.startsWith('/guide-v1/') || url.pathname.startsWith('/guide-iq/')) && url.pathname.endsWith('.mp3')) {
        const cache = await caches.open(CACHE_NAME);
        let clip = await cache.match(url.href);
        if (!clip) {
          clip = await fetch(url.href);
          if (clip.status === 200 && clip.headers.get('Content-Type')?.startsWith('audio/')) {
            try { await cache.put(url.href, clip.clone()); } catch { /* playback still works */ }
          }
        }
        const range = event.request.headers.get('range');
        return range && clip.status === 200 ? buildRangeResponse(clip, range) : clip;
      }

      // Hashed Vite assets: Cache-First for instant refresh
      if (url.pathname.startsWith('/assets/')) {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        const res = await fetch(event.request);
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && !contentType.includes('text/html')) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      }

      try {
        const res = await fetch(event.request);
        if (res.status === 200) {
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

self.addEventListener('notificationclick', event => {
  if (!event.notification.tag.startsWith('enghub-ann-')) return
  event.notification.close()
  event.waitUntil((async () => {
    const [client] = await self.clients.matchAll({type:'window'})
    if (!client) return self.clients.openWindow('/')
    client.postMessage('open-announcements')
    return client.focus()
  })())
})

self.addEventListener('push',event=>{
  event.waitUntil(self.registration.showNotification('أُوتُوا الْعِلْمَ', {
    body:'تبليغ رسمي جديد · New announcement',
    icon:'/app-192.png',tag:'enghub-ann-background',renotify:true
  }))
})
