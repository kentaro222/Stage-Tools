const PREFIX = 'stage-tools-';
const CACHE = PREFIX + 'shell-20261221-1';
const base = self.registration.scope;
const home = new URL('index.html', base).href;
const assets = [
  'manifest.webmanifest',
  'icon-192.png?v=2',
  'icon-512.png?v=2',
  'apple-touch-icon.png?v=2',
  'icon-maskable.png?v=2'
].map(path => new URL(path, base).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const requests = [home, ...assets].map(url => new Request(url, {cache: 'reload'}));
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const old = keys.filter(key => key.startsWith(PREFIX) && key !== CACHE);
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Both the Pages root and the installed app use a single offline document.
async function navigate(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  let response;
  try {
    response = await fetch(request, {cache: 'no-cache', signal: controller.signal});
  } catch {
    // Offline or timed out. Use the last successful document below.
  } finally {
    clearTimeout(timer);
  }
  const cache = await caches.open(CACHE).catch(() => null);
  if (!cache) return response || Response.error();
  if (response?.ok && !response.redirected &&
      response.headers.get('content-type')?.includes('text/html')) {
    try {
      await cache.put(home, response.clone());
    } catch {
      // Storage pressure should not prevent a successful online launch.
    }
    return response;
  }
  return (await cache.match(home)) || response || Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const path = url.origin + url.pathname;
  if (request.mode === 'navigate' && (path === base || path === home)) {
    event.respondWith(navigate(request));
  } else if (assets.includes(url.href)) {
    event.respondWith(caches.open(CACHE).then(async cache =>
      (await cache.match(request)) || fetch(request)
    ));
  }
});
