const CACHE = 'hamada-v1f';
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
  'audio/voice/zizo-idle2.m4a',
  'audio/say/can-01.m4a',
  'audio/say/can-02.m4a',
  'audio/say/can-03.m4a',
  'audio/say/fact-01.m4a',
  'audio/say/fact-02.m4a',
  'audio/say/fact-03.m4a',
  'audio/say/fact-04.m4a',
  'audio/say/greet-a-01.m4a',
  'audio/say/greet-a-02.m4a',
  'audio/say/greet-a-03.m4a',
  'audio/say/greet-a-04.m4a',
  'audio/say/greet-a-05.m4a',
  'audio/say/greet-b-02.m4a',
  'audio/say/greet-b-03.m4a',
  'audio/say/greet-b-04.m4a',
  'audio/say/greet-b-05.m4a',
  'audio/say/greet-b-06.m4a',
  'audio/say/greet-b-07.m4a',
  'audio/say/greet-b-08.m4a',
  'audio/say/greet-b-09.m4a',
  'audio/say/greet-b-10.m4a',
  'audio/say/greet-b-11.m4a',
  'audio/say/greet-b-12.m4a',
  'audio/say/greet-b-first.m4a',
  'audio/say/greet-b-many.m4a',
  'audio/say/idle-01.m4a',
  'audio/say/idle-02.m4a',
  'audio/say/idle-03.m4a',
  'audio/say/idle-04.m4a',
  'audio/say/joke-01.m4a',
  'audio/say/joke-02.m4a',
  'audio/say/joke-03.m4a',
  'audio/say/joke-04.m4a',
  'audio/say/mic-01.m4a',
  'audio/say/mic-02.m4a',
  'audio/say/who-01.m4a'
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
