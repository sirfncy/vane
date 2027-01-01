// Nätet först, så att nya versioner syns direkt. Cachen tar över offline eller på segt nät.
const CACHE = 'vane-5';
const FILES = ['./', 'css/style.css', 'js/app.js', 'js/logic.js', 'js/habits.js', 'js/store.js', 'fonts/familjen-grotesk.woff2',
  'manifest.webmanifest', 'favicon.ico', 'icons/favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  // Andra appar kan dela samma domän, så rör bara Vanes egna cachar.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('vane-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;

  const network = fetch(url.href, { cache: 'no-cache' }).then(async (res) => {
    if (res.ok) await (await caches.open(CACHE)).put(url.href, res.clone());
    return res;
  });
  e.waitUntil(network.catch(() => {}));

  e.respondWith((async () => {
    const cached = await (await caches.open(CACHE)).match(url.href, { ignoreSearch: true });
    if (!cached) return network;
    const timeout = new Promise((resolve) => setTimeout(resolve, 2000, cached));
    return Promise.race([network.catch(() => cached), timeout]);
  })());
});
