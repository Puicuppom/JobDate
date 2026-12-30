// ออนไลน์: ดึงของใหม่ก่อนเสมอ / เน็ตช้าเกิน 3 วินาทีหรือออฟไลน์: ใช้ของในเครื่อง
const CACHE = 'jobdate-v16';
const ASSETS = ['./', 'manifest.json', 'icon.svg', 'app-icon-192.png', 'app-icon-512.png', 'app-icon-maskable-512.png', 'apple-touch-icon.png', 'invite-card.png', 'share-card.png', 'fonts/anuphan-thai.woff2', 'fonts/anuphan-latin.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => /^(jobdate|job-planner)-/.test(k) && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const key = request.mode === 'navigate' ? './' : request;
  const net = fetch(request.url, { cache: 'no-cache' }).then(async res => {
    if (res.ok) { const copy = res.clone(); await (await caches.open(CACHE)).put(key, copy); }
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const hit = await caches.match(key);
    if (!hit) return net;
    return Promise.race([net.catch(() => hit), new Promise(r => setTimeout(r, 3000, hit))]);
  })());
});
