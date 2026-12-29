import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { type CapitalAdvance } from "../../services/capitalAdvanceFirebase";
import { formatIDR } from "../../utils/format";
import { formatLedgerDate, getReturnedAmount } from "../../utils/ledger";
import { capitalProgress, formatMoney, outstandingCapitalText } from "../../utils/ledgerWallet";
import { ChevronDown } from "lucide-react";

interface CapitalAdvanceTrackerProps {
  pending: CapitalAdvance[];
  loading: boolean;
  onMarkReturned: (adv: CapitalAdvance) => void;
}

/** Satu baris ringkas; rincian tiap modal baru terbuka saat ditekan. */
export function CapitalAdvanceTracker({
  pending,
  loading,
  onMarkReturned,
}: CapitalAdvanceTrackerProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  // Selama memuat pun tidak ditampilkan: kebanyakan waktu tidak ada modal, jadi panel kosong hanya berkedip.
  if (loading || pending.length === 0) return null;

  const outstanding = outstandingCapitalText(pending.map(item => capitalProgress(item, getReturnedAmount(item))), formatIDR);

  return (
    <section aria-label="Modal belanja belum kembali" className="overflow-hidden rounded-card border border-surface-border bg-surface-card">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-navy/40 sm:px-6"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <span className="text-slate-600">Modal belum kembali ({pending.length})</span>
          <span className="font-semibold tabular-nums text-amber-800">{outstanding}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`} aria-hidden />
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {pending.map((adv) => {
                const { mataUang, total, kembali, sisa } = capitalProgress(adv, getReturnedAmount(adv));
                const money = (n: number) => formatMoney(n, mataUang, formatIDR);
                return (
                  <li key={adv.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 sm:flex-nowrap sm:px-6">
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="line-clamp-2 break-words text-sm font-medium text-slate-900">{adv.keterangan || "Tanpa keterangan"}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatLedgerDate(adv.tanggalKeluar)}
                        {kembali > 0 && ` · kembali ${money(kembali)} dari ${money(total)}`}
                      </p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums text-slate-900">{money(sisa)}</span>
                    <button
                      type="button"
                      onClick={() => onMarkReturned(adv)}
                      className="-mr-2 ml-auto min-h-11 rounded-input px-2 text-sm font-semibold text-brand-navyLight transition-colors hover:bg-brand-mist focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/40 sm:ml-0"
                    >
                      Catat pengembalian
                    </button>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
