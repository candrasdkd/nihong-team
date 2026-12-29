// Sebaran status pesanan pada periode terpilih. Warnanya sama dengan lencana status di daftar pesanan.
import { motion } from "framer-motion";
import { PackageCheck } from "lucide-react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import type { OrderStatus } from "../../types";
import { Card } from "../ui/Card";
import { SectionIcon } from "../Order/OrderFormFields";

const STATUSES: { status: OrderStatus; label: string; bar: string; tile: string; text: string }[] = [
  { status: "Selesai", label: "Selesai", bar: "bg-[#0F9F6E]", tile: "bg-emerald-50", text: "text-emerald-800" },
  { status: "DP Terbayar", label: "DP terbayar", bar: "bg-[#2F6DA8]", tile: "bg-brand-mist", text: "text-brand-navyLight" },
  { status: "Belum Membayar", label: "Belum bayar", bar: "bg-[#D97706]", tile: "bg-amber-50", text: "text-amber-800" },
];

export function OrderStatusCard({ loading, ready, counts, total }: { loading: boolean; ready: boolean; counts: Record<OrderStatus, number>; total: number }) {
  const reduceMotion = useReducedMotion();
  const donePercent = total > 0 ? Math.round((counts["Selesai"] / total) * 100) : 0;
  return (
    <Card>
      <div className="flex items-center gap-2.5">
        <SectionIcon icon={PackageCheck} tone="emerald" />
        <h3 className="flex-1 text-sm font-semibold text-brand-navy">Status pesanan</h3>
        {ready && total > 0 && <span className="text-sm font-semibold tabular-nums text-emerald-700">{donePercent}% selesai</span>}
      </div>
      {!ready ? (
        <p role="status" className="py-6 text-center text-sm text-slate-500">{loading ? "Memuat status pesanan..." : "Status pesanan belum tersedia."}</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-slate-500">{total > 0 ? `${total} pesanan pada periode ini` : "Belum ada pesanan pada periode ini"}</p>
          <div aria-hidden className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-100">
            {STATUSES.filter(({ status }) => counts[status] > 0).map(({ status, bar }) => (
              <motion.div
                key={status}
                initial={reduceMotion ? false : { flexGrow: 0 }}
                animate={{ flexGrow: counts[status] }}
                transition={{ duration: 0.5 }}
                className={`h-full min-w-[6px] basis-0 ${bar}`}
              />
            ))}
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2">
            {STATUSES.map(({ status, label, tile, text, bar }) => (
              <div key={status} className={`flex flex-col-reverse justify-end rounded-xl px-3 py-2.5 ${tile}`}>
                <dt className={`mt-1 text-xs font-medium ${text}`}>{label}</dt>
                <dd className="flex items-center justify-between gap-1 text-2xl font-bold leading-none tracking-tight text-brand-navy">
                  {counts[status]}
                  <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${bar}`} />
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </Card>
  );
}
