const CACHE_VERSION = 'v5';
const APP_CACHE  = `terranav-app-${CACHE_VERSION}`;
const TILE_CACHE = `terranav-tiles-${CACHE_VERSION}`;
const MAX_TILE_AGE   = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_TILE_COUNT = 2000;

// ─── Install: cache app shell ───
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(APP_CACHE).then((cache) =>
      cache.addAll(['/', '/index.html', '/logo.png', '/manifest.webmanifest'])
    )
  );
});

// ─── Activate: prune old caches ───
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(k => k.startsWith('terranav-') && !k.includes(CACHE_VERSION))
        .map(k => caches.delete(k))
    );
    self.clients.claim();
  })());
});

// ─── Tile hosts ───
const TILE_HOSTS = [
  'tile.openstreetmap.org',
  'a.tile.openstreetmap.org','b.tile.openstreetmap.org','c.tile.openstreetmap.org',
  'server.arcgisonline.com',
  'a.basemaps.cartocdn.com','b.basemaps.cartocdn.com','c.basemaps.cartocdn.com','d.basemaps.cartocdn.com',
  'tile.opentopomap.org','a.tile.opentopomap.org','b.tile.opentopomap.org','c.tile.opentopomap.org',
];

function isTileRequest(url) {
  return (
    TILE_HOSTS.some(h => url.hostname.includes(h)) &&
    /\/\d+\/\d+\/\d+\.(png|jpg|jpeg|webp)/.test(url.pathname)
  );
}

// ─── Fetch handler ───
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // Map tiles: cache-first with expiry
  if (isTileRequest(url)) {
    e.respondWith(handleTile(e.request));
    return;
  }

  // Navigation: serve app shell from cache
  if (e.request.mode === 'navigate') {
    e.respondWith(
      caches.match('/index.html').then(r => r || fetch(e.request).catch(() => caches.match('/index.html')))
    );
    return;
  }

  // Everything else: network first, cache fallback
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok && e.request.method === 'GET' && url.origin === location.origin) {
          const clone = res.clone();
          caches.open(APP_CACHE).then(c => c.put(e.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});

// ─── Tile cache logic ───
async function handleTile(request) {
  const cache  = await caches.open(TILE_CACHE);
  const cached = await cache.match(request);

  if (cached) {
    const date = cached.headers.get('x-cached-at');
    // Return cached tile if still fresh
    if (date && Date.now() - Number(date) < MAX_TILE_AGE) return cached;
  }

  try {
    const res = await fetch(request, { cache: 'no-store' });
    if (res.ok) {
      const headers = new Headers(res.headers);
      headers.set('x-cached-at', String(Date.now()));
      const body   = await res.blob();
      const stored = new Response(body, { status: res.status, statusText: res.statusText, headers });
      await cache.put(request, stored.clone());
      await trimTileCache(cache);
      return stored;
    }
    return cached || res;
  } catch {
    return cached || new Response('', { status: 504, statusText: 'Offline' });
  }
}

async function trimTileCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_TILE_COUNT) return;
  const entries = await Promise.all(
    keys.map(async k => {
      const r = await cache.match(k);
      return { k, t: Number(r?.headers.get('x-cached-at') || '0') };
    })
  );
  entries.sort((a, b) => a.t - b.t);
  const toDelete = entries.slice(0, entries.length - MAX_TILE_COUNT);
  await Promise.all(toDelete.map(e => cache.delete(e.k)));
}

// ─── Message handling ───
self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data?.type === 'CLEAR_TILES')  caches.delete(TILE_CACHE);
  if (e.data?.type === 'CLEAR_ALL')    caches.keys().then(ks => ks.forEach(k => caches.delete(k)));
});