// Offline-Speicher. Online gilt immer die neueste Fassung, sonst (oder bei sehr langsamem Netz) die gespeicherte.
const CACHE = 'kurvenkracher-10';
const FILES = ['./', 'netz.html', 'style.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'music/neon.mp3', 'music/turbo.mp3', 'music/valley.mp3', 'music/sunlit.mp3',
  'js/audio.js', 'js/kart.js', 'js/main.js', 'js/mode.js', 'js/p2p.js', 'js/pbr.js', 'js/post.js', 'js/world.js',
  'shared/physics.js', 'shared/room.js', 'shared/track.js', 'vendor/peerjs.js', 'vendor/qrcode.js', 'vendor/three.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('kurvenkracher-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), key = e.request.mode === 'navigate' ? './' : e.request, old = await c.match(key, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
    if (!old) return net;
    return Promise.race([net.catch(() => old), new Promise(r => setTimeout(r, 4000, old))]);
  })());
});
