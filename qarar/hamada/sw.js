const CACHE = 'hamada-v1c';
const ASSETS = [
  './',
  'index.html',
  'style.css',
  'mesh.js',
  'app.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'assets/body/meta.json',
  'assets/body/zizo.webp',
  'assets/body/zizo-hit.webp',
  'assets/body/zizo-dizzy.webp',
  'assets/body/zizo-happy.webp',
  'assets/body/zizo-eating.webp',
  'assets/body/zizo-sleepy.webp',
  'assets/characters/zizo.png',
  'audio/voice/zizo-poke1.m4a',
  'audio/voice/zizo-poke2.m4a',
  'audio/voice/zizo-annoyed.m4a',
  'audio/voice/zizo-head.m4a',
  'audio/voice/zizo-stroke.m4a',
  'audio/voice/zizo-belly.m4a',
  'audio/voice/zizo-idle1.m4a',
  'audio/voice/zizo-idle2.m4a'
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
