const CACHE = 'tom-v16c';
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
  'assets/characters/zizo.png',
  'assets/characters/hussein.png',
  'assets/characters/askary.png',
  'assets/characters/bowla.png',
  'assets/body/meta.json',
  'assets/body/zizo.webp',
  'assets/body/zizo-hit.webp',
  'assets/body/zizo-dizzy.webp',
  'assets/body/zizo-happy.webp',
  'assets/body/zizo-eating.webp',
  'assets/body/zizo-sleepy.webp',
  'assets/body/hussein.webp',
  'assets/body/hussein-hit.webp',
  'assets/body/hussein-dizzy.webp',
  'assets/body/hussein-happy.webp',
  'assets/body/hussein-eating.webp',
  'assets/body/hussein-sleepy.webp',
  'assets/body/askary.webp',
  'assets/body/askary-hit.webp',
  'assets/body/askary-dizzy.webp',
  'assets/body/askary-happy.webp',
  'assets/body/askary-eating.webp',
  'assets/body/askary-sleepy.webp',
  'assets/body/bowla.webp',
  'assets/body/bowla-hit.webp',
  'assets/body/bowla-dizzy.webp',
  'assets/body/bowla-happy.webp',
  'assets/body/bowla-eating.webp',
  'assets/body/bowla-sleepy.webp',
  'audio/voice/zizo-poke1.m4a',
  'audio/voice/zizo-poke2.m4a',
  'audio/voice/zizo-annoyed.m4a',
  'audio/voice/zizo-head.m4a',
  'audio/voice/zizo-stroke.m4a',
  'audio/voice/zizo-belly.m4a',
  'audio/voice/zizo-idle1.m4a',
  'audio/voice/zizo-idle2.m4a',
  'audio/voice/hussein-poke1.m4a',
  'audio/voice/hussein-poke2.m4a',
  'audio/voice/hussein-annoyed.m4a',
  'audio/voice/hussein-head.m4a',
  'audio/voice/hussein-stroke.m4a',
  'audio/voice/hussein-belly.m4a',
  'audio/voice/hussein-idle1.m4a',
  'audio/voice/hussein-idle2.m4a',
  'audio/voice/askary-poke1.m4a',
  'audio/voice/askary-poke2.m4a',
  'audio/voice/askary-annoyed.m4a',
  'audio/voice/askary-head.m4a',
  'audio/voice/askary-stroke.m4a',
  'audio/voice/askary-belly.m4a',
  'audio/voice/askary-idle1.m4a',
  'audio/voice/askary-idle2.m4a',
  'audio/voice/bowla-poke1.m4a',
  'audio/voice/bowla-poke2.m4a',
  'audio/voice/bowla-annoyed.m4a',
  'audio/voice/bowla-head.m4a',
  'audio/voice/bowla-stroke.m4a',
  'audio/voice/bowla-belly.m4a',
  'audio/voice/bowla-idle1.m4a',
  'audio/voice/bowla-idle2.m4a'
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
