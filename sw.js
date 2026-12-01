const scope = new URL(self.registration.scope);
const cachePrefix = 'embed-studio:' + scope.pathname + ':';
const cacheName = cachePrefix + '2.5.0';
const editorURL = new URL('./index.html', scope).href;
const offlineURL = new URL('./offline.html', scope).href;
const assetVersion = '?v=2.5.0';
const assets = [
  './styles.css',
  './app.js',
  './core.js',
  './uploads.js',
  './webhook-message.js',
  './images.js',
  './image-picker.js',
  './crop-editor.js',
  './crop-math.js',
  './crop-worker.js',
  './gif-crop.js',
  './assets/gif-codecs.js',
  './forms-core.js',
  './forms-admin.js',
  './preview.js',
  './rpg-models.js',
  './pwa.js',
].map(path => path + assetVersion).concat([
  './manifest.webmanifest',
  './assets/favicon.svg',
  './assets/ibm-plex-mono.ttf',
  './assets/pwa-192.png',
  './assets/pwa-512.png',
  './assets/pwa-maskable-512.png',
]);
const assetURLs = new Set(assets.map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([editorURL, offlineURL, ...assetURLs]);
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  if (request.mode === 'navigate') {
    const path = url.pathname.slice(scope.pathname.length);
    const fallback = path === '' || path === 'index.html' ? editorURL : path.startsWith('f/') ? offlineURL : '';
    if (fallback) {
      event.respondWith(fetch(request).catch(async () => {
        const cache = await caches.open(cacheName);
        return await cache.match(fallback) || Response.error();
      }));
    }
  } else if (assetURLs.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return await cache.match(request) || fetch(request);
    })());
  }
});
