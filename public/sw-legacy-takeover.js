// Dimuat oleh service worker hasil build (workbox.importScripts di vite.config.ts).
//
// Peralihan satu kali dari mode lama (autoUpdate + skipWaiting). Halaman versi lama tidak
// pernah mengirim aba-aba SKIP_WAITING, jadi tanpa kode ini service worker baru tertahan
// sampai SEMUA tab/aplikasi ditutup (reload biasa tidak cukup) dan perangkat itu terus
// memakai versi lama. Maka service worker mode baru yang pertama kali terpasang di atas
// service worker lama mengambil alih sendiri, sekali; halaman lama lalu me-reload dirinya
// seperti pada setiap deploy sebelumnya.
//
// Penanda di Cache Storage menjaga agar ini hanya terjadi sekali per perangkat. Setelah
// penanda ada, service worker baru selalu menunggu aba-aba dari UpdatePrompt.
const PROMPT_MODE_MARKER = "nihong-sw-prompt-mode";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const replacesOlderWorker = Boolean(self.registration.active);
        if (replacesOlderWorker && !(await caches.has(PROMPT_MODE_MARKER))) {
          await self.skipWaiting();
        }
      } catch {
        // Gagal memeriksa penanda tidak boleh menggagalkan pemasangan: cukup menunggu seperti biasa.
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.open(PROMPT_MODE_MARKER).catch(() => {}));
});
