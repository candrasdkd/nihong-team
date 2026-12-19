import React, { useEffect } from "react";
import { Customer, ExtendedOrder } from "../../types";
import { formatCurrency } from "../../utils/format";
import { FlagID, FlagJP } from "../ui/Flags";
import { resolveOrderCustomer } from "../../utils/orders";
import { formatLongDateId } from "../../utils/date";
import { compute } from "../../utils/orderPricing";
import { openWhatsApp } from "../../utils/whatsapp";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  Maximize2,
  MessageCircle,
  FileText,
  Trash2,
  Pencil,
  Scale,
  TrendingUp,
  Wallet,
  Package,
  CreditCard,
} from "lucide-react";
import { OrderPaymentSummary } from "./OrderPaymentSummary";
import { StatusPill, Avatar } from "./OrderBadges";

// ===== ORDER DETAIL MODAL =====

export interface OrderDetailModalProps {
  order: ExtendedOrder;
  unitPrice: number;
  customers: Customer[];
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onInvoice: () => void;
  onPreview: (src: string | string[]) => void;
}

export function OrderDetailModal({
  order,
  unitPrice,
  customers,
  onClose,
  onEdit,
  onDelete,
  onInvoice,
  onPreview,
}: OrderDetailModalProps) {
  const d = compute(order, unitPrice);
  const cust = resolveOrderCustomer(order, customers);
  const phone = cust?.telpon;

  // Listen to ESC key
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleWhatsAppChat = () => {
    const firstName = (order.namaPelanggan || "").trim().split(" ")[0] || "Kak";
    const formattedPrice = formatCurrency(d.totalPembayaran, d.currency);
    const statusStr =
      order.status === "Belum Membayar"
        ? "belum bayar"
        : order.status === "DP Terbayar"
        ? "dp terbayar"
        : "lunas";
    const message = `Halo ${firstName} 👋\n\nKami ingin mengonfirmasi pesanan kamu dari *Nihong Jastip*:\n\n` +
      `📦 *Nomor Order:* #${order.no}\n` +
      `🛍️ *Barang:* ${order.namaBarang}\n` +
      `⚖️ *Berat:* ${d.kg} Kg\n` +
      `📍 *Rute:* ${order.pengiriman || "-"}\n` +
      `💳 *Total Tagihan:* ${formattedPrice} (${statusStr.toUpperCase()})\n\n` +
      `Terima kasih banyak ya! Jika ada pertanyaan, hubungi kami saja 😊🙏`;
    openWhatsApp(phone, message);
  };

  const hasImg = order.imageUrl && (!Array.isArray(order.imageUrl) || order.imageUrl.length > 0);
  const images = hasImg 
    ? (Array.isArray(order.imageUrl) 
        ? order.imageUrl.filter((x): x is string => !!x) 
        : [order.imageUrl].filter((x): x is string => !!x)) 
    : [];

  const detailItems = React.useMemo(() => {
    if (!order.namaBarang) return [];
    // 1. Split by \n or \r\n
    let lines = order.namaBarang
      .split(/\r?\n/)
      .map((s: string) => s.trim())
      .filter(Boolean);

    // 2. If it was stored on a single line with multiple (xN) tags or concatenated:
    if (lines.length === 1 && (order.namaBarang.match(/\(x\d+\)/g) || []).length > 1) {
      const splitByQty = order.namaBarang
        .split(/(?<=\))\s+(?=[A-Z0-9])/g)
        .map((s: string) => s.trim())
        .filter(Boolean);
      if (splitByQty.length > 1) {
        lines = splitByQty;
      }
    }

    return lines;
  }, [order.namaBarang]);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[80] overflow-y-auto flex items-center justify-center p-4 sm:p-4 md:p-6">
        {/* Backdrop overlay */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-md"
        />

        {/* Modal Panel */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ type: "spring", duration: 0.4 }}
          className="relative bg-white rounded-2xl shadow-2xl border border-slate-100 max-w-2xl w-full overflow-hidden z-10 flex flex-col max-h-[90vh] sm:max-h-[85vh]"
        >
          {/* Top accent border */}
          <div className="h-1.5 w-full bg-gradient-to-r from-blue-500 via-brand-navyLight to-emerald-500" />

          {/* Modal Header */}
          <div className="px-4 pt-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <Avatar name={order.namaPelanggan || ""} />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="max-w-full truncate text-base sm:text-lg font-black text-slate-800 leading-tight" title={order.namaPelanggan}>
                    {order.namaPelanggan}
                  </h3>
                  <StatusPill status={order.status || "Belum Membayar"} />
                </div>
                <div className="text-[10px] text-slate-400 font-extrabold font-mono mt-1.5 uppercase tracking-wider">
                  Order ID: #{order.no}
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="p-4 overflow-y-auto space-y-4 flex-1 text-slate-850">
            {/* 1. General Info Grid */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-50/70 border border-slate-100 p-3 rounded-2xl">
                <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider mb-1">
                  Rute Pengiriman
                </span>
                <div className="flex items-center gap-1.5 font-bold text-slate-700 text-xs sm:text-sm">
                  <TrendingUp size={14} className="text-slate-500 shrink-0" />
                  <span>{order.pengiriman || "-"}</span>
                </div>
              </div>

              <div className="bg-slate-50/70 border border-slate-100 p-3 rounded-2xl">
                <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider mb-1">
                  Berat Kargo
                </span>
                <div className="flex items-center gap-1.5 font-extrabold text-blue-600 text-xs sm:text-sm">
                  <Scale size={14} className="text-blue-500 shrink-0" />
                  <span>{d.kg} Kg (Ceil)</span>
                </div>
              </div>
            </div>

            {/* 2. Daftar Barang & Detail Item */}
            <div className="bg-slate-50/70 border border-slate-200/80 p-4 sm:p-4 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-500 font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                  <Package size={14} className="text-slate-400" />
                  Daftar Barang Titipan ({detailItems.length} Jenis Item)
                </span>
                <span className="text-[11px] text-slate-400 font-semibold">
                  {formatLongDateId(order.tanggal)}
                </span>
              </div>

              <div className="space-y-2.5">
                {detailItems.map((itemStr: string, idx: number) => {
                  const qtyMatch = itemStr.match(/\(x(\d+)\)/i);
                  const qty = qtyMatch ? qtyMatch[1] : null;

                  return (
                    <div
                      key={idx}
                      className="flex items-start gap-3 p-3.5 bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:border-slate-300 transition-colors"
                    >
                      <div className="w-6 h-6 rounded-lg bg-blue-50 border border-blue-100 text-blue-700 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-800 leading-snug">
                          {itemStr}
                        </p>
                      </div>

                      {qty && (
                        <span className="text-[11px] font-extrabold text-blue-700 bg-blue-50 border border-blue-200/80 px-2.5 py-1 rounded-lg shrink-0">
                          {qty} pcs
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. Financial Summary Grid */}
            <div className="space-y-3">
              <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Struktur Keuangan & Profit
              </h4>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Billing Card */}
                <div className="bg-gradient-to-br from-slate-50 to-brand-mist/20 border border-slate-100 p-4 rounded-2xl shadow-xs flex items-center justify-between">
                  <div>
                    <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-widest mb-0.5">
                      Total Tagihan Pelanggan
                    </span>
                    <span className="text-lg font-black text-slate-800 tracking-tight flex items-center gap-1.5">
                      {d.currency === "JPY" ? <FlagJP /> : <FlagID />}
                      {formatCurrency(d.totalPembayaran, d.currency)}
                    </span>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-brand-mist flex items-center justify-center text-brand-navyLight shrink-0">
                    <Wallet size={18} />
                  </div>
                </div>

                {/* Profit Card */}
                <div className="bg-gradient-to-br from-emerald-50/50 to-emerald-100/10 border border-emerald-100 p-4 rounded-2xl shadow-xs flex items-center justify-between">
                  <div>
                    <span className="text-[9px] text-emerald-600 font-bold block uppercase tracking-widest mb-0.5">
                      Keuntungan Bersih (Profit)
                    </span>
                    <span className="text-lg font-black text-emerald-600 tracking-tight flex items-center gap-1.5">
                      {d.currency === "JPY" ? <FlagJP /> : <FlagID />}
                      {formatCurrency(d.totalKeuntungan, d.currency)}
                    </span>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0 border border-emerald-100">
                    <TrendingUp size={18} />
                  </div>
                </div>
              </div>

              {/* Payment records and transfer notes */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800">
                    <CreditCard size={17} className="text-brand-navy" />Pembayaran
                  </h4>
                </div>
                <OrderPaymentSummary order={order} total={d.totalPembayaran} currency={d.currency} />
              </div>

              {/* Breakdown Detail */}
              <div className="bg-slate-50/30 border border-slate-100 p-4 rounded-2xl space-y-3">
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Harga dibelanjakan (asli)</span>
                    <span className="font-bold text-slate-700">
                      {formatCurrency(d.baseJastip, d.currency)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Harga kita (mark up)</span>
                    <span className="font-bold text-emerald-600 flex items-center">
                      +{formatCurrency(d.jastipMarkup, d.currency)}
                    </span>
                  </div>
                </div>

                <div className="h-[1px] bg-slate-100" />

                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Biaya titip bagasi (asli) ({d.kg} Kg x {formatCurrency(unitPrice)})</span>
                    <span className="font-bold text-slate-700">
                      {formatCurrency(d.baseOngkir, d.currency)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Biaya kita (mark up)</span>
                    <span className="font-bold text-emerald-600 flex items-center">
                      +{formatCurrency(d.ongkirMarkup, d.currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Notes Section */}
            {order.catatan && (
              <div className="space-y-2">
                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  Catatan Khusus
                </h4>
                <div className="bg-amber-50/50 border border-amber-100/50 p-4 rounded-2xl text-xs font-semibold text-amber-800 leading-relaxed italic">
                  "{order.catatan}"
                </div>
              </div>
            )}

            {/* 5. Attachments Gallery */}
            {images.length > 0 && (
              <div className="space-y-2.5">
                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  Foto Lampiran Produk ({images.length})
                </h4>
                <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-200">
                  {images.map((img, idx) => (
                    <button
                      key={idx}
                      onClick={() => onPreview(img)}
                      className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-slate-200 shrink-0 bg-slate-50 hover:border-brand-navyLight/50 transition-colors shadow-sm group"
                    >
                      <img src={img} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" alt="" />
                      <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Maximize2 size={12} className="text-white" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Modal Footer Actions */}
          <div className="px-4 py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap gap-2 items-center justify-between">
            {/* Delete button (danger action) */}
            <button
              onClick={onDelete}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-100 transition-all duration-200 active:scale-95"
              title="Hapus Pesanan"
            >
              <Trash2 size={14} />
              <span className="hidden sm:inline">Hapus</span>
            </button>

            {/* Main Action cluster */}
            <div className="flex items-center gap-2 flex-1 sm:flex-none justify-end">
              {phone && (
                <button
                  onClick={handleWhatsAppChat}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-600/10 active:scale-95"
                >
                  <MessageCircle size={14} />
                  <span>Kirim WA</span>
                </button>
              )}
              
              <button
                onClick={onInvoice}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-brand-mist hover:bg-brand-navy/10 text-brand-navy px-4 py-2 rounded-xl text-xs font-bold transition-all active:scale-95"
              >
                <FileText size={14} />
                <span>Invoice</span>
              </button>

              <button
                onClick={onEdit}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-600/10 active:scale-95"
              >
                <Pencil size={14} />
                <span>Edit</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
