// Isi kas dipisah per dompet: rupiah dalam rupiah, yen dalam yen.
import { ArrowLeftRight } from "lucide-react";
import { Button } from "../ui/Button";
import { FlagID, FlagJP } from "../ui/Flags";
import { formatIDR } from "../../utils/format";
import { formatYenAmount, formatYenRate, walletBalances, type YenBalance } from "../../utils/ledgerWallet";

export function LedgerWalletPanel({ summary, todayRate, onOpening, onExchange }: {
  summary: { totalSaldo: number } & YenBalance;
  /** Kurs penyedia hari ini; null jika belum termuat (jangan pakai kurs tebakan). */
  todayRate: number | null;
  onOpening: () => void;
  onExchange: () => void;
}) {
  const { rupiah, yen, yenNilai, kursRata } = walletBalances(summary);
  const opened = summary.yenTransaksi > 0;
  return (
    <section aria-label="Dompet kas" className="rounded-card border border-surface-border bg-surface-card p-4 shadow-card">
      <div className={`mb-3 flex items-center justify-between gap-3 ${opened ? "min-h-11" : ""}`}>
        <h2 className="text-sm font-bold text-slate-800">Dompet</h2>
        {opened && (
          <Button variant="outline" onClick={onExchange} className="min-h-11">
            <ArrowLeftRight className="h-4 w-4 text-brand-navyLight" />
            <span>Tukar Yen</span>
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 divide-y divide-surface-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <div className="pb-3 sm:pb-0 sm:pr-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><FlagID /> Rupiah</div>
          <p className={`mt-1 text-xl font-extrabold tabular-nums ${rupiah < 0 ? "text-rose-700" : "text-slate-900"}`}>{formatIDR(rupiah)}</p>
          <p className="mt-0.5 text-xs text-slate-500">{opened ? "Cocokkan dengan bank setelah untung bulanan dicatat" : "Seluruh kas masih tercatat sebagai rupiah"}</p>
        </div>
        <div className="pt-3 sm:pl-4 sm:pt-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><FlagJP /> Yen</div>
          {opened ? (
            <>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-slate-900">{formatYenAmount(yen)}</p>
              {kursRata !== null && <p className="mt-0.5 text-xs text-slate-500">Tercatat {formatIDR(yenNilai)} (kurs {formatYenRate(kursRata)})</p>}
              {todayRate !== null && yen > 0 && <p className="mt-0.5 text-xs text-slate-500">Kurs hari ini {formatYenRate(todayRate)}: {formatIDR(yen * todayRate)}</p>}
            </>
          ) : (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-600">Belum diisi</p>
              <Button variant="secondary" onClick={onOpening} className="min-h-11">Isi saldo awal</Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
