import React from "react";
import { motion } from "framer-motion";
import { AlertCircle } from "lucide-react";

/** Penanda pesanan yang belum punya harga (total Rp 0). */
export function NeedsPriceBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-700 ring-1 ring-amber-200">
      <AlertCircle size={10} /> Cek harga
    </span>
  );
}

/** Penanda harga bagasi yang dihitung otomatis; harga barang mungkin belum diisi. */
export function AutoPriceBadge() {
  return (
    <span
      title="Bagasi dihitung otomatis saat jadwal ditutup. Cek harga barang lalu simpan ulang."
      className="mt-0.5 inline-flex items-center rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 ring-1 ring-sky-200"
    >
      Harga otomatis
    </span>
  );
}

// ===== UI SUB-COMPONENTS =====

export function StatusPill({ status, onClick, size = "md" }: { status: string; onClick?: () => void; size?: "sm" | "md" }) {
  const isDp = status === "DP Terbayar";
  const isDone = status === "Selesai";

  let badgeClass = "bg-amber-50 text-amber-700 border-amber-200/80";
  let dotBg = "bg-amber-500";
  let text = "Belum Bayar";

  if (isDp) {
    badgeClass = "bg-indigo-50 text-indigo-700 border-indigo-200/80";
    dotBg = "bg-indigo-500";
    text = "DP Terbayar";
  } else if (isDone) {
    badgeClass = "bg-emerald-50 text-emerald-700 border-emerald-200/80";
    dotBg = "bg-emerald-500";
    text = "Selesai";
  }

  const sizeClass = size === "sm"
    ? "px-2 py-0.5 text-[10px]"
    : "px-2.5 py-0.5 text-[11px]";

  return (
    <button
      type="button"
      disabled={!onClick}
      onClick={(event) => { event.stopPropagation(); onClick?.(); }}
      className={`inline-flex w-max shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full leading-tight font-bold border transition-all ${sizeClass} ${badgeClass} ${
        onClick ? "cursor-pointer hover:shadow-2xs active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy" : ""
      }`}
      title={onClick ? "Klik untuk kelola pembayaran" : undefined}
    >
      <span className="relative flex h-1.5 w-1.5 shrink-0">
        <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${dotBg}`}></span>
      </span>
      {text}
    </button>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const initial = name ? name.charAt(0).toUpperCase() : "?";
  const colors = [
    "from-blue-600 to-indigo-700 text-white shadow-blue-500/20",
    "from-indigo-600 to-purple-700 text-white shadow-indigo-500/20",
    "from-purple-600 to-pink-700 text-white shadow-purple-500/20",
    "from-sky-600 to-blue-700 text-white shadow-sky-500/20",
  ];
  const colorIndex = name ? name.length % colors.length : 0;
  const sizeClass = size === "sm"
    ? "h-7 w-7 rounded-lg text-[10px]"
    : "h-8 w-8 sm:h-9 sm:w-9 rounded-xl text-[11px] sm:text-xs";
  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-gradient-to-br font-black shadow-xs border border-white/20 ${sizeClass} ${colors[colorIndex]}`}
    >
      {initial}
    </div>
  );
}

// ===== INLINE STAT CARD COMPONENT =====
export interface MiniStatCardProps {
  label: string;
  value: string | number;
  sub: string;
  icon: React.ElementType;
  colorClass: string;
  index: number;
}

export function MiniStatCard({ label, value, sub, icon: Icon, colorClass, index }: MiniStatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.05 }}
      className="bg-white rounded-2xl p-4 border border-slate-100/90 shadow-sm hover:shadow-md transition-all duration-300 flex items-center justify-between group relative overflow-hidden"
    >
      <div className="absolute top-0 left-0 w-full h-[3px] bg-slate-50 group-hover:bg-indigo-500/20 transition-all duration-350" />
      <div>
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">
          {label}
        </span>
        <span className="text-base sm:text-lg font-extrabold text-slate-800 tracking-tight block">
          {value}
        </span>
        <span className="text-[10px] text-slate-400 font-semibold block mt-0.5">
          {sub}
        </span>
      </div>
      <div className={`w-10 h-10 rounded-xl ${colorClass} flex items-center justify-center shadow-inner shrink-0 group-hover:scale-105 transition-transform duration-300`}>
        <Icon size={16} className="text-inherit" />
      </div>
    </motion.div>
  );
}
