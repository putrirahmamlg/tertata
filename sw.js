// Service worker: aplikasi tetap bisa dibuka tanpa internet.
const CACHE = 'tertata-v46';
const ASSETS = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
  'js/app.js', 'js/config.js', 'js/store.js', 'js/ui.js', 'js/themes.js', 'js/calc.js', 'js/charts.js', 'js/ocr.js',
  'js/views/home.js', 'js/views/finance.js', 'js/views/scan.js', 'js/views/settings.js', 'js/views/account.js', 'js/views/onboarding.js', 'js/views/soon.js', 'js/views/ibadah.js', 'js/ibadah.js', 'js/planner.js', 'js/views/planner.js', 'js/views/canvas.js', 'js/views/diary.js', 'js/views/journal.js', 'stickers/bunga.svg', 'stickers/hati.svg', 'stickers/bintang.svg', 'stickers/kilau.svg', 'stickers/washi-rose.svg', 'stickers/washi-sage.svg', 'stickers/washi-butter.svg', 'js/reminders.js', 'js/views/reminders.js', 'js/recurring.js', 'js/share-recap.js', 'js/quran.js', 'js/views/quran.js', 'js/voice.js', 'js/paywall.js', 'js/documents.js', 'js/reset.js', 'js/kabar-tema.js', 'js/popup.js', 'css/popup.css', 'js/views/documents.js', 'js/vendor/supabase-2.120.1.js'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.endsWith('supabase.co') || (u.origin === location.origin && u.pathname.startsWith('/sb/'))) return;
  // gambar tampilan kertas: besar dan jarang berubah, jadi cukup diunduh sekali
  if (u.origin === location.origin && u.pathname.includes('/icons/kertas/')) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return res; })));
    return;
  }
  // file aplikasi: network-first (supaya update cepat), fallback cache
  if (u.origin === location.origin) {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
    return;
  }
  // font, OCR, library: cache-first
  if (/fonts\.(googleapis|gstatic)|jsdelivr|esm\.sh|tessdata|unpkg|aladhan/.test(u.hostname + u.pathname)) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return res; })));
  }
});

// ketuk notifikasi pengingat → buka Tertata di halaman terkait
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = e.notification.data?.url || './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => { const w = ws[0]; if (w) { w.focus(); return w.navigate ? w.navigate(url).catch(() => {}) : null; } return clients.openWindow(url); }));
});
