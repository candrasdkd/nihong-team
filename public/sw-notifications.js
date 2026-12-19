// Dimuat oleh service worker hasil build (workbox.importScripts di vite.config.ts).
// Tanpa handler ini, mengetuk notifikasi tidak melakukan apa-apa: aplikasi tidak terbuka.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => "focus" in client);
      if (open) return open.focus();
      return self.clients.openWindow("/");
    })(),
  );
});
