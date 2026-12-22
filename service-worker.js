/**
 * Service worker "Belajar Pecahan": membuat aplikasi bisa dibuka tanpa internet.
 *
 * PENTING: setiap kali ada berkas aplikasi yang diubah, NAIKKAN angka versi di bawah
 * (misalnya v7 -> v8). Tanpa itu, HP siswa tetap memakai versi lama.
 */
const CACHE_PREFIX = 'pecahan-';
const CACHE_NAME = CACHE_PREFIX + 'v10';

// Semua berkas yang dibutuhkan siswa. Suara dan musik dibuat langsung oleh script.js dan suara.js, jadi tidak ada berkas audio.
const ASET_INTI = [
  'index.html',
  'style.css',
  'pwa.css',
  'latihan.css',
  'keterbacaan.css',
  'ulartangga.css',
  'suara.css',
  'huruf.js',
  'nilai.js',
  'suara.js',
  'pwa.js',
  'latihan.js',
  'aktivitas.js',
  'level.js',
  'ulartangga.js',
  'ut-turnamen.js',
  'soal-pecahan.json',
  'script.js',
  'awan.js',
  'firebase.js',
  'assets/firebase/firebase-app.js',
  'assets/firebase/firebase-auth.js',
  'assets/firebase/firebase-firestore.js',
  'assets/firebase/firebase-database.js',
  'manifest.json',
  'assets/fonts/fonts.css',
  'assets/fonts/fredoka.woff2',
  'assets/fonts/plus-jakarta-sans.woff2',
  'assets/fonts/fontawesome.css',
  'assets/fonts/fa-solid-900.woff2',
  'assets/fonts/fa-regular-400.woff2',
  'assets/fonts/fa-brands-400.woff2',
  'assets/fonts/fa-v4compatibility.woff2',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/elements/boy.png',
  'assets/elements/girl.png',
  'assets/mascot_owl.png',
  'assets/menu_boy.png',
  'assets/menu_girl.png',
  'assets/menu_school_bg.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // 'no-cache' = tanya server dulu, supaya versi baru tidak tercampur berkas lama.
    await cache.addAll(ASET_INTI.map((url) => new Request(url, { cache: 'no-cache' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Alamat github.io dipakai bersama proyek lain, jadi hapus cache milik aplikasi ini saja.
    const names = await caches.keys();
    await Promise.all(
      names.filter((n) => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME).map((n) => caches.delete(n))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Login dan nilai (Firebase) beda alamat; antrean offline-nya diurus SDK Firestore.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Video besar (16 MB): tidak disimpan, selalu lewat internet.
  if (url.pathname.includes('/assets/video/')) return;

  event.respondWith(cacheFirst(request, url));
});

async function cacheFirst(request, url) {
  const cache = await caches.open(CACHE_NAME);
  const isHome = request.mode === 'navigate' && url.href.split(/[?#]/)[0] === self.registration.scope;
  const cached = await cache.match(isHome ? 'index.html' : request, { ignoreSearch: true });
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.status === 200 && !(response.headers.get('Cache-Control') || '').includes('no-store')) {
      // Gagal menyimpan (mis. memori HP penuh) tidak boleh menggagalkan halaman.
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (err) {
    if (request.mode === 'navigate') {
      const home = await cache.match('index.html');
      if (home) return home;
    }
    throw err;
  }
}
