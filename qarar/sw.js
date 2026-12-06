const CACHE = 'qarar-v19-roam';
const ASSETS = [
  './',
  'index.html',
  'style.css',
  'js/three.min.js',
  'js/story.js',
  'js/audio.js',
  'js/world.js',
  'js/roam.js',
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
  'audio/vo/vo_a10_0.m4a',
  'audio/vo/vo_a11_0.m4a',
  'audio/vo/vo_a12_0.m4a',
  'audio/vo/vo_a1_0.m4a',
  'audio/vo/vo_a2_0.m4a',
  'audio/vo/vo_a3_0.m4a',
  'audio/vo/vo_a4_0.m4a',
  'audio/vo/vo_a4_1.m4a',
  'audio/vo/vo_a4_2.m4a',
  'audio/vo/vo_a5_0.m4a',
  'audio/vo/vo_a6_0.m4a',
  'audio/vo/vo_a7_0.m4a',
  'audio/vo/vo_a8_0.m4a',
  'audio/vo/vo_a9_0.m4a',
  'audio/vo/vo_e1_0.m4a',
  'audio/vo/vo_e1_1.m4a',
  'audio/vo/vo_e2_0.m4a',
  'audio/vo/vo_e2_1.m4a',
  'audio/vo/vo_e2_2.m4a',
  'audio/vo/vo_e3_0.m4a',
  'audio/vo/vo_e3_1.m4a',
  'audio/vo/vo_e3_2.m4a',
  'audio/vo/vo_m10_0.m4a',
  'audio/vo/vo_m10_1.m4a',
  'audio/vo/vo_m1a_0.m4a',
  'audio/vo/vo_m1a_1.m4a',
  'audio/vo/vo_m1b_0.m4a',
  'audio/vo/vo_m2_0.m4a',
  'audio/vo/vo_m3_0.m4a',
  'audio/vo/vo_m3_1.m4a',
  'audio/vo/vo_m3_2.m4a',
  'audio/vo/vo_m3b_0.m4a',
  'audio/vo/vo_m3b_1.m4a',
  'audio/vo/vo_m4_0.m4a',
  'audio/vo/vo_m4_1.m4a',
  'audio/vo/vo_m5_0.m4a',
  'audio/vo/vo_m5_1.m4a',
  'audio/vo/vo_m5_2.m4a',
  'audio/vo/vo_m6_0.m4a',
  'audio/vo/vo_m7_0.m4a',
  'audio/vo/vo_m8_0.m4a',
  'audio/vo/vo_m9_0.m4a',
  'audio/vo/vo_r1_0.m4a',
  'audio/vo/vo_r2_0.m4a',
  'audio/vo/vo_r3_0.m4a',
  'audio/vo/vo_r3_1.m4a',
  'audio/vo/vo_r3_2.m4a',
  'audio/vo/vo_t1_0.m4a',
  'audio/vo/vo_t2_0.m4a',
  'audio/vo/vo_t3_0.m4a',
  'assets/characters/zizo.png',
  'assets/faces/bowla.png',
  'assets/faces/askary.png',
  'assets/faces/hussein.png',
  'assets/faces/zizo.png',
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
