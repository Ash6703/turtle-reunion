// Turtle Reunion — Service Worker
// Strategy:
//   - Static assets (game files, sprites, Phaser CDN): cache-first
//   - API routes (/api/*): network-first with offline stub

const CACHE_NAME = 'turtle-reunion-v2';

const STATIC_ASSETS = [
  '/',
  '/game.js',
  '/manifest.json',
  '/assets/sprites/player1-left.png',
  '/assets/sprites/player1-right.png',
  '/assets/sprites/player2-left.png',
  '/assets/sprites/player2-right.png',
];

const CDN_ASSETS = [
  'https://cdn.jsdelivr.net/npm/phaser@3.60.0/dist/phaser.min.js',
];

// ---------------------------------------------------------------------------
// Install: cache all static assets and the Phaser CDN bundle
// ---------------------------------------------------------------------------
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      // Same-origin assets — use addAll for atomic failure handling
      await cache.addAll(STATIC_ASSETS);

      // CDN assets are cross-origin; use no-cors to produce an opaque response.
      // This means we can cache them even though we can't inspect the response.
      for (const url of CDN_ASSETS) {
        try {
          const resp = await fetch(url, { mode: 'no-cors' });
          await cache.put(url, resp);
        } catch {
          // CDN unavailable during install — skip silently; will be fetched live
          console.warn('[SW] Could not pre-cache CDN asset:', url);
        }
      }
    })
  );
  // Activate immediately without waiting for old tabs to close
  self.skipWaiting();
});

// ---------------------------------------------------------------------------
// Activate: delete stale caches from previous versions
// ---------------------------------------------------------------------------
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    )
  );
  // Take control of all open clients immediately
  self.clients.claim();
});

// ---------------------------------------------------------------------------
// Fetch: route requests to the appropriate strategy
// ---------------------------------------------------------------------------
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Network-first for all API routes
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(networkFirstWithStub(request, url.pathname));
    return;
  }

  // Cache-first for everything else (static assets, CDN)
  event.respondWith(cacheFirstWithNetworkFallback(request));
});

// ---------------------------------------------------------------------------
// Strategy: network-first for API calls
// On network failure, return a safe stub so the game doesn't crash.
// ---------------------------------------------------------------------------
async function networkFirstWithStub(request, pathname) {
  try {
    return await fetch(request);
  } catch {
    // Offline fallback stubs — keep the game in a stable state
    if (pathname === '/api/gamestate') {
      return new Response(
        JSON.stringify({
          gameState: 'waiting',
          levelComplete: false,
          levelFailed: false,
          entities: [],
        }),
        { headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({ success: false, error: 'offline' }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  }
}

// ---------------------------------------------------------------------------
// Strategy: cache-first for static assets
// On cache miss, fetch from network and store result for next time.
// ---------------------------------------------------------------------------
async function cacheFirstWithNetworkFallback(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    // Cache successful and opaque (CDN) responses
    if (response.ok || response.type === 'opaque') {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    // Nothing in cache and network failed — return empty 503
    return new Response('Service unavailable', { status: 503 });
  }
}
