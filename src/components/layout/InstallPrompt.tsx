import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Smartphone, Download, X } from "lucide-react";


/** Event Chrome/Android saat PWA bisa dipasang (belum ada di tipe DOM bawaan). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}
export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isSafari, setIsSafari] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    // Cek Standalone (udah diinstall)
    if (
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone
    ) {
      setIsStandalone(true);
      return; // Jangan lanjut script
    }

    // Detect devices
    const getDeviceType = () => {
      const userAgent =
        navigator.userAgent || navigator.vendor || (window as Window & { opera?: string }).opera || "";
      const agentLower = userAgent.toLowerCase();

      const isMobile = /android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(agentLower);
      const isAndroid = /android/i.test(agentLower);
      const isIOS = /ipad|iphone|ipod/i.test(agentLower) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const isSafari = /safari/i.test(agentLower) && !/chrome|crios|fxios/i.test(agentLower);

      return { isMobile, isAndroid, isIOS, isSafari };
    };

    const { isMobile, isAndroid, isIOS, isSafari } = getDeviceType();

    if (!isMobile) {
      console.log("[InstallPrompt] Desktop detected, skipping prompt.");
      return;
    }

    setIsIOS(isIOS);
    setIsSafari(isSafari);

    // Listen for PWA install prompt (Mainly Android Chrome / Samsung Internet)
    const handleBeforeInstallPrompt = (e: Event) => {
      console.log("[InstallPrompt] Capture beforeinstallprompt event");
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);

      // On Android, show modal when native prompt is ready
      if (isAndroid) {
        setShowPrompt(true);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    // If iOS, show prompt after delay (no event exists)
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (isIOS) {
      timer = setTimeout(() => {
        setShowPrompt(true);
      }, 3000);
    }

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      if (timer) clearTimeout(timer);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      // Native install prompt tersedia (Android/Chrome Desktop)
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        console.log("User accepted the install prompt");
      }
      setDeferredPrompt(null);
      setShowPrompt(false);
    } else {
      // Fallback instruction
      if (isIOS) {
        alert(
          'Untuk install di iOS/iPad: Tap icon Share (Bagikan) 📤 di bawah/atas layar, lalu pilih "Add to Home Screen" (Tambahkan ke Layar Utama)',
        );
      } else if (isSafari) {
        alert(
          'Untuk install di Safari Mac: Buka menu File di menu bar atas, lalu pilih "Add to Dock"',
        );
      } else {
        alert(
          'Untuk install: Tap menu titik 3 ⋮ di pojok kanan atas browser, lalu pilih "Add to Home screen" / "Install app"',
        );
      }
      setShowPrompt(false);
    }
  };

  if (!showPrompt || isStandalone) return null;

  return (
    <AnimatePresence>
      {showPrompt && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          className="fixed bottom-20 left-4 right-4 z-[100] md:bottom-6 md:right-6 md:left-auto md:w-80"
        >
          <div className="bg-brand-navy dark:bg-brand-navyLight rounded-2xl p-4 shadow-2xl border border-brand-navyLight/24 text-white relative overflow-hidden group">
            {/* Background Accent */}
            <div className="absolute top-0 right-0 -mr-8 -mt-8 w-24 h-24 bg-white/10 rounded-full blur-2xl group-hover:bg-white/20 transition-all duration-500" />

            <div className="flex items-start gap-4">
              <div className="bg-white/20 p-3 rounded-xl shadow-inner">
                <Smartphone className="w-6 h-6 text-white" />
              </div>

              <div className="flex-1">
                <h3 className="font-bold text-sm">Pasang Aplikasi NJ</h3>
                <p className="text-[11px] text-brand-navy/10 mt-1 leading-relaxed">
                  Pasang di HP Anda untuk akses lebih cepat dan pengalaman
                  terbaik!
                </p>

                <div className="mt-4 flex items-center gap-2">
                  <button
                    onClick={handleInstallClick}
                    className="flex-1 bg-white text-brand-navy px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 hover:bg-white/90 active:scale-95 transition-all"
                  >
                    <Download className="w-3 h-3" />
                    INSTALL SEKARANG
                  </button>
                  <button
                    onClick={() => setShowPrompt(false)}
                    className="p-2 text-brand-navy/20 hover:text-white transition-colors"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
