import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { sites } from "./build/sites-vite-plugin";

export default defineConfig({
  resolve: {
    alias: [
      // Firestore 12 membawa re2js (±148 kB) hanya untuk Pipeline query, yang tidak dipakai.
      { find: /^re2js$/, replacement: fileURLToPath(new URL("./src/lib/shims/re2js.ts", import.meta.url)) },
    ],
  },
  plugins: [
    react(),
    VitePWA({
      // "prompt": versi baru menunggu sampai UpdatePrompt menerapkannya di saat yang aman.
      // Jangan kembali ke autoUpdate/skipWaiting: halaman di-reload paksa begitu ada deploy,
      // dan isi form yang sedang diketik admin hilang.
      registerType: "prompt",
      // Ikon manifest sudah tercakup globPatterns; tanpa ini ikon terdaftar dua kali.
      includeManifestIcons: false,
      workbox: {
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // Gambar yang diimpor kode (logo, cap invoice) ikut di-precache agar tampil saat offline.
        globPatterns: ["**/*.{js,css,html,png,ico}"],
        // Tidak perlu di-precache: aset pemasangan/crawler, skrip yang dimuat lewat importScripts,
        // dan salinan keluaran Sites (dist/client, dist/server).
        globIgnores: [
          "og.png",
          "pwa-512x512.png",
          "pwa-maskable-512x512.png",
          "apple-touch-icon.png",
          "shortcuts/**",
          "sw-notifications.js",
          "sw-legacy-takeover.js",
          "client/**",
          "server/**",
          "privacy.html",
        ],
        // Halaman statis publik (kebijakan privasi Play Store): jangan diganti index.html oleh SW.
        navigateFallbackDenylist: [/^\/privacy(\.html)?$/],
        // Ikut dimuat service worker (keduanya ada di public/): handler klik notifikasi, dan
        // peralihan satu kali dari mode autoUpdate lama.
        importScripts: ["sw-notifications.js", "sw-legacy-takeover.js"],
      },
      manifest: {
        id: "/",
        name: "Nihong Jastip Workspace",
        short_name: "Nihong",
        description: "Workspace operasional Nihong Jastip",
        lang: "id",
        dir: "ltr",
        categories: ["business", "productivity"],
        theme_color: "#071B33",
        background_color: "#F4F6F8",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          // Ikon maskable terpisah: logo dan badge ADMIN berada di zona aman, jadi tidak
          // terpotong saat Android memotong ikon menjadi lingkaran.
          { src: "pwa-maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        // Pintasan saat ikon aplikasi ditekan lama (Android) atau diklik kanan (desktop).
        shortcuts: [
          { name: "Pesanan", url: "/orders", icons: [{ src: "shortcuts/orders.png", sizes: "192x192", type: "image/png" }] },
          { name: "Booking", url: "/preorders", icons: [{ src: "shortcuts/booking.png", sizes: "192x192", type: "image/png" }] },
          { name: "Catatan Belanja", short_name: "Belanja", url: "/shopping-notes", icons: [{ src: "shortcuts/shopping-notes.png", sizes: "192x192", type: "image/png" }] },
          { name: "Kas", url: "/cash", icons: [{ src: "shortcuts/cash.png", sizes: "192x192", type: "image/png" }] },
        ],
      },
    }),
    sites(),
  ],
  build: {
    rollupOptions: {
      output: {
        /**
         * Library besar yang jarang berubah dipisah ke file sendiri. Saat aplikasi
         * di-update, HP cukup mengunduh ulang kode aplikasi yang berubah; file
         * library tetap dipakai dari cache. Firebase Messaging sengaja tidak
         * dimasukkan supaya tetap dimuat hanya saat dibutuhkan.
         */
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          // Auth dipisah: halaman publik (tanpa login) cukup memuat Firestore.
          if (/node_modules\/(@firebase\/auth|firebase\/auth)\//.test(id)) {
            return "vendor-firebase-auth";
          }
          if (/node_modules\/(@firebase\/(app|firestore|util|component|logger|webchannel-wrapper)|firebase|idb)\//.test(id)) {
            return "vendor-firebase";
          }
          if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|cookie|set-cookie-parser)\//.test(id)) {
            return "vendor-react";
          }
          if (/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) {
            return "vendor-motion";
          }
        },
      },
    },
  },
});
