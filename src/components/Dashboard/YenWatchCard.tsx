import { useEffect } from "react";
import { motion } from "framer-motion";
import { RefreshCw, TrendingDown, AlertCircle, Clock3 } from "lucide-react";
import { useExchangeRate } from "../../hooks/useExchangeRate";
import { YEN_CHEAP_THRESHOLD, evaluateYenRate } from "../../utils/yenWatch";
import { formatLongDateId, todayStr } from "../../utils/date";
import { notificationService } from "../../services/notificationService";
import { FlagJP } from "../ui/Flags";

const ALERT_KEY = "jastip_yen_cheap_alert_day";
// Rentang skala indikator (Rupiah per 1 Yen)
const SCALE_MIN = YEN_CHEAP_THRESHOLD - 8;
const SCALE_MAX = YEN_CHEAP_THRESHOLD + 8;

function formatRateTime(date: Date) {
  const day = formatLongDateId(date);
  const time = date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  return `${day}, ${time}`;
}

const fmtRate = (n: number) =>
  n.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const toPct = (n: number) =>
  Math.min(100, Math.max(0, ((n - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100));

/**
 * Pantau Yen: menandai kapan kurs JPY→IDR cukup murah (≤ Rp 112 per 1 Yen)
 * untuk menukar Rupiah ke Yen. Verdict hanya ditampilkan bila kurs berasal dari
 * data penyedia (live atau cache), bukan nilai default saat offline.
 */
export function YenWatchCard() {
  const { rate, loading, error, updatedAt, refresh } = useExchangeRate();
  const hasRealRate = rate !== null && updatedAt !== null;
  const status = hasRealRate ? evaluateYenRate(rate) : null;

  // Notifikasi lokal sekali per hari saat yen murah (hanya jika izin notifikasi sudah diberikan).
  useEffect(() => {
    if (!status?.isCheap || rate === null) return;
    // Notifikasi "yen murah" hanya dikirim sekali per hari.
    const today = todayStr();
    if (localStorage.getItem(ALERT_KEY) === today) return;
    localStorage.setItem(ALERT_KEY, today);
    void notificationService.showLocalNotification("Yen lagi murah 🇯🇵", {
      body: `1 JPY = Rp ${fmtRate(rate)} (di bawah Rp ${YEN_CHEAP_THRESHOLD}). Waktunya tukar Rupiah ke Yen.`,
      tag: "yen-cheap",
    });
  }, [status?.isCheap, rate]);

  const cheap = status?.isCheap === true;
  const thresholdPct = toPct(YEN_CHEAP_THRESHOLD);
  const ratePct = hasRealRate ? toPct(rate) : null;

  return (
    <motion.section
      aria-label="Pantau kurs yen"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`relative overflow-hidden rounded-card border shadow-card ${
        cheap ? "border-emerald-300 bg-emerald-50" : "border-brand-navy/15 bg-surface-card"
      }`}
    >
      <div className={`absolute inset-y-0 left-0 w-1 ${cheap ? "bg-emerald-500" : "bg-brand-orange"}`} />

      <div className="grid gap-3 py-3 pl-4 pr-3 sm:pl-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] lg:items-center lg:gap-6">
        {/* Rate */}
        <div className="flex min-w-0 items-center gap-3">
          <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-[12px] ${cheap ? "bg-emerald-600 text-white" : "bg-brand-mist"}`}>
            {cheap ? <TrendingDown size={20} /> : <span className="scale-125"><FlagJP /></span>}
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-orange">
              Pantau Yen
            </p>
            <p className="text-2xl font-black leading-tight tracking-tight text-brand-navyDark">
              {loading && rate === null ? "…" : rate !== null ? `Rp ${fmtRate(rate)}` : "—"}
              <span className="ml-1.5 text-xs font-bold text-slate-400">/ 1 JPY</span>
            </p>
          </div>
        </div>

        {/* Gauge */}
        <div className="min-w-0 pt-5">
          <div className="relative h-2.5 rounded-full bg-slate-200">
            <div
              className="absolute inset-y-0 left-0 rounded-l-full bg-emerald-400/70"
              style={{ width: `${thresholdPct}%` }}
            />
            <div
              className="absolute -top-1 bottom-[-4px] w-0.5 bg-brand-navyDark/40"
              style={{ left: `${thresholdPct}%` }}
            />
            {ratePct !== null && (
              <motion.div
                initial={{ left: `${thresholdPct}%` }}
                animate={{ left: `${ratePct}%` }}
                transition={{ duration: 0.6 }}
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
              >
                <span
                  className={`mb-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-white shadow-xs ${
                    cheap ? "bg-emerald-600" : "bg-brand-orange"
                  }`}
                >
                  Sekarang
                </span>
                <div
                  className={`h-3.5 w-3.5 rounded-full border-[2.5px] border-white shadow ${
                    cheap ? "bg-emerald-600" : "bg-brand-orange"
                  }`}
                />
                <span className="h-4" aria-hidden="true" />
              </motion.div>
            )}
          </div>
          <div className="relative mt-1.5 h-3.5 text-[10px] font-bold text-slate-400">
            <span className="absolute left-0">Rp {SCALE_MIN}</span>
            <span
              className="absolute -translate-x-1/2 whitespace-nowrap text-emerald-700"
              style={{ left: `${thresholdPct}%` }}
            >
              Target ≤ Rp {YEN_CHEAP_THRESHOLD}
            </span>
            <span className="absolute right-0">Rp {SCALE_MAX}</span>
          </div>
        </div>

        {/* Verdict */}
        <div className="flex items-center justify-between gap-2 lg:justify-end">
          <div className="min-w-0 lg:text-right">
            {status ? (
              <p className={`text-sm font-extrabold ${cheap ? "text-emerald-700" : "text-brand-navyDark"}`}>
                {cheap ? "Murah — waktunya tukar Rupiah ke Yen" : `Belum murah · turun Rp ${fmtRate(status.gap)} lagi`}
              </p>
            ) : !loading && error ? (
              <p className="flex items-center gap-1 text-sm font-bold text-slate-500">
                <AlertCircle size={14} /> Kurs belum bisa dimuat
              </p>
            ) : (
              <p className="text-sm font-bold text-slate-400">Memuat kurs…</p>
            )}
            {updatedAt && (
              <p className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-slate-400 lg:justify-end">
                <Clock3 size={10} />
                Kurs per {formatRateTime(updatedAt)}
                {error ? " · data tersimpan" : ""}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            aria-label="Perbarui kurs yen"
            title="Perbarui kurs yen"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] border border-slate-200 bg-white text-slate-500 transition-colors hover:text-brand-navy disabled:opacity-50 sm:h-9 sm:w-9"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>
    </motion.section>
  );
}
