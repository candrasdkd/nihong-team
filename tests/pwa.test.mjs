// PWA: ikon yang sah, manifest lengkap, pemasangan, dan pembaruan yang tidak
// me-reload paksa saat admin sedang mengetik. Bagian "build" membaca dist/ (jalankan yarn build dulu).
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const url = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFile(url(path), "utf8");
const exists = (path) => access(url(path)).then(() => true, () => false);

/** Memuat modul util TypeScript; `instance` berbeda menghasilkan salinan modul terpisah (seperti tab lain). */
async function loadUtil(path, instance = 0) {
  const js = ts.transpileModule(await read(path), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import(`data:text/javascript,${encodeURIComponent(`${js}\n// instance ${instance}`)}`);
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function pngSize(path) {
  const bytes = await readFile(url(path));
  assert.deepEqual(bytes.subarray(0, 8), PNG_SIGNATURE, `${path} harus PNG asli, bukan format lain berekstensi .png`);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

test("ikon PWA adalah PNG asli dengan ukuran yang dinyatakan", async () => {
  const icons = {
    "pwa-192x192.png": 192,
    "pwa-512x512.png": 512,
    "pwa-maskable-512x512.png": 512,
    "apple-touch-icon.png": 180,
    "notification-badge.png": 96,
    "shortcuts/orders.png": 192,
    "shortcuts/booking.png": 192,
    "shortcuts/shopping-notes.png": 192,
    "shortcuts/cash.png": 192,
  };
  for (const [file, size] of Object.entries(icons)) {
    assert.deepEqual(await pngSize(`public/${file}`), [size, size], file);
  }
  const favicon = await readFile(url("public/favicon.ico"));
  assert.deepEqual([...favicon.subarray(0, 4)], [0, 0, 1, 0], "favicon.ico harus berformat ICO");
});

test("index.html hanya menunjuk ikon yang benar-benar ada", async () => {
  const html = await read("index.html");
  const links = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="\/([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.includes("favicon.ico") && links.includes("apple-touch-icon.png"), links.join(", "));
  for (const file of links) assert.equal(await exists(`public/${file}`), true, `public/${file} tidak ada`);
});

test("build: manifest berbahasa Indonesia, ikon maskable terpisah, pintasan ke halaman yang ada", async () => {
  const manifest = JSON.parse(await read("dist/manifest.webmanifest"));
  assert.equal(manifest.lang, "id");
  assert.equal(manifest.id, "/");
  assert.equal(manifest.display, "standalone");

  const purposes = manifest.icons.map((icon) => icon.purpose);
  assert.ok(purposes.includes("any") && purposes.includes("maskable"));
  assert.ok(
    purposes.every((purpose) => purpose === "any" || purpose === "maskable"),
    "satu file tidak boleh dipakai untuk any sekaligus maskable: badge ADMIN terpotong di ikon bulat",
  );
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "any"));

  const routes = await read("src/AdminApp.tsx");
  for (const shortcut of manifest.shortcuts) {
    assert.match(routes, new RegExp(`path: "${shortcut.url.slice(1)}"`), `rute ${shortcut.url} tidak ada`);
  }
  for (const image of [...manifest.icons, ...manifest.shortcuts.flatMap((shortcut) => shortcut.icons)]) {
    assert.equal(image.type, "image/png");
    assert.equal(await exists(`dist/${image.src}`), true, `dist/${image.src} tidak ada`);
  }
});

test("build: service worker menunggu aba-aba, tidak mengambil alih lalu me-reload sendiri", async () => {
  const config = await read("vite.config.ts");
  assert.match(config, /registerType: "prompt"/);
  assert.doesNotMatch(config, /skipWaiting: true/, "skipWaiting me-reload halaman saat admin mengisi form");

  const sw = await read("dist/sw.js");
  const calls = sw.match(/self\.skipWaiting\(\)/g) ?? [];
  assert.equal(calls.length, 1);
  assert.match(sw, /"SKIP_WAITING"===\w+\.data\.type&&self\.skipWaiting\(\)/, "skipWaiting hanya lewat pesan dari aplikasi");
});

test("build: service worker memuat handler notifikasi dan mem-precache gambar aplikasi", async () => {
  const sw = await read("dist/sw.js");
  assert.match(sw, /importScripts\("sw-notifications\.js",\s*"sw-legacy-takeover\.js"\)/);
  // File yang di-importScripts wajib ada di kedua keluaran; kalau hilang, service worker gagal terpasang.
  for (const dir of ["dist", "dist/client"]) {
    assert.match(await read(`${dir}/sw-notifications.js`), /notificationclick/, dir);
    assert.match(await read(`${dir}/sw-legacy-takeover.js`), /skipWaiting/, dir);
  }
  assert.match(sw, /url:"assets\/nihong-[\w-]+\.png"/, "logo harus tampil saat offline");
  assert.match(sw, /url:"favicon\.ico"/);
  assert.doesNotMatch(sw, /og\.png|pwa-512x512|pwa-maskable|apple-touch-icon|shortcuts\//, "aset pemasangan tidak perlu di-precache");
});

/** Menjalankan public/sw-legacy-takeover.js di service worker tiruan, lalu memicu install dan activate. */
async function runLegacyTakeover({ hasActiveWorker, markerExists, storageBroken = false }) {
  const marker = "nihong-sw-prompt-mode";
  const handlers = {};
  const cacheNames = new Set(markerExists ? [marker] : []);
  let skipWaitingCalls = 0;
  const failIfBroken = () => {
    if (storageBroken) throw new Error("Cache Storage tidak tersedia");
  };
  const self = {
    registration: { active: hasActiveWorker ? {} : null },
    addEventListener: (type, handler) => {
      handlers[type] = handler;
    },
    skipWaiting: async () => {
      skipWaitingCalls += 1;
    },
  };
  const caches = {
    has: async (name) => (failIfBroken(), cacheNames.has(name)),
    open: async (name) => (failIfBroken(), cacheNames.add(name)),
  };
  vm.runInNewContext(await read("public/sw-legacy-takeover.js"), { self, caches });
  for (const type of ["install", "activate"]) {
    let pending;
    handlers[type]({
      waitUntil: (promise) => {
        pending = promise;
      },
    });
    await pending;
  }
  return { skipWaitingCalls, markerExists: cacheNames.has(marker) };
}

test("service worker mode baru mengambil alih sendiri hanya sekali, saat menggantikan versi lama", async () => {
  // Perangkat yang masih memakai versi lama (autoUpdate): halamannya tidak pernah mengirim SKIP_WAITING.
  assert.deepEqual(await runLegacyTakeover({ hasActiveWorker: true, markerExists: false }), {
    skipWaitingCalls: 1,
    markerExists: true,
  });
  // Deploy berikutnya di perangkat yang sama: menunggu aba-aba dari UpdatePrompt.
  assert.deepEqual(await runLegacyTakeover({ hasActiveWorker: true, markerExists: true }), {
    skipWaitingCalls: 0,
    markerExists: true,
  });
  // Pemasangan pertama: tidak ada yang digantikan, penanda langsung dibuat.
  assert.deepEqual(await runLegacyTakeover({ hasActiveWorker: false, markerExists: false }), {
    skipWaitingCalls: 0,
    markerExists: true,
  });
  // Penanda tidak bisa dibaca: pemasangan tetap berhasil dan service worker menunggu seperti biasa.
  assert.deepEqual(await runLegacyTakeover({ hasActiveWorker: true, markerExists: false, storageBroken: true }), {
    skipWaitingCalls: 0,
    markerExists: false,
  });
});

test("pemeriksaan versi baru tidak boros dan berhenti saat offline atau di latar belakang", async () => {
  const { shouldCheckForUpdate, UPDATE_CHECK_INTERVAL_MS, UPDATE_CHECK_MIN_GAP_MS } = await loadUtil("src/utils/pwaUpdate.ts");
  assert.ok(UPDATE_CHECK_INTERVAL_MS >= 60_000, "jangan kembali ke polling tiap 20 detik");
  const base = { online: true, visible: true, lastCheckAt: 0, now: UPDATE_CHECK_MIN_GAP_MS };
  assert.equal(shouldCheckForUpdate(base), true);
  assert.equal(shouldCheckForUpdate({ ...base, online: false }), false);
  assert.equal(shouldCheckForUpdate({ ...base, visible: false }), false);
  assert.equal(shouldCheckForUpdate({ ...base, now: UPDATE_CHECK_MIN_GAP_MS - 1 }), false);
});

test("versi baru tidak diterapkan otomatis selama ada ketikan yang belum disimpan", async () => {
  const { canAutoApplyUpdate, isOtherTabLock } = await loadUtil("src/utils/pwaUpdate.ts");
  assert.equal(canAutoApplyUpdate({ hasUnsavedInput: false, otherTabHasUnsavedInput: false }), true);
  assert.equal(canAutoApplyUpdate({ hasUnsavedInput: true, otherTabHasUnsavedInput: false }), false);
  assert.equal(canAutoApplyUpdate({ hasUnsavedInput: false, otherTabHasUnsavedInput: true }), false);

  assert.equal(isOtherTabLock("nihong-unsaved-input:abc", "nihong-unsaved-input:xyz"), true);
  assert.equal(isOtherTabLock("nihong-unsaved-input:xyz", "nihong-unsaved-input:xyz"), false);
  assert.equal(isOtherTabLock("lock-lain", "nihong-unsaved-input:xyz"), false);
  assert.equal(isOtherTabLock(undefined, "nihong-unsaved-input:xyz"), false);

  const prompt = await read("src/components/layout/UpdatePrompt.tsx");
  assert.match(prompt, /canAutoApplyUpdate\(/);
  // Reload mengikuti pergantian service worker, bukan dipicu langsung oleh deteksi versi baru.
  assert.match(prompt, /addEventListener\("controllerchange", onControllerChange\)/);
  // VirtualKeyboard mengetik lewat dispatchEvent("input") (isTrusted false); ketikan itu tetap harus dihitung.
  assert.match(await read("src/components/PreOrder/VirtualKeyboard.tsx"), /dispatchEvent\(new Event\("input"/);
  assert.doesNotMatch(prompt, /\.isTrusted/, "ketikan dari keyboard virtual jangan diabaikan");
});

test("tab lain yang sedang mengetik terdeteksi lewat Web Locks", async (t) => {
  if (!globalThis.navigator?.locks) return t.skip("runtime ini tidak punya Web Locks");
  const tabA = await loadUtil("src/utils/pwaUpdate.ts", 1);
  const tabB = await loadUtil("src/utils/pwaUpdate.ts", 2);
  assert.equal(await tabA.otherTabHasUnsavedInput(), false);

  const release = tabB.holdUnsavedInputLock();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(await tabA.otherTabHasUnsavedInput(), true, "tab A melihat tab B sedang mengetik");
  assert.equal(await tabB.otherTabHasUnsavedInput(), false, "lock milik sendiri tidak dihitung");

  release();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(await tabA.otherTabHasUnsavedInput(), false);
});

test("kartu pasang: deteksi perangkat dan jeda setelah ditutup", async () => {
  const install = await loadUtil("src/utils/pwaInstall.ts");
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
  const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
  assert.equal(install.detectInstallPlatform(iphone, "iPhone", 5), "ios");
  assert.equal(install.detectInstallPlatform(android, "Linux armv81", 5), "android");
  assert.equal(install.detectInstallPlatform(android, "MacIntel", 5), "android", "user agent Android menang atas tebakan iPadOS");
  assert.equal(install.detectInstallPlatform(mac, "MacIntel", 5), "ios", "iPadOS mengaku sebagai Mac tetapi punya layar sentuh");
  assert.equal(install.detectInstallPlatform(mac, "MacIntel", 0), "other");

  const now = Date.UTC(2026, 11, 19);
  const until = install.installSnoozeUntil(now);
  assert.equal(install.isInstallSnoozed(until, now), true);
  assert.equal(install.isInstallSnoozed(until, now + (install.INSTALL_SNOOZE_DAYS - 1) * 86_400_000), true);
  assert.equal(install.isInstallSnoozed(until, now + (install.INSTALL_SNOOZE_DAYS + 1) * 86_400_000), false);
  assert.equal(install.isInstallSnoozed(null, now), false);
  assert.equal(install.isInstallSnoozed("bukan-angka", now), false);
});

test("event pasang ditangkap sejak aplikasi dimulai dan kartunya terbaca", async () => {
  // Chrome memancarkan beforeinstallprompt sebelum admin selesai login; harus ditangkap di main.tsx.
  assert.match(await read("src/main.tsx"), /captureInstallPrompt\(\);/);

  const card = await read("src/components/layout/InstallPrompt.tsx");
  assert.match(card, /useSyncExternalStore\(subscribeInstallPrompt, getInstallPrompt\)/);
  assert.doesNotMatch(card, /alert\(/, "petunjuk iOS ditampilkan di kartu, bukan lewat alert()");
  assert.doesNotMatch(card, /text-brand-navy\/\d/, "teks navy transparan di atas latar navy tidak terbaca");
  assert.match(card, /Tambah ke Layar Utama/);
  const buttons = card.match(/<button[\s\S]*?>/g) ?? [];
  assert.ok(buttons.length >= 3);
  for (const button of buttons) assert.match(button, /min-h-\[44px\]|h-11 w-11/, "tap target minimal 44px");
});

test("notifikasi memakai badge monokrom", async () => {
  assert.match(await read("src/services/notificationService.ts"), /badge: "\/notification-badge\.png"/);
});
