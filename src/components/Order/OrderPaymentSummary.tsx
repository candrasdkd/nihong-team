import { CheckCircle2, CircleAlert, Wallet } from "lucide-react";
import type { ExtendedOrder } from "../../types";
import { formatCurrency, parseSafeDate } from "../../utils/format";
import { formatLongDateId } from "../../utils/date";
import { needsPriceCheck } from "../../utils/orderPricing";
import { getPaymentSummary } from "../../utils/payment";
import { StatusPill } from "./OrderBadges";
import { SectionIcon } from "./OrderFormFields";

interface OrderPaymentSummaryProps {
  order: ExtendedOrder;
  total: number;
  currency: string;
  /** Bentuk ringkas untuk baris daftar: hanya DP dan sisa. */
  compact?: boolean;
  compactAlign?: "left" | "right";
}

const paymentDate = (value?: string) =>
  !value ? "Tanggal belum dicatat" : parseSafeDate(value) ? formatLongDateId(value) : value;

/** Kartu tagihan satu pesanan: satu angka utama (sisa, atau total bila belum ada cicilan / sudah lunas), lalu catatan pembayarannya. */
export function OrderPaymentSummary({ order, total, currency, compact = false, compactAlign = "left" }: OrderPaymentSummaryProps) {
  const payment = getPaymentSummary(order, total);
  const noPrice = needsPriceCheck(order);
  const complete = order.status === "Selesai";

  if (compact) {
    if (payment.paid <= 0) return order.status === "DP Terbayar"
      ? <p className={`mt-1.5 max-w-[12rem] text-xs leading-5 text-amber-700 ${compactAlign === "right" ? "ml-auto" : "text-left"}`}>Nominal DP belum dicatat</p>
      : null;

    return (
      <dl className={`mt-1.5 grid w-max grid-cols-[auto_auto] items-baseline gap-x-3 gap-y-0.5 text-xs leading-5 tabular-nums ${compactAlign === "right" ? "ml-auto" : ""}`}>
        {payment.dp > 0 && (
          <>
            <dt className="whitespace-nowrap text-left text-slate-500">DP</dt>
            <dd className="whitespace-nowrap text-right font-medium text-brand-navy">{formatCurrency(payment.dp, currency)}</dd>
          </>
        )}
        {!complete && (
          <>
            <dt className="whitespace-nowrap text-left text-slate-500">Sisa</dt>
            <dd className="whitespace-nowrap text-right font-semibold text-slate-800">{formatCurrency(payment.remaining, currency)}</dd>
          </>
        )}
      </dl>
    );
  }

  const partlyPaid = !noPrice && !complete && payment.paid > 0;
  const settled = !noPrice && complete && payment.remaining === 0;
  const warning = !noPrice && complete && payment.remaining > 0
    ? "Pesanan ditandai lunas, tetapi nominal pembayarannya belum lengkap."
    : order.status === "DP Terbayar" && payment.dp === 0
      ? "Nominal DP belum diisi, jadi sisa tagihan belum bisa dihitung."
      : "";
  const records = [
    { label: "DP", icon: Wallet, tone: "sky", amount: payment.dp, date: order.dpTanggal, method: order.dpMetode, note: order.dpCatatan },
    { label: "Pelunasan", icon: CheckCircle2, tone: "emerald", amount: payment.settlement, date: order.pelunasanTanggal, method: order.pelunasanMetode, note: order.pelunasanCatatan },
  ] as const;
  const shownRecords = records.filter((record) => record.amount > 0 || record.date || record.method || record.note?.trim());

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

      {warning && (
        <p className="flex gap-2 border-b border-amber-100 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-800">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {warning}
        </p>
      )}
      {shownRecords.length > 0 && (
        <ul className="divide-y divide-slate-100 px-4">
          {shownRecords.map((record) => (
            <li key={record.label} className="flex items-start gap-3 py-3">
              <SectionIcon icon={record.icon} tone={record.tone} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3 text-sm font-semibold">
                  <span className="text-brand-navy">{record.label}</span>
                  <span className={`shrink-0 tabular-nums ${record.amount > 0 ? "text-brand-navy" : "text-amber-700"}`}>
                    {record.amount > 0 ? formatCurrency(record.amount, currency) : "Belum dicatat"}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-xs leading-5 text-slate-500">{paymentDate(record.date)}{record.method ? ` · ${record.method}` : ""}</p>
                {record.note?.trim() && <p className="whitespace-pre-wrap break-words text-xs leading-5 text-slate-500">{record.note.trim()}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
