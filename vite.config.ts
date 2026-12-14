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
      registerType: "autoUpdate",
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      includeAssets: ["favicon.ico", "apple-touch-icon.png", "mask-icon.svg"],
      manifest: {
        name: "Nihong Jastip Workspace",
        short_name: "Nihong",
        description: "Workspace operasional Nihong Jastip",
        theme_color: "#071B33",
        background_color: "#F4F6F8",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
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
