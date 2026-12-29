import { useEffect } from "react";
import { motion } from "framer-motion";
import { RefreshCw, AlertCircle } from "lucide-react";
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
    <section
      aria-label="Pantau kurs yen"
      className={`flex h-full flex-col rounded-card border p-4 shadow-card transition-colors ${cheap ? "border-emerald-200 bg-emerald-50" : "border-surface-border bg-surface-card"}`}
    >
      <div className="flex items-center gap-2.5">
        <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${cheap ? "bg-white" : "bg-rose-50"}`}><FlagJP /></span>
        <h3 className="flex-1 text-sm font-semibold text-brand-navy">Pantau yen</h3>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          aria-label="Perbarui kurs yen"
          title="Perbarui kurs yen"
          className="-my-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-slate-500 transition-colors hover:bg-slate-100 hover:text-brand-navy disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden />
        </button>
      </div>

      <p className="mt-2.5 text-3xl font-bold leading-tight tracking-tight text-brand-navy">
        {loading && rate === null ? "..." : rate !== null ? `Rp ${fmtRate(rate)}` : "-"}
        <span className="ml-1.5 text-sm font-normal tracking-normal text-slate-500">per 1 yen</span>
      </p>
      {status ? (
        <p className={`mt-0.5 text-sm font-semibold ${cheap ? "text-emerald-700" : "text-slate-700"}`}>
          {cheap ? "Murah, waktunya tukar rupiah ke yen" : `Belum murah, turun Rp ${fmtRate(status.gap)} lagi`}
        </p>
      ) : !loading && error ? (
        <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-slate-600"><AlertCircle className="h-4 w-4" aria-hidden /> Kurs belum bisa dimuat</p>
      ) : (
        <p className="mt-0.5 text-sm text-slate-500">Memuat kurs...</p>
      )}

      {/* Hijau = kurs murah; titik = kurs sekarang. */}
      <div aria-hidden className="h-4 shrink-0" />
      <div aria-hidden className="relative mb-2 mt-auto h-2.5 rounded-full bg-slate-200">
        <div className="absolute inset-y-0 left-0 rounded-l-full bg-emerald-400" style={{ width: `${thresholdPct}%` }} />
        {ratePct !== null && (
          <motion.div
            initial={{ left: `${thresholdPct}%` }}
            animate={{ left: `${ratePct}%` }}
            transition={{ duration: 0.6 }}
            className={`absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow ${cheap ? "bg-emerald-600" : "bg-brand-orange"}`}
          />
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-x-3 text-xs">
        <span className="font-medium text-emerald-700">Murah mulai Rp {YEN_CHEAP_THRESHOLD}</span>
        {updatedAt && <span className="text-slate-500">{formatRateTime(updatedAt)}{error ? ", data tersimpan" : ""}</span>}
      </div>
    </section>
  );
}
