import { useEffect, useState, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Download, Share, Smartphone, SquarePlus, X } from "lucide-react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import {
  INSTALL_SNOOZE_KEY,
  clearInstallPrompt,
  detectInstallPlatform,
  getInstallPrompt,
  installSnoozeUntil,
  isInstallSnoozed,
  subscribeInstallPrompt,
} from "../../utils/pwaInstall";

/** iOS tidak punya event pasang; kartu petunjuk ditampilkan setelah jeda singkat. */
const IOS_PROMPT_DELAY_MS = 3000;

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function readSnooze(): string | null {
  try {
    return localStorage.getItem(INSTALL_SNOOZE_KEY);
  } catch {
    return null;
  }
}

export function InstallPrompt() {
  const shouldReduceMotion = useReducedMotion();
  const deferredPrompt = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt);
  const [platform] = useState(() =>
    detectInstallPlatform(navigator.userAgent, navigator.platform, navigator.maxTouchPoints),
  );
  // Sudah terpasang (standalone) atau baru saja ditutup: jangan tawarkan lagi.
  const [hidden, setHidden] = useState(() => isStandalone() || isInstallSnoozed(readSnooze(), Date.now()));
  const [iosReady, setIosReady] = useState(false);

  useEffect(() => {
    if (platform !== "ios" || hidden) return;
    const timer = setTimeout(() => setIosReady(true), IOS_PROMPT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [platform, hidden]);

  const snooze = () => {
    try {
      localStorage.setItem(INSTALL_SNOOZE_KEY, installSnoozeUntil(Date.now()));
    } catch {
      // Penyimpanan diblokir (mode privat): kartu cukup ditutup untuk sesi ini.
    }
    setHidden(true);
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    clearInstallPrompt();
    if (outcome === "accepted") setHidden(true);
    else snooze();
  };

  const showAndroid = platform === "android" && deferredPrompt !== null;
  const showIOS = platform === "ios" && iosReady;
  const visible = !hidden && (showAndroid || showIOS);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={shouldReduceMotion ? { opacity: 0 } : { y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { y: 100, opacity: 0 }}
          role="dialog"
          aria-label="Pasang aplikasi"
          className="fixed bottom-20 left-4 right-4 z-[100] md:bottom-6 md:right-6 md:left-auto md:w-80"
        >
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-brand-navy p-4 text-white shadow-2xl">
            {/* Background Accent */}
            <div className="pointer-events-none absolute right-0 top-0 -mr-8 -mt-8 h-24 w-24 rounded-full bg-white/10 blur-2xl" />

            <button
              type="button"
              onClick={snooze}
              aria-label="Tutup"
              className="absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-xl text-white/70 transition-colors hover:text-white active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-start gap-3 pr-9">
              <div className="shrink-0 rounded-xl bg-white/15 p-3 shadow-inner">
                <Smartphone className="h-6 w-6 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold">Pasang Aplikasi NJ</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  Pasang di HP Anda untuk akses lebih cepat dan pengalaman terbaik!
                </p>
              </div>
            </div>

            {showIOS ? (
              <>
                <ol className="mt-3 space-y-2 rounded-xl bg-white/10 p-3 text-xs leading-relaxed text-slate-100">
                  <li className="flex items-start gap-2.5">
                    <Share className="mt-0.5 h-4 w-4 shrink-0 text-brand-orangeLight" />
                    {/* Letak tombol Bagikan berbeda antar versi iOS: di bilah bawah, atau di dalam menu bilah alamat. */}
                    <span>
                      Ketuk <b className="font-bold text-white">Bagikan</b> di bilah browser. Bila tidak terlihat, buka
                      dulu menu di bilah alamat.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <SquarePlus className="mt-0.5 h-4 w-4 shrink-0 text-brand-orangeLight" />
                    <span>
                      Pilih <b className="font-bold text-white">Tambah ke Layar Utama</b> (ketuk{" "}
                      <b className="font-bold text-white">Lihat Lainnya</b> bila belum terlihat), lalu ketuk{" "}
                      <b className="font-bold text-white">Tambah</b>.
                    </span>
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={snooze}
                  className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-white px-4 text-sm font-bold text-brand-navy transition-all hover:bg-white/90 active:scale-95"
                >
                  Mengerti
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleInstallClick}
                className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-brand-navy transition-all hover:bg-white/90 active:scale-95"
              >
                <Download className="h-4 w-4" />
                INSTALL SEKARANG
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
