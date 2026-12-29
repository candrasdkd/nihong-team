// Saldo kas per dompet: rupiah dalam rupiah, yen dalam yen. Satu-satunya tempat saldo ditampilkan di halaman ini.
import { ArrowLeftRight, ChevronDown, Plus } from "lucide-react";
import { formatIDR } from "../../utils/format";
import { formatYenAmount, walletBalances, type YenBalance } from "../../utils/ledgerWallet";

const QUIET_BUTTON =
  "-mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-input px-2 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60";

export function LedgerWalletPanel({ totalSaldo, loading, yen, expanded, onToggleSummary, onOpening, onExchange }: {
  totalSaldo: number;
  loading: boolean;
  /** null = saldo yen belum selesai dihitung, jadi tombol dompet yen belum ditampilkan. */
  yen: YenBalance | null;
  expanded: boolean;
  onToggleSummary: () => void;
  onOpening: () => void;
  onExchange: () => void;
}) {
  const wallets = yen && yen.yenTransaksi > 0 ? walletBalances({ totalSaldo, ...yen }) : null;
  const amount = "mt-0.5 whitespace-nowrap text-xl font-bold tabular-nums tracking-tight sm:text-3xl";
  return (
    <section aria-label="Saldo kas" className="rounded-card bg-brand-navy px-4 pb-1.5 pt-2 text-white sm:px-6 sm:pt-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-200">Saldo kas</h2>
        {yen && (
          <button type="button" onClick={wallets ? onExchange : onOpening} className={QUIET_BUTTON}>
            {wallets ? <ArrowLeftRight className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
            {wallets ? "Tukar yen" : "Isi saldo yen"}
          </button>
        )}
      </div>
      {loading ? (
        <div className="pb-4 pt-1 sm:pb-5" aria-label="Memuat saldo"><div className="h-8 w-48 animate-pulse rounded-lg bg-white/15" /></div>
      ) : wallets ? (
        <dl className="flex flex-wrap justify-between gap-x-4 gap-y-3 pb-4 pt-1 sm:justify-start sm:gap-x-16 sm:pb-5">
          <div>
            <dt className="text-sm text-slate-300">Rupiah</dt>
            <dd className={`${amount} ${wallets.rupiah < 0 ? "text-rose-300" : ""}`}>{formatIDR(wallets.rupiah)}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-300">Yen</dt>
            <dd className={amount}>{formatYenAmount(wallets.yen)}</dd>
          </div>
        </dl>
      ) : (
        <p className={`${amount} pb-4 sm:pb-5 ${totalSaldo < 0 ? "text-rose-300" : ""}`}>{formatIDR(totalSaldo)}</p>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-white/15 pt-1.5">
        <p className="text-sm text-slate-300">
          {wallets ? <>Total senilai <span className="whitespace-nowrap font-semibold tabular-nums text-white">{formatIDR(totalSaldo)}</span></> : yen ? "Semua kas tercatat dalam rupiah" : null}
        </p>
        <button type="button" onClick={onToggleSummary} aria-expanded={expanded} aria-controls="ledger-summary" className={QUIET_BUTTON}>
          Ringkasan
          <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </div>
    </section>
  );
}
