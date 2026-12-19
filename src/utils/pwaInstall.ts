// src/utils/pwaInstall.ts
// Pemasangan PWA: menangkap event pasang dari browser dan aturan kapan kartu
// "Pasang Aplikasi" boleh tampil. Tanpa impor lain supaya bisa diuji langsung.

/** Event Chrome/Android saat PWA bisa dipasang (belum ada di tipe DOM bawaan). */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type InstallPlatform = "ios" | "android" | "other";

/** Kartu pasang hanya untuk ponsel/tablet; desktop memakai tombol pasang bawaan browser. */
export function detectInstallPlatform(
  userAgent: string,
  platform: string,
  maxTouchPoints: number,
): InstallPlatform {
  const ua = userAgent.toLowerCase();
  if (/android/.test(ua)) return "android";
  // iPadOS mengaku sebagai Mac; bedanya hanya layar sentuh.
  if (/ipad|iphone|ipod/.test(ua) || (platform === "MacIntel" && maxTouchPoints > 1)) return "ios";
  return "other";
}

export const INSTALL_SNOOZE_KEY = "nihong_install_prompt_snoozed_until";
/** Setelah ditutup, kartu tidak muncul lagi selama ini (dulu muncul di setiap kunjungan). */
export const INSTALL_SNOOZE_DAYS = 14;

export function installSnoozeUntil(now: number): string {
  return String(now + INSTALL_SNOOZE_DAYS * 24 * 60 * 60 * 1000);
}

export function isInstallSnoozed(stored: string | null, now: number): boolean {
  const until = Number(stored);
  return stored !== null && Number.isFinite(until) && until > now;
}

// ---- Tangkapan event pasang ----
// Chrome memancarkan `beforeinstallprompt` satu kali, tak lama setelah halaman dimuat.
// Kartu pasang baru terpasang setelah admin login, jadi event itu harus disimpan
// sejak awal (main.tsx) — kalau tidak, kartu di Android tidak pernah muncul.

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setDeferredPrompt(next: BeforeInstallPromptEvent | null) {
  deferredPrompt = next;
  listeners.forEach((listener) => listener());
}

/** Dipanggil sekali saat aplikasi dimulai. */
export function captureInstallPrompt() {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Tahan prompt bawaan browser; pemasangan ditawarkan lewat kartu InstallPrompt.
    event.preventDefault();
    setDeferredPrompt(event as BeforeInstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => setDeferredPrompt(null));
}

export function getInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredPrompt;
}

/** Event pasang hanya bisa dipakai sekali; buang setelah `prompt()` dipanggil. */
export function clearInstallPrompt() {
  setDeferredPrompt(null);
}

export function subscribeInstallPrompt(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
