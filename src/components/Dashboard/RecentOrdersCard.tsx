// Pesanan terbaru dari semua periode, dengan avatar dan lencana status yang sama seperti daftar pesanan.
import { ChevronRight, ShoppingBag } from "lucide-react";
import type { OrderDoc } from "../../types";
import { formatCurrency } from "../../utils/format";
import { compute } from "../../utils/orderPricing";
import { Avatar, StatusPill } from "../Order/OrderBadges";
import { SectionIcon } from "../Order/OrderFormFields";
import { Card } from "../ui/Card";

export function RecentOrdersCard({ loading, error, orders, unitPrice, onSeeAll }: { loading: boolean; error: boolean; orders: OrderDoc[]; unitPrice: number; onSeeAll: () => void }) {
  return (
    <Card padding={false} className="overflow-hidden">
      <div className="flex items-center gap-2.5 py-2.5 pl-4 pr-2">
        <SectionIcon icon={ShoppingBag} tone="orange" />
        <h3 className="flex-1 text-sm font-semibold text-brand-navy">Pesanan terbaru</h3>
        <button type="button" onClick={onSeeAll} className="inline-flex min-h-11 items-center gap-1 rounded-input px-2 text-sm font-semibold text-brand-navyLight transition-colors hover:bg-brand-mist">
          Lihat semua <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {loading || error ? (
        <p role="status" className="border-t border-slate-100 px-4 py-10 text-center text-sm text-slate-500">{loading ? "Memuat pesanan terbaru..." : "Daftar pesanan belum tersedia."}</p>
      ) : orders.length === 0 ? (
        <p className="border-t border-slate-100 px-4 py-10 text-center text-sm text-slate-500">Belum ada pesanan</p>
      ) : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {orders.map((order) => {
            const d = compute(order, unitPrice);
            return (
              <li key={order.id} className="flex items-center gap-3 px-4 py-2.5">
                <Avatar name={order.namaPelanggan || ""} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{order.namaPelanggan || "Umum"}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{(order.namaBarang || "Belum ada nama barang").split("\n").filter(Boolean).join(", ")}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row-reverse sm:items-center sm:gap-4">
                  <span className="text-right text-sm font-semibold tabular-nums text-brand-navy sm:min-w-[104px]">{formatCurrency(d.totalPembayaran, d.currency)}</span>
                  <StatusPill status={String(order.status || "Belum Membayar")} size="sm" />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
