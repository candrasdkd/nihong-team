// src/components/Schedule/ScheduleOrdersSummary.tsx
/**
 * Ringkasan pesanan satu keberangkatan: jumlah pesanan, total tagihan,
 * sudah dibayar, sisa, dan profit. Hanya untuk admin (bukan halaman share).
 */
import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, ReceiptText, RefreshCw } from "lucide-react";
import { fetchOrdersForSchedule } from "../../services/ordersFirebase";
import { summarizeScheduleOrders } from "../../utils/scheduleSummary";
import { formatCurrency } from "../../utils/format";
import type { OrderDoc } from "../../types";

const idr = (n: number) => formatCurrency(Math.round(n), "IDR");

function Stat({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "good" | "warn" }) {
  const color = tone === "good" ? "text-emerald-700" : tone === "warn" ? "text-amber-700" : "text-slate-900";
  return (
    <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2">
      <p className="text-[11px] font-semibold text-slate-500">{label}</p>
      <p className={`truncate text-sm font-extrabold tabular-nums ${color}`}>{value}</p>
    </div>
  );
}

export function ScheduleOrdersSummary({ scheduleId, convertedOrderIds }: { scheduleId: string; convertedOrderIds: string[] }) {
  const [orders, setOrders] = useState<OrderDoc[] | null>(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const idsKey = [...convertedOrderIds].sort().join(",");

  useEffect(() => {
    let active = true;
    setError("");
    fetchOrdersForSchedule(scheduleId, idsKey ? idsKey.split(",") : [])
      .then((rows) => active && setOrders(rows))
      .catch((err) => active && setError(err?.message || "Gagal memuat ringkasan pesanan."));
    return () => {
      active = false;
    };
  }, [scheduleId, idsKey, reloadKey]);

  const summary = useMemo(() => (orders ? summarizeScheduleOrders(orders) : null), [orders]);

  // Jadwal yang belum punya pesanan tidak perlu kotak ringkasan.
  if (summary && summary.count === 0) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:p-4"
      aria-label="Ringkasan pesanan keberangkatan"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ReceiptText size={16} className="text-brand-navy" />
          <h3 className="text-sm font-bold text-slate-800">Ringkasan pesanan trip ini</h3>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          aria-label="Muat ulang ringkasan"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-50 hover:text-slate-700"
        >
          <RefreshCw size={15} />
        </button>
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-rose-600">{error}</p>
      ) : !summary ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Total tagihan" value={idr(summary.total)} />
            <Stat label="Sudah dibayar" value={idr(summary.paid)} tone="good" />
            <Stat label="Belum dibayar" value={idr(summary.remaining)} tone={summary.remaining > 0 ? "warn" : "default"} />
            <Stat label="Profit" value={idr(summary.profit)} tone="good" />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {summary.count} pesanan · {summary.lunas} lunas · {summary.totalKg.toLocaleString("id-ID")} kg
            {summary.jpyCount > 0 && ` · ${summary.jpyCount} pesanan yen tidak dijumlahkan`}
          </p>
          {summary.needsPrice > 0 && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-700">
              <AlertCircle size={13} /> {summary.needsPrice} pesanan belum ada harga, belum masuk hitungan.
            </p>
          )}
        </>
      )}
    </motion.section>
  );
}
