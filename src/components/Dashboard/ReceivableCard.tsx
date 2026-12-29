// Pesanan yang belum lunas dari semua periode. Kuning, sama dengan lencana "Belum Bayar" di daftar pesanan.
import { ChevronRight, CircleCheck, HandCoins } from "lucide-react";
import { dashboardMoney, type summarizeActiveOrders } from "../../utils/dashboard";

const SHELL = "w-full rounded-card border p-4 text-left shadow-card";

export function ReceivableCard({ loading, ready, summary, onOpen }: {
  loading: boolean;
  ready: boolean;
  summary: ReturnType<typeof summarizeActiveOrders>;
  onOpen: () => void;
}) {
  if (!ready) {
    return (
      <div role="status" className={`${SHELL} border-amber-200 bg-amber-50`}>
        <p className="text-sm font-semibold text-brand-navy">Perlu ditagih</p>
        {loading
          ? <><span className="sr-only">Memuat pesanan yang belum lunas</span><div className="mt-3 h-9 w-40 animate-pulse rounded-lg bg-amber-200/60" /></>
          : <p className="mt-2 text-sm text-amber-900">Data belum tersedia.</p>}
      </div>
    );
  }
  if (summary.count === 0) {
    return (
      <div className={`${SHELL} flex items-center gap-3 border-emerald-200 bg-emerald-50`}>
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700"><CircleCheck className="h-5 w-5" /></span>
        <div>
          <p className="text-sm font-semibold text-brand-navy">Semua pesanan lunas</p>
          <p className="text-sm text-emerald-800">Tidak ada yang perlu ditagih.</p>
        </div>
      </div>
    );
  }
  const unpaid = dashboardMoney(summary.idr, summary.jpy, summary.hasIdr, summary.hasJpy);
  return (
    <button type="button" onClick={onOpen} className={`${SHELL} group flex flex-col items-stretch border-amber-200 bg-amber-50 transition-colors hover:border-amber-300 hover:bg-amber-100/70`}>
      <span className="flex items-center gap-2.5">
        <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-amber-600"><HandCoins className="h-[18px] w-[18px]" /></span>
        <span className="flex-1 text-sm font-semibold text-brand-navy">Perlu ditagih</span>
        <ChevronRight aria-hidden className="h-4 w-4 text-amber-700 transition-transform group-hover:translate-x-0.5" />
      </span>
      <span className="mt-3 flex items-baseline gap-2">
        <span className="text-3xl font-bold leading-none tracking-tight text-brand-navy">{summary.count}</span>
        <span className="text-sm text-slate-700">pesanan belum lunas</span>
      </span>
      {(summary.hasIdr || summary.hasJpy) && (
        <span className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 border-t border-amber-200 pt-3 text-sm">
          <span className="text-amber-900">Belum dibayar sama sekali</span>
          <span className="font-semibold tabular-nums text-brand-navy">
            <span className="block whitespace-nowrap">{unpaid.value}</span>
            {unpaid.sub && <span className="block whitespace-nowrap">{unpaid.sub}</span>}
          </span>
        </span>
      )}
    </button>
  );
}
