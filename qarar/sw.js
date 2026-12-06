const CACHE = 'qarar-v9';
const ASSETS = [
  './',
  'index.html',
  'style.css',
  'js/three.min.js',
  'js/story.js',
  'js/audio.js',
  'js/world.js',
  'js/game.js',
  'manifest.webmanifest',
  'fonts/tajawal-400.woff2',
  'fonts/tajawal-500.woff2',
  'fonts/tajawal-700.woff2',
  'fonts/tajawal-900.woff2',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'audio/vo/manifest.json',
  'audio/vo/vo_a1_.m4a',
  'audio/vo/vo_a2_.m4a',
  'audio/vo/vo_a3_.m4a',
  'audio/vo/vo_a4_.m4a',
  'audio/vo/vo_a4_.m4a',
  'audio/vo/vo_a4_.m4a',
  'audio/vo/vo_a5_.m4a',
  'audio/vo/vo_a6_.m4a',
  'audio/vo/vo_a7_.m4a',
  'audio/vo/vo_a8_.m4a',
  'assets/characters/zizo.png',
  'assets/characters/hussein.png',
  'assets/characters/askary.png',
  'assets/characters/bowla.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
    return res;
  }).catch(() => hit)));
});
