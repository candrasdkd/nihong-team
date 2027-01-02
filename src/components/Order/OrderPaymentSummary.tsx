import { CheckCircle2 } from "lucide-react";
import type { ExtendedOrder } from "../../types";
import { formatCurrency } from "../../utils/format";
import { needsPriceCheck } from "../../utils/orderPricing";
import { getPaymentSummary } from "../../utils/payment";
import { StatusPill } from "./OrderBadges";

interface OrderPaymentSummaryProps {
  order: ExtendedOrder;
  total: number;
  currency: string;
  /** Bentuk ringkas untuk baris daftar: hanya sisa, bila sebagian sudah dibayar. */
  compact?: boolean;
  compactAlign?: "left" | "right";
}

/** Kartu tagihan satu pesanan: satu angka utama, yaitu total, atau sisa bila pesanan lama sudah mencatat DP. */
export function OrderPaymentSummary({ order, total, currency, compact = false, compactAlign = "left" }: OrderPaymentSummaryProps) {
  const payment = getPaymentSummary(order, total);
  const noPrice = needsPriceCheck(order);

  if (compact) {
    return payment.partial
      ? <p className={`mt-1.5 text-xs leading-5 tabular-nums text-slate-500 ${compactAlign === "right" ? "text-right" : ""}`}>Sisa <span className="font-semibold text-slate-800">{formatCurrency(payment.remaining, currency)}</span></p>
      : null;
  }

  const partlyPaid = !noPrice && payment.partial;
  const settled = !noPrice && order.status === "Selesai";

  return (
    <section aria-label="Pembayaran" className="overflow-hidden rounded-card border border-surface-border bg-white">
      <div className={`px-4 py-4 ${noPrice ? "bg-amber-50" : "bg-brand-navy"}`}>
        <div className="flex items-center justify-between gap-3">
          <p className={`text-sm ${noPrice ? "text-amber-800" : "text-slate-300"}`}>{partlyPaid ? "Sisa tagihan" : "Total tagihan"}</p>
          <StatusPill status={String(order.status)} />
        </div>
        {noPrice ? (
          <>
            <p className="mt-1 text-2xl font-bold tracking-tight text-amber-800">Belum ada harga</p>
            <p className="mt-1 text-sm text-amber-800">Tekan Edit untuk mengisi harga barang dan bagasi.</p>
          </>
        ) : (
          <p className="mt-1 break-words text-3xl font-bold tracking-tight tabular-nums text-white">
            {formatCurrency(partlyPaid ? payment.remaining : total, currency)}
          </p>
        )}
        {partlyPaid && (
          <>
            <div aria-hidden className="mt-3.5 h-2 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-brand-orange" style={{ width: `${payment.percent}%` }} />
            </div>
            <p className="mt-2 text-sm tabular-nums text-slate-300">
              Sudah dibayar {formatCurrency(payment.paid, currency)} dari {formatCurrency(total, currency)}
            </p>
          </>
        )}
        {settled && (
          <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-emerald-300">
            <CheckCircle2 className="h-4 w-4" aria-hidden /> Lunas
          </p>
        )}
      </div>
    </section>
  );
}
