/* J.A.R.V.I.S. – Offline-Unterstützung: erst Netz (neueste Version), ohne Netz die gespeicherte Kopie.
   Bei Änderungen an App-Dateien CACHE hochzählen. */
var CACHE = 'jzo-jarvis-v5';
var FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/jarvis.css',
  'js/store.js', 'js/speech.js', 'js/hud.js', 'js/skills.js', 'js/brain.js', 'js/voice.js', 'js/app.js',
  'img/icon-180.png', 'img/icon-192.png', 'img/icon-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('jzo-jarvis-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(function (res) {
    if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
    return res;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
});
