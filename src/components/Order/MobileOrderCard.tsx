import { useMemo, useState } from "react";
import { ExtendedOrder } from "../../types";
import { formatCurrency } from "../../utils/format";
import { FlagID, FlagJP } from "../ui/Flags";
import { formatLongDateId } from "../../utils/date";
import { compute, needsPriceCheck } from "../../utils/orderPricing";
import { AnimatePresence, motion } from "framer-motion";
import {
  Maximize2,
  MessageCircle,
  FileText,
  ChevronDown,
  Trash2,
  Pencil,
  Scale,
  Package,
} from "lucide-react";
import { getPaymentSummary } from "../../utils/payment";
import { NeedsPriceBadge, AutoPriceBadge, StatusPill, Avatar } from "./OrderBadges";

// ===== MOBILE ORDER CARD COMPONENT =====

export interface MobileOrderCardProps {
  order: ExtendedOrder;
  unitPrice: number;
  isSelected: boolean;
  selectOnClick?: boolean;
  onToggleSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onInvoice: () => void;
  onPreview: (src: string | string[]) => void;
  onShowDetail: () => void;
  onWhatsApp: () => void;
}

export function MobileOrderCard({
  order,
  unitPrice,
  isSelected,
  selectOnClick = false,
  onToggleSelect,
  onEdit,
  onDelete,
  onInvoice,
  onPreview,
  onShowDetail,
  onWhatsApp,
}: MobileOrderCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const d = compute(order, unitPrice);
  const payment = getPaymentSummary(order, d.totalPembayaran);

  const itemsList = useMemo(() => {
    return (order.namaBarang || "")
      .split("\n")
      .map((s: string) => s.trim())
      .filter(Boolean);
  }, [order.namaBarang]);


  return (
    <div
      onClick={selectOnClick ? onToggleSelect : undefined}
      className={`group relative rounded-2xl bg-white border transition-all duration-200 overflow-hidden ${
        selectOnClick ? "cursor-pointer active:scale-[0.99]" : ""
      } ${
        isSelected
          ? "border-brand-navy ring-2 ring-brand-navy/20 bg-blue-50/10 shadow-sm"
          : "border-slate-200/90 shadow-[0_2px_8px_rgba(15,23,42,0.04)] hover:border-slate-300"
      }`}
    >
      {/* ── Tampilan Utama Kartu (Card Header, Pelanggan, Tagihan & Aksi) ── */}
      <div className="p-3 space-y-2">
        {/* Baris 1: Tanggal & Status (Spacious, Full Width, Never Mepet) */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <label
              className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded hover:bg-slate-100 transition-colors -ml-0.5"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="sr-only">Pilih pesanan {order.namaPelanggan}</span>
              <input
                type="checkbox"
                checked={isSelected}
                onChange={onToggleSelect}
                className="h-3.5 w-3.5 rounded border-slate-300 text-brand-navy focus:ring-brand-navy/20 cursor-pointer"
              />
            </label>
            <span className="text-[11px] font-semibold text-slate-500 truncate">
              {formatLongDateId(order.tanggal)}
            </span>
          </div>

          <StatusPill size="sm" status={String(order.status)} />
        </div>

        {/* Baris 2: Nama Pelanggan (+ Berat) & Total Tagihan (+ Profit) */}
        <div className="flex items-center justify-between gap-2.5 pt-0.5">
          <div className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer" onClick={selectOnClick ? undefined : onShowDetail}>
            <Avatar name={order.namaPelanggan || ""} size="sm" />
            <div className="min-w-0 flex-1">
              <h4 className="font-bold text-xs text-slate-900 tracking-tight truncate" title={order.namaPelanggan}>
                {order.namaPelanggan}
              </h4>
              <div className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500 mt-0.5 tabular-nums">
                <Scale size={11} className="text-slate-400 shrink-0" />
                <span>{d.kg} kg</span>
              </div>
            </div>
          </div>

          <div className="text-right shrink-0">
            {needsPriceCheck(order) ? (
              <NeedsPriceBadge />
            ) : (
            <>
            <div className="font-extrabold text-[13.5px] text-brand-navy tracking-tight tabular-nums">
              {formatCurrency(d.totalPembayaran, d.currency)}
            </div>
            <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-emerald-600 tabular-nums mt-0.5">
              <span className="text-[8.5px] font-semibold text-slate-400 uppercase tracking-wider">Profit</span>
              {d.currency === "JPY" ? <FlagJP size="sm" /> : <FlagID size="sm" />}
              <span>+{formatCurrency(d.totalKeuntungan, d.currency)}</span>
            </div>
            {order.pricing?.otomatis && <AutoPriceBadge />}
            </>
            )}
          </div>
        </div>

        {/* Baris 3: Button Actions (Langsung di Kartu Sesuai Permintaan) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-1.5 pt-1.5 border-t border-slate-100"
        >
          <button
            type="button"
            onClick={onInvoice}
            className="flex-1 flex h-[32px] items-center justify-center gap-1 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 px-2 text-[11px] font-bold transition-all active:scale-98"
          >
            <FileText size={12} className="stroke-[2.2]" />
            <span>Invoice</span>
          </button>

          <button
            type="button"
            onClick={onWhatsApp}
            title="Kirim Pesan WhatsApp"
            aria-label={`Kirim pesan WhatsApp ke ${order.namaPelanggan}`}
            className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 transition-all active:scale-98"
          >
            <MessageCircle size={13} className="stroke-[2.2]" />
          </button>

          <button
            type="button"
            onClick={onEdit}
            title="Edit"
            aria-label={`Edit pesanan ${order.namaPelanggan}`}
            className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 transition-all active:scale-98"
          >
            <Pencil size={13} />
          </button>

          <button
            type="button"
            onClick={onDelete}
            title="Hapus"
            aria-label={`Hapus pesanan ${order.namaPelanggan}`}
            className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 transition-all active:scale-98"
          >
            <Trash2 size={13} />
          </button>
        </div>

        {/* Baris 4: Trigger Buka Lebih Banyak Info */}
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex w-full items-center justify-center gap-1 pt-0.5 text-[11px] font-semibold text-slate-400 hover:text-brand-orange transition-colors focus:outline-none"
          aria-expanded={isExpanded}
        >
          <ChevronDown
            size={13}
            className={`transition-transform duration-200 ease-out ${
              isExpanded ? "rotate-180 text-brand-orange" : "text-slate-400"
            }`}
          />
          <span className={isExpanded ? "text-brand-orange font-bold" : ""}>
            {isExpanded ? "Tutup info detail" : "Buka lebih banyak info"}
          </span>
        </button>
      </div>

      {/* ── Panel Info Lebih Detail (Hanya Info yg Belum Ada di Card) ── */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="overflow-hidden border-t border-slate-100 bg-slate-50/60 px-3 py-2.5 space-y-2"
          >
            {/* 1. Detail Barang Titipan */}
            <div className="rounded-xl bg-white p-2 border border-slate-200/70 shadow-2xs">
              <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                <Package size={11} className="text-brand-orange" />
                <span>Barang Titipan {itemsList.length > 1 ? `(${itemsList.length})` : ""}</span>
              </div>
              {itemsList.length <= 1 ? (
                <p className="text-[11px] font-medium text-slate-800 break-words leading-snug">
                  {order.namaBarang || "-"}
                </p>
              ) : (
                <div className="max-h-32 overflow-y-auto space-y-0.5 text-[11px]">
                  {itemsList.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-1.5 text-slate-700 leading-snug">
                      <span className="text-brand-orange font-bold text-[9px] mt-0.5">•</span>
                      <span className="font-medium">{item}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Rincian Pembayaran (DP & Sisa Tagihan) */}
            <div className="rounded-xl bg-white p-2 border border-slate-200/70 shadow-2xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[9px] font-bold text-slate-400 block uppercase tracking-wider">DP Masuk</span>
                  <span className="text-[11px] font-bold text-brand-navy tabular-nums">
                    {payment.dp > 0 ? formatCurrency(payment.dp, d.currency) : "Belum dicatat"}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 block uppercase tracking-wider">Sisa Tagihan</span>
                  <span className={`text-[11px] font-bold tabular-nums ${payment.remaining > 0 ? "text-amber-700" : "text-emerald-600"}`}>
                    {payment.remaining > 0 ? formatCurrency(payment.remaining, d.currency) : "LUNAS"}
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Logistik: Rute Pengiriman */}
            <div className="rounded-xl bg-white p-2 border border-slate-200/70 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Rute Pengiriman</span>
              <span className="font-semibold text-slate-700 truncate">{order.pengiriman || "-"}</span>
            </div>

            {/* 4. Catatan Khusus */}
            {order.catatan && (
              <div className="rounded-xl bg-amber-50/80 border border-amber-200/60 p-2 text-[10.5px] font-medium italic text-amber-900 leading-relaxed">
                <span className="font-bold not-italic">Catatan:</span> "{order.catatan}"
              </div>
            )}

            {/* 5. Foto Barang */}
            {order.imageUrl && (!Array.isArray(order.imageUrl) || order.imageUrl.length > 0) && (
              <button
                type="button"
                onClick={() => onPreview(order.imageUrl!)}
                className="flex h-[32px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 text-[11px] font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
              >
                <Maximize2 size={12} className="text-slate-500" />
                <span>Lihat Foto Barang</span>
                {Array.isArray(order.imageUrl) && order.imageUrl.length > 1 && (
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[9.5px] font-bold text-slate-600">
                    {order.imageUrl.length} foto
                  </span>
                )}
              </button>
            )}

            {/* 6. Tombol Modal Detail Lengkap */}
            <button
              type="button"
              onClick={onShowDetail}
              className="flex h-[32px] w-full items-center justify-center gap-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold transition-colors"
            >
              <Maximize2 size={12} />
              <span>Buka Detail Penuh</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
