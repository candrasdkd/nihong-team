import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { RefreshCw } from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import {
  UPDATE_CHECK_INTERVAL_MS,
  canAutoApplyUpdate,
  holdUnsavedInputLock,
  otherTabHasUnsavedInput,
  shouldCheckForUpdate,
} from "../../utils/pwaUpdate";

/** Batas tunggu sampai service worker baru mengambil alih. */
const APPLY_TIMEOUT_MS = 10 * 1000;

/**
 * Pembaruan aplikasi (service worker).
 *
 * Versi baru diterapkan otomatis — tanpa perlu diklik — selama tidak ada ketikan
 * yang belum disimpan: saat aplikasi dibuka, saat versi baru terdeteksi, dan saat
 * pindah halaman. Menerapkan versi baru me-reload halaman, jadi kalau admin sedang
 * mengisi form, yang muncul hanya banner kecil dengan tombol "Perbarui".
 */
export default function UpdatePrompt() {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [applying, setApplying] = useState(false);
  const [deferred, setDeferred] = useState(false);
  const unsavedInputRef = useRef(false);
  const releaseLockRef = useRef<(() => void) | null>(null);
  const updatePendingRef = useRef(false);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, r) {
      if (r) setRegistration(r);
    },
    onRegisterError(error) {
      console.error("SW registration error", error);
    },
  });

  useEffect(() => {
    if (needRefresh) updatePendingRef.current = true;
  }, [needRefresh]);

  // Begitu service worker baru mengambil alih (dari tab ini atau tab lain), file versi
  // lama sudah dihapus dari cache, jadi halaman wajib dimuat ulang. vite-plugin-pwa
  // hanya melakukannya bila halaman sudah dikendalikan service worker sejak dibuka;
  // pada sesi pemasangan pertama halaman tertinggal di versi lama.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let controlled = Boolean(navigator.serviceWorker.controller);
    const onControllerChange = () => {
      if (controlled || updatePendingRef.current) window.location.reload();
      controlled = true;
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);

  // Cek versi baru: berkala, dan saat admin kembali ke aplikasi atau kembali online.
  useEffect(() => {
    if (!registration) return;
    let lastCheckAt = Date.now(); // browser sudah memeriksa saat registrasi
    const check = () => {
      const now = Date.now();
      const state = {
        online: navigator.onLine,
        visible: document.visibilityState === "visible",
        lastCheckAt,
        now,
      };
      if (!shouldCheckForUpdate(state)) return;
      lastCheckAt = now;
      registration.update().catch(() => {
        // Server tak terjangkau; dicoba lagi pada pemeriksaan berikutnya.
      });
    };
    const interval = window.setInterval(check, UPDATE_CHECK_INTERVAL_MS);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [registration]);

  // Ketikan di form mana pun menandai halaman ini "belum disimpan" sampai pindah halaman.
  // Event "input" buatan skrip ikut dihitung: VirtualKeyboard (mode tabel diputar)
  // mengisi input lewat dispatchEvent, bukan lewat keyboard perangkat.
  useEffect(() => {
    const markUnsaved = () => {
      if (unsavedInputRef.current) return;
      unsavedInputRef.current = true;
      releaseLockRef.current = holdUnsavedInputLock();
    };
    document.addEventListener("input", markUnsaved, true);
    return () => {
      document.removeEventListener("input", markUnsaved, true);
      releaseLockRef.current?.();
      releaseLockRef.current = null;
    };
  }, []);

  // Pindah halaman: form di halaman sebelumnya sudah ditinggalkan.
  useEffect(() => {
    unsavedInputRef.current = false;
    releaseLockRef.current?.();
    releaseLockRef.current = null;
  }, [location.pathname]);

  const applyUpdate = useCallback(() => {
    setDeferred(false);
    setApplying(true);
    // Service worker baru mengambil alih; halaman dimuat ulang lewat "controllerchange" di atas.
    void updateServiceWorker(true);
  }, [updateServiceWorker]);

  // Versi baru siap (atau admin pindah halaman): terapkan bila aman.
  useEffect(() => {
    if (!needRefresh || applying) return;
    let cancelled = false;
    void (async () => {
      const safe = canAutoApplyUpdate({
        hasUnsavedInput: unsavedInputRef.current,
        otherTabHasUnsavedInput: await otherTabHasUnsavedInput(),
      });
      if (cancelled) return;
      if (safe && !unsavedInputRef.current) applyUpdate();
      else setDeferred(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [needRefresh, applying, location.pathname, applyUpdate]);

  useEffect(() => {
    if (!applying) return;
    const timer = window.setTimeout(() => {
      // Tidak ada lagi yang menunggu: versi baru sudah aktif, tinggal memuat ulang.
      if (registration && !registration.waiting) {
        window.location.reload();
        return;
      }
      setApplying(false);
      setDeferred(true);
    }, APPLY_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [applying, registration]);

  return (
    <AnimatePresence>
      {applying ? (
        <motion.div
          key="applying"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[200] flex items-center justify-center bg-brand-navyDark/60 p-4 backdrop-blur-md"
        >
          <div className="flex w-full max-w-sm flex-col items-center rounded-2xl border border-surface-border bg-surface-card p-5 text-center shadow-2xl">
            <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-brand-mist">
              <RefreshCw size={26} className="animate-spin text-brand-navy" />
            </div>
            <h3 className="text-lg font-extrabold text-brand-navyDark">Memperbarui Aplikasi…</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
              Sedang menerapkan versi terbaru agar aplikasi selalu sinkron.
            </p>
          </div>
        </motion.div>
      ) : needRefresh && deferred ? (
        // Pembungkus yang tidak dianimasikan memegang posisi tengah; framer-motion
        // menimpa transform elemen yang dianimasikannya.
        <div key="deferred" className="pointer-events-none fixed inset-x-0 top-2 z-[150] flex justify-center px-3">
          <motion.div
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -16 }}
            role="status"
            aria-live="polite"
            className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-white/10 bg-brand-navyDark py-2 pl-3.5 pr-2 text-white shadow-2xl"
          >
            <RefreshCw size={18} className="shrink-0 text-brand-orangeLight" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold leading-tight">Versi baru tersedia</p>
              <p className="mt-0.5 text-xs leading-snug text-slate-300">
                Simpan dulu pekerjaan Anda, lalu perbarui.
              </p>
            </div>
            <button
              type="button"
              onClick={applyUpdate}
              className="min-h-[44px] shrink-0 rounded-xl bg-brand-orange px-4 text-sm font-bold text-white transition-all hover:bg-brand-orangeLight active:scale-95"
            >
              Perbarui
            </button>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
