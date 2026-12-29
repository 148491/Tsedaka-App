// Service worker : l'app fonctionne hors-ligne.
// Réseau d'abord pour les fichiers de l'app (mises à jour immédiates), cache en secours ;
// cache d'abord pour les polices Google.
// VERSION est remplacée par le serveur (empreinte des fichiers, voir server/assets.js) : ne pas la modifier à la main.
const VERSION = 'dev';
const CACHE = 'tsedaka-' + VERSION;
const v = (f) => `${f}?v=${VERSION}`;
const SHELL = [
  './', 'manifest.webmanifest',
  ...['css/style.css', 'js/app.js', 'js/store.js', 'js/parser.js', 'js/voice.js', 'js/files.js', 'js/quotes.js',
    'js/drive.js', 'js/config.js', 'js/sync.js', 'js/landing.js', 'js/update.js',
    'icons/icon.svg', 'icons/icon-192.png'].map(v),
  'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    })));
    return;
  }
  if (url.origin !== location.origin || url.pathname.includes('/api/') || url.pathname === '/version.json') return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(async () => (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true }))
    || (req.mode === 'navigate' ? caches.match('./') : Response.error())));
});
