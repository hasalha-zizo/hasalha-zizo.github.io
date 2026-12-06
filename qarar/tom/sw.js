const CACHE = 'tom-v12';
const ASSETS = [
  './', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'assets/characters/zizo.png', 'assets/characters/hussein.png',
  'assets/characters/askary.png', 'assets/characters/bowla.png',
  'assets/body/zizo.png', 'assets/body/hussein.png', 'assets/body/askary.png', 'assets/body/bowla.png',
  'audio/voice/poke1.m4a', 'audio/voice/poke2.m4a', 'audio/voice/annoyed.m4a', 'audio/voice/head.m4a',
  'audio/voice/stroke.m4a', 'audio/voice/belly.m4a', 'audio/voice/idle1.m4a', 'audio/voice/idle2.m4a'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
    return res;
  }).catch(() => caches.match('index.html'))));
});
