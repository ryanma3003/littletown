// Offline support. `tools/build.sh` replaces VERSION and the precache list in dist/.
//
// * install: every file the game needs (shell, wasm, data, art code, localisation) goes into a
//   versioned cache, so the game launches with no network at all afterwards.
// * activate: old `lt-*` caches are deleted. Save data lives in IndexedDB and is never touched.
// * updates are controlled: a new version waits until the parents' area asks for it
//   ("skip-waiting"), so a child is never interrupted mid-game.

const VERSION = 'dev';
const PRECACHE = /*__PRECACHE__*/[];
const CACHE = `lt-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      // Limit concurrent requests on phones. Activate only after all batches are in the cache.
      const batchSize = 24;
      for (let start = 0; start < PRECACHE.length; start += batchSize) {
        const requests = PRECACHE.slice(start, start + batchSize).map((url) => new Request(url, { cache: 'reload' }));
        await cache.addAll(requests);
      }
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('lt-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

// Media elements can seek or reload a loop with a byte range, even while offline.
async function cachedAudioRange(response, header) {
  const range = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  const blob = await response.blob();
  const size = blob.size;
  const start = range?.[1] ? Number(range[1]) : Math.max(0, size - Number(range?.[2]));
  const end = range?.[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
  if (!range || (!range[1] && !range[2]) || !Number.isSafeInteger(start) || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Content-Type': response.headers.get('Content-Type') || 'audio/mpeg',
    },
  });
}

self.addEventListener('fetch', (event) => {
  if (VERSION === 'dev') return; // unbuilt web/ folder: always hit the network while developing
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // the game never talks to other servers

  if (req.mode === 'navigate') {
    // App routes all resolve to the single page.
    event.respondWith((async () => {
      const cached = await caches.match('index.html', { cacheName: CACHE });
      if (cached) return cached;
      try {
        return await fetch(req);
      } catch {
        return new Response('<h1>Little Town</h1><p>Please connect to the internet once to install the game.</p>', { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    const range = req.headers.get('Range');
    if (hit) return range && url.pathname.includes('/assets/audio/')
      ? cachedAudioRange(hit, range)
      : hit;
    try {
      const res = await fetch(req);
      // Optional content (future voice clips etc.) is cached the first time it is used.
      if (!range && res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (e) {
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});
