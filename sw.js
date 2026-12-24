// Service worker SIAGU: cukup agar aplikasi bisa dipasang & halaman utama cepat dibuka.
// Data (Apps Script) TIDAK pernah di-cache di sini: hanya permintaan satu-alamat (same-origin).
const VERSI = 'siagu-v12';
// Pustaka dari CDN: wajib ada di cache supaya aplikasi bisa dibuka tanpa sinyal
const PUSTAKA = ['https://unpkg.com/lucide@1.61.0', 'https://cdn.jsdelivr.net/npm/alpinejs@3.17.5/dist/cdn.min.js'];
const INTI = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'badge-96.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSI).then(c => c.addAll(INTI.concat(PUSTAKA))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSI).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (PUSTAKA.includes(r.url)) { e.respondWith(caches.match(r.url).then(h => h || fetch(r))); return; }
  if (r.method !== 'GET' || u.origin !== location.origin) return;   // API Apps Script & lainnya: langsung ke jaringan
  if (r.headers.has('range') || u.pathname.endsWith('.mp4')) return; // video latar: jangan di-cache
  // Jaringan dulu (selalu versi terbaru). Jika gagal atau lebih dari 4 detik, pakai cache.
  const jaringan = fetch(r).then(async res => {
    if (res && res.ok) { const salinan = res.clone(); const c = await caches.open(VERSI); await c.put(r, salinan); }
    return res;
  });
  const simpanan = () => caches.match(r).then(h => h || (r.mode === 'navigate' ? caches.match('index.html') : undefined));
  e.waitUntil(jaringan.catch(() => {}));   // cache tetap diperbarui walau jawaban datang terlambat
  e.respondWith(new Promise(selesai => {
    const batas = setTimeout(() => simpanan().then(h => { if (h) selesai(h); }), 4000);
    jaringan.then(res => { clearTimeout(batas); selesai(res); })
      .catch(() => { clearTimeout(batas); simpanan().then(h => selesai(h || Response.error())); });
  }));
});

// ===== Notifikasi push (Firebase Cloud Messaging) =====
// Server mengirim pesan "data-only" {judul, isi, url, tag}; tampilannya diatur di sini.
self.addEventListener('push', e => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (_) { p = { data: { judul: 'SiaGU', isi: e.data ? e.data.text() : '' } }; }
  const d = p.data || {};
  const n = p.notification || {};
  const judul = d.judul || n.title || 'SiaGU';
  e.waitUntil(self.registration.showNotification(judul, {
    body: d.isi || n.body || '',
    icon: 'icon-192.png',
    badge: 'badge-96.png',
    tag: d.tag || 'siagu',
    renotify: true,
    data: { url: d.url || './' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const tujuan = new URL((e.notification.data && e.notification.data.url) || './', self.location.href).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(daftar => {
    for (const c of daftar) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow(tujuan);
  }));
});
