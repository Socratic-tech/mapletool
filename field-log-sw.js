// Cache only the field log and its self-hosted scripts. Never cache live weather.
const PREFIX = 'sugarbush-field-log-';
const CACHE = PREFIX + 'v1';
const ASSETS = ['./field-log.html', './field-log.js', './model.js']
  .map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  url.search = '';
  if (event.request.method !== 'GET' || !ASSETS.includes(url.href)) return;
  event.respondWith(fetch(event.request).then(async response => {
    if (!response.ok) return (await (await caches.open(CACHE)).match(url.href)) || response;
    return response;
  }).catch(async () => (await (await caches.open(CACHE)).match(url.href)) || Response.error()));
});
