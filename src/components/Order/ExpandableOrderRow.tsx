import { useMemo, useState } from "react";
import { formatCurrency, CurrencyCode } from "../../utils/format";
import { PriceDisplay } from "../ui/PriceDisplay";
import { FlagID, FlagJP } from "../ui/Flags";
import { formatLongDateId } from "../../utils/date";
import { compute, needsPriceCheck } from "../../utils/orderPricing";
import { motion } from "framer-motion";
import {
  Maximize2,
  FileText,
  ChevronDown,
  Trash2,
  Pencil,
  Scale,
  DollarSign,
  ClipboardList,
} from "lucide-react";
import { OrderPaymentSummary } from "./OrderPaymentSummary";
import { NeedsPriceBadge, AutoPriceBadge, StatusPill, Avatar } from "./OrderBadges";
import type { ExtendedOrder } from "../../types";

// ===== ROW COMPONENTS (DESKTOP) =====

interface ExpandableOrderRowProps {
  order: ExtendedOrder;
  unitPrice: number;
  isExpanded: boolean;
  isSelected: boolean;
  onToggleExpand: () => void;
  onToggleSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onInvoice: () => void;
  onPreview: (src: string | string[]) => void;
  onShowDetail: () => void;
}

export function ExpandableOrderRow({
  order,
  unitPrice,
  isExpanded,
  isSelected,
  onToggleExpand,
  onToggleSelect,
  onEdit,
  onDelete,
  onInvoice,
  onPreview,
  onShowDetail,
}: ExpandableOrderRowProps) {
  const d = compute(order, unitPrice);
  const [expandedItems, setExpandedItems] = useState(false);

  const itemsList = useMemo(() => {
    return (order.namaBarang || "")
      .split("\n")
      .map((s: string) => s.trim())
      .filter(Boolean);
  }, [order.namaBarang]);

  return (
    <>
      <tr
        onClick={onShowDetail}
        className={`group transition-all duration-200 border-l-4 cursor-pointer ${
          isSelected 
            ? "bg-blue-50/30 border-l-blue-500" 
            : "hover:bg-slate-50 border-l-transparent"
        }`}
      >
        <td
          className={`w-12 px-4 py-4 text-center align-middle transition-colors ${
            isSelected
              ? "bg-blue-50/50"
              : "bg-surface-card group-hover:bg-slate-50"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <label className="flex cursor-pointer items-center justify-center">
            <span className="sr-only">Pilih pesanan {order.namaPelanggan}</span>
            <input
              type="checkbox"
              checked={isSelected}
              onChange={onToggleSelect}
              className="h-4 w-4 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
          </label>
        </td>
        
        {/* Kolom Pelanggan */}
        <td
          className={`min-w-[164px] px-4 py-4 align-middle transition-colors ${
            isSelected ? "bg-blue-50/50" : "bg-surface-card group-hover:bg-slate-50"
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={order.namaPelanggan || ""} />
            {/* Tabel memakai layout otomatis, jadi tanpa batas lebar sel ikut melebar dan truncate tidak pernah aktif. */}
            <div className="min-w-0 max-w-[160px] lg:max-w-[200px]">
              <div className="truncate font-extrabold text-slate-800 text-sm" title={order.namaPelanggan}>
                {order.namaPelanggan}
              </div>
              <div className="mt-0.5 truncate font-mono text-[9px] font-extrabold uppercase tracking-wider text-slate-400" title={order.no ? `#${order.no}` : undefined}>
                #{order.no}
              </div>
            </div>
          </div>
        </td>
        
        {/* Kolom Detail Barang */}
        <td className="min-w-[240px] px-4 py-4 align-middle">
          {itemsList.length <= 1 ? (
            <div
              className="text-slate-700 font-bold text-sm line-clamp-2 max-w-[280px] leading-snug"
              title={order.namaBarang}
            >
              {order.namaBarang}
            </div>
          ) : (
            <div className="space-y-1 max-w-[320px]">
              {expandedItems ? (
                <>
                  <div className="space-y-1 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                    {itemsList.map((item: string, idx: number) => (
                      <p key={idx} className="text-slate-800 font-semibold text-xs leading-snug">
                        • {item}
                      </p>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedItems(false);
                    }}
                    className="inline-flex items-center pt-0.5 text-[10px] font-bold text-slate-400 transition-colors hover:text-slate-600"
                  >
                    Ciutkan
                  </button>
                </>
              ) : (
                <>
                  <div
                    className="text-slate-700 font-bold text-sm truncate"
                    title={itemsList[0]}
                  >
                    • {itemsList[0]}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedItems(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-blue-600 transition-colors hover:bg-blue-100 hover:text-blue-700"
                  >
                    + {itemsList.length - 1} item lainnya…
                  </button>
                </>
              )}
            </div>
          )}
          <div className="text-[10px] text-slate-400 font-semibold mt-1 flex items-center gap-2 whitespace-nowrap">
            <span>{formatLongDateId(order.tanggal)}</span>
            <span className="text-slate-300">&bull;</span>
            <span className="font-extrabold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded text-[10px]">{d.kg} Kg</span>
          </div>
        </td>
        
        {/* Status */}
        <td className="min-w-[132px] px-4 py-4 align-middle whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
          <StatusPill status={String(order.status)} />
        </td>
        
        {/* Tagihan */}
        <td className="min-w-[156px] px-4 py-4 text-right text-sm whitespace-nowrap">
          {needsPriceCheck(order) ? (
            <NeedsPriceBadge />
          ) : (
            <>
              <PriceDisplay amount={d.totalPembayaran} currency={d.currency as CurrencyCode} showCurrency size="sm" />
              <OrderPaymentSummary order={order} total={d.totalPembayaran} currency={d.currency} compact compactAlign="right" />
              {order.pricing?.otomatis && <div><AutoPriceBadge /></div>}
            </>
          )}
        </td>
        
        {/* Profit */}
        <td className="min-w-[132px] px-4 py-4 text-right text-sm font-black text-emerald-600 whitespace-nowrap">
          <div className="flex items-center justify-end gap-1.5">
            {d.currency === "JPY" ? <FlagJP /> : <FlagID />}
            <span>{formatCurrency(d.totalKeuntungan, d.currency)}</span>
          </div>
        </td>
        
        {/* Foto Thumbnail */}
        <td className="min-w-[68px] px-4 py-4 text-center align-middle" onClick={(e) => e.stopPropagation()}>
          {order.imageUrl && (!Array.isArray(order.imageUrl) || order.imageUrl.length > 0) ? (
            <button
              onClick={() => onPreview(order.imageUrl!)}
              className="group/img relative inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 align-middle shadow-sm transition-colors hover:border-blue-500/50"
              aria-label={`Lihat foto pesanan ${order.namaPelanggan}`}
            >
              <img
                src={Array.isArray(order.imageUrl) ? order.imageUrl[0] : order.imageUrl}
                className="w-full h-full object-cover group-hover/img:scale-115 transition-transform duration-350"
                alt=""
              />
              <div className="absolute inset-0 bg-black/30 opacity-0 group-hover/img:opacity-100 flex items-center justify-center transition-opacity duration-200">
                <Maximize2 size={10} className="text-white stroke-[2.5]" />
                {Array.isArray(order.imageUrl) && order.imageUrl.length > 1 && (
                  <span className="absolute bottom-0 right-0 bg-black/70 text-white text-[7px] px-1 rounded-tl-md font-extrabold leading-none py-0.5">
                    +{order.imageUrl.length - 1}
                  </span>
                )}
              </div>
            </button>
          ) : (
            <span className="text-xs font-extrabold text-slate-300">-</span>
          )}
        </td>
        
        {/* Aksi */}
        <td className="min-w-[172px] px-4 py-4 text-center align-middle whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-center gap-1 transition-all duration-200">
            <button
              onClick={onInvoice}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-brand-mist hover:text-brand-navy"
              title="Buat Invoice"
              aria-label={`Buat invoice ${order.namaPelanggan}`}
            >
              <FileText size={14} className="stroke-[2.5]" />
            </button>
            <button
              onClick={onEdit}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-600"
              title="Edit"
              aria-label={`Edit pesanan ${order.namaPelanggan}`}
            >
              <Pencil size={14} className="stroke-[2.5]" />
            </button>
            <button
              onClick={onDelete}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
              title="Hapus"
              aria-label={`Hapus pesanan ${order.namaPelanggan}`}
            >
              <Trash2 size={14} className="stroke-[2.5]" />
            </button>
            <button
              onClick={onToggleExpand}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition-all duration-200 hover:bg-slate-100 hover:text-slate-700 ${
                isExpanded ? "rotate-180 text-slate-700 bg-slate-100" : ""
              }`}
              title="Detail Manifest"
              aria-label={`${isExpanded ? "Tutup" : "Buka"} detail manifest ${order.namaPelanggan}`}
              aria-expanded={isExpanded}
            >
              <ChevronDown size={14} className="stroke-[2.5]" />
            </button>
          </div>
        </td>
      </tr>

      {/* Expanded Details – SaaS Order Manifest Block */}
      {isExpanded && (
        <tr className="bg-slate-50/50 shadow-inner" onClick={(e) => e.stopPropagation()}>
          <td colSpan={8} className="px-4 py-4">
            <motion.div 
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid w-full grid-cols-1 md:grid-cols-12 gap-3 py-2 pl-6 pr-2 ml-4 border-l-2 border-slate-200"
            >
              {/* Kolom Logistik & Rute (3 Kolom) */}
              <div className="md:col-span-3 space-y-3.5">
                <div className="flex items-center gap-1.5 text-[9px] font-black text-slate-400 uppercase tracking-widest">
                  <Scale size={11} className="text-slate-400 shrink-0" />
                  <span>Logistik & Rute</span>
                </div>
                <div className="space-y-2">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold block">Rute Pengiriman</span>
                    <span className="text-xs font-bold text-slate-700">{order.pengiriman || "-"}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold block">Kargo Terisi</span>
                    <span className="text-xs font-extrabold text-blue-600 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md inline-block mt-0.5">{d.kg} Kg (Ceil)</span>
                  </div>
                </div>
              </div>

              {/* Kolom Struktur Biaya (6 Kolom) */}
              <div className="md:col-span-6 space-y-3">
                <div className="flex items-center gap-1.5 text-[9px] font-black text-slate-400 uppercase tracking-widest">
                  <DollarSign size={11} className="text-slate-400 shrink-0" />
                  <span>Rincian Struktur Biaya</span>
                </div>
                <div className="grid grid-cols-2 gap-4 bg-white/70 backdrop-blur-sm border border-slate-100 p-3 rounded-xl shadow-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold block">Harga dibelanjakan (asli)</span>
                    <span className="text-xs font-bold text-slate-600">
                      {formatCurrency(d.baseJastip, d.currency)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold block">Harga kita (mark up)</span>
                    <span className="text-xs font-extrabold text-emerald-600">
                      +{formatCurrency(d.jastipMarkup, d.currency)}
                    </span>
                  </div>
                  <div className="border-t border-slate-100/70 pt-2 col-span-2 grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold block">Biaya titip bagasi (asli)</span>
                      <span className="text-xs font-bold text-slate-600">
                        {formatCurrency(d.baseOngkir, d.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold block">Biaya kita (mark up)</span>
                      <span className="text-xs font-extrabold text-emerald-600">
                        +{formatCurrency(d.ongkirMarkup, d.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Kolom Catatan Admin (3 Kolom) */}
              <div className="md:col-span-3 space-y-3.5">
                <div className="flex items-center gap-1.5 text-[9px] font-black text-slate-400 uppercase tracking-widest">
                  <ClipboardList size={11} className="text-slate-400 shrink-0" />
                  <span>Catatan Khusus</span>
                </div>
                <div className="bg-yellow-50/50 border border-yellow-100/60 p-3.5 rounded-xl text-[11px] font-semibold text-amber-800 leading-relaxed italic shadow-xs">
                  "{order.catatan || "Tidak ada catatan khusus untuk pesanan ini."}"
                </div>
              </div>
            </motion.div>
          </td>
        </tr>
      )}
    </>
  );
}
