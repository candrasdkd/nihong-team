import { useEffect, useRef, useState, type ElementType, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ChevronDown, FileText, MessageCircle, Pencil, Plane, Scale, ShoppingBag, StickyNote, Trash2, TrendingDown, TrendingUp, X } from "lucide-react";
import type { ExtendedOrder } from "../../types";
import { formatCurrency } from "../../utils/format";
import { formatLongDateId } from "../../utils/date";
import { formatOrderKg, formatOrderRoute, parseOrderItems, splitItemQuantity } from "../../utils/orders";
import { compute, needsPriceCheck } from "../../utils/orderPricing";
import { Avatar } from "./OrderBadges";
import { SectionIcon, type SectionTone } from "./OrderFormFields";
import { OrderPaymentSummary } from "./OrderPaymentSummary";

// ===== RINCIAN PESANAN =====
// Urutan isi: tagihan, barang, catatan dan foto. Rincian profit ditutup dulu karena hanya untuk admin.
// Ikon dan warna tiap bagian sama dengan form pesanan.

function DetailCard({ title, icon, tone, aside, children }: { title: string; icon: ElementType; tone: SectionTone; aside?: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-card border border-surface-border bg-white">
      <div className="flex items-center gap-2.5 px-4 pb-2 pt-3.5">
        <SectionIcon icon={icon} tone={tone} />
        <h3 className="flex-1 text-sm font-semibold text-brand-navy">{title}</h3>
        {aside && <span className="text-sm text-slate-500">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** Di layar kecil ikon di atas teks supaya tiga tombol muat tanpa terpotong. */
function DetailAction({ label, icon: Icon, onClick, className }: { label: string; icon: ElementType; onClick: () => void; className: string }) {
  return (
    <button type="button" onClick={onClick} className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-input text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy focus-visible:ring-offset-2 sm:min-h-11 sm:flex-row sm:gap-2 sm:text-sm ${className}`}>
      <Icon className="h-[18px] w-[18px]" aria-hidden /> {label}
    </button>
  );
}

export interface OrderDetailModalProps {
  order: ExtendedOrder;
  unitPrice: number;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onInvoice: () => void;
  onWhatsApp: () => void;
  onPreview: (src: string | string[]) => void;
}

export function OrderDetailModal({ order, unitPrice, onClose, onEdit, onDelete, onInvoice, onWhatsApp, onPreview }: OrderDetailModalProps) {
  const [showCost, setShowCost] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const d = compute(order, unitPrice);
  const noPrice = needsPriceCheck(order);
  const items = parseOrderItems(order.namaBarang).map(splitItemQuantity);
  const images = (Array.isArray(order.imageUrl) ? order.imageUrl : [order.imageUrl]).filter((src): src is string => Boolean(src));
  const money = (value: number) => formatCurrency(value, d.currency);
  const route = formatOrderRoute(order.pengiriman);
  const loss = d.totalKeuntungan < 0;
  const ProfitIcon = loss ? TrendingDown : TrendingUp;
  const costRows = [
    { label: "Barang", cost: d.baseJastip, price: d.jastipMarkup },
    { label: "Bagasi", cost: d.baseOngkir, price: d.ongkirMarkup },
  ];

  useEffect(() => { panelRef.current?.focus(); }, []);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-detail-title"
        tabIndex={-1}
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }}
        transition={{ duration: 0.2 }}
        className="relative flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-surface-base shadow-2xl outline-none sm:max-h-[88vh] sm:max-w-lg sm:rounded-card"
      >
        <header className="flex items-center gap-3 border-b border-surface-border bg-surface-card py-3 pl-4 pr-3 rounded-t-2xl sm:rounded-t-card">
          <Avatar name={order.namaPelanggan || ""} />
          <div className="min-w-0 flex-1">
            <h2 id="order-detail-title" className="line-clamp-2 break-words text-base font-bold leading-tight text-brand-navy sm:text-lg" title={order.namaPelanggan}>{order.namaPelanggan || "Tanpa nama"}</h2>
            <p className="mt-1 break-words text-xs text-slate-500 sm:text-sm">{formatLongDateId(order.tanggal)} · #{order.no}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-4">
          <OrderPaymentSummary order={order} total={d.totalPembayaran} currency={d.currency} />

          <DetailCard title="Barang" icon={ShoppingBag} tone="orange" aside={items.length > 1 ? `${items.length} jenis` : undefined}>
            <ul className="divide-y divide-slate-100 px-4 pb-1.5">
              {items.length === 0 && <li className="py-2.5 text-sm text-slate-500">Belum ada nama barang</li>}
              {items.map((item, index) => (
                <li key={index} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                  <span className="min-w-0 break-words leading-6 text-slate-800">{item.name}</span>
                  {item.quantity !== null && <span className="shrink-0 rounded-md bg-brand-cream px-2 text-xs font-semibold leading-6 tabular-nums text-orange-800">{item.quantity} pcs</span>}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-900">
              {route && <span className="flex items-center gap-2"><Plane className="h-4 w-4 text-sky-700" aria-hidden /> {route}</span>}
              <span className="flex items-center gap-2 tabular-nums"><Scale className="h-4 w-4 text-sky-700" aria-hidden /> {formatOrderKg(d.kg)}</span>
            </div>
          </DetailCard>

          {(order.catatan || images.length > 0) && (
            <DetailCard title={!order.catatan ? "Foto" : images.length > 0 ? "Catatan dan foto" : "Catatan"} icon={StickyNote} tone="navy">
              <div className="space-y-3 px-4 pb-4 pt-1">
                {order.catatan && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">{order.catatan}</p>}
                {images.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto">
                    {images.map((src, index) => (
                      <button key={index} type="button" onClick={() => onPreview(src)} aria-label={`Lihat foto ${index + 1}`} className="h-24 w-24 shrink-0 overflow-hidden rounded-input border border-surface-border bg-slate-50 transition-opacity hover:opacity-85">
                        <img src={src} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </DetailCard>
          )}

          {!noPrice && (
            <section className={`rounded-card border px-4 ${loss ? "border-rose-200 bg-rose-50" : "border-emerald-200 bg-emerald-50"}`}>
              <button
                type="button"
                aria-expanded={showCost}
                onClick={() => setShowCost((open) => !open)}
                className="flex min-h-14 w-full items-center gap-2.5 text-left"
              >
                <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white ${loss ? "text-rose-700" : "text-emerald-700"}`}><ProfitIcon className="h-[18px] w-[18px]" /></span>
                <span className="flex-1 text-sm font-semibold text-brand-navy">Profit</span>
                <span className={`text-base font-bold tabular-nums ${loss ? "text-rose-700" : "text-emerald-700"}`}>{money(d.totalKeuntungan)}</span>
                <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${showCost ? "rotate-180" : ""}`} />
              </button>
              {showCost && (
                <table className="mb-3 w-full text-right text-xs tabular-nums sm:text-sm">
                  <thead>
                    <tr className="text-slate-600">
                      <th scope="col"><span className="sr-only">Bagian</span></th>
                      <th scope="col" className="py-1.5 pl-2 font-medium">Modal</th>
                      <th scope="col" className="py-1.5 pl-2 font-medium">Harga tagih</th>
                      <th scope="col" className="py-1.5 pl-2 font-medium">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {costRows.map((row) => (
                      <tr key={row.label} className={`border-t text-slate-800 ${loss ? "border-rose-200" : "border-emerald-200"}`}>
                        <th scope="row" className="py-2 text-left font-normal text-slate-600">{row.label}</th>
                        <td className="whitespace-nowrap py-2 pl-2">{money(row.cost)}</td>
                        <td className="whitespace-nowrap py-2 pl-2">{money(row.price)}</td>
                        <td className="whitespace-nowrap py-2 pl-2 font-semibold">{money(row.price - row.cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
        </div>

        <footer className="flex gap-2 border-t border-surface-border bg-surface-card px-3 py-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:rounded-b-card sm:px-4">
          <button type="button" onClick={onDelete} aria-label="Hapus pesanan" title="Hapus pesanan" className="flex w-12 shrink-0 items-center justify-center rounded-input bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100 hover:text-rose-700">
            <Trash2 className="h-[18px] w-[18px]" aria-hidden />
          </button>
          <DetailAction label="WhatsApp" icon={MessageCircle} onClick={onWhatsApp} className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100" />
          <DetailAction label="Invoice" icon={FileText} onClick={onInvoice} className="bg-brand-mist text-brand-navy hover:bg-slate-200" />
          <DetailAction label="Edit" icon={Pencil} onClick={onEdit} className="bg-brand-navy text-white hover:bg-brand-navyLight" />
        </footer>
      </motion.div>
    </div>
  );
}
