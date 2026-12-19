// src/utils/pwaUpdate.ts
// Aturan pembaruan PWA: seberapa sering memeriksa versi baru dan kapan versi baru
// boleh diterapkan. Menerapkan versi baru berarti me-reload halaman, jadi tidak
// boleh terjadi selagi ada ketikan yang belum disimpan. Tanpa impor lain supaya
// bisa diuji langsung.

/** Jeda pemeriksaan berkala selama aplikasi terbuka. */
export const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;
/** Jeda minimum antar pemeriksaan (fokus & visibilitychange sering datang berbarengan). */
export const UPDATE_CHECK_MIN_GAP_MS = 60 * 1000;

export function shouldCheckForUpdate(state: {
  online: boolean;
  visible: boolean;
  lastCheckAt: number;
  now: number;
}): boolean {
  // Saat offline atau di latar belakang, pemeriksaan hanya membuang baterai dan gagal.
  if (!state.online || !state.visible) return false;
  return state.now - state.lastCheckAt >= UPDATE_CHECK_MIN_GAP_MS;
}

/**
 * Versi baru diterapkan otomatis hanya bila tidak ada ketikan yang belum disimpan,
 * baik di tab ini maupun di tab lain (reload berlaku untuk semua tab sekaligus).
 */
export function canAutoApplyUpdate(state: {
  hasUnsavedInput: boolean;
  otherTabHasUnsavedInput: boolean;
}): boolean {
  return !state.hasUnsavedInput && !state.otherTabHasUnsavedInput;
}

// ---- Penanda "sedang mengetik" antar-tab (Web Locks) ----
// Setiap tab yang punya ketikan belum disimpan memegang lock bernama unik. Tab lain
// cukup melihat apakah ada lock berawalan sama. Lock lepas sendiri saat tab ditutup.

const UNSAVED_LOCK_PREFIX = "nihong-unsaved-input:";
const ownLockName = `${UNSAVED_LOCK_PREFIX}${Math.random().toString(36).slice(2)}`;

export function isOtherTabLock(lockName: string | undefined, ownName: string): boolean {
  return !!lockName && lockName.startsWith(UNSAVED_LOCK_PREFIX) && lockName !== ownName;
}

/** Menandai tab ini sedang punya ketikan belum disimpan. Mengembalikan fungsi pelepas. */
export function holdUnsavedInputLock(): () => void {
  if (typeof navigator === "undefined" || !navigator.locks) return () => {};
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  navigator.locks.request(ownLockName, () => held).catch(() => {});
  return release;
}

export async function otherTabHasUnsavedInput(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.locks) return false;
  try {
    const { held = [] } = await navigator.locks.query();
    return held.some((lock) => isOtherTabLock(lock.name, ownLockName));
  } catch {
    return false;
  }
}
