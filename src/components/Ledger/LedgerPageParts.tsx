// Komponen dan helper tampilan kecil untuk halaman Buku Kas.
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { formatIDR } from "../../utils/format";
import { todayStr } from "../../utils/date";
import { formatLongDateId } from "../../utils/date";
import { describeYenAmount, ledgerKindLabel } from "../../utils/ledgerWallet";
import type { LedgerEntry } from "../../services/ledgerFirebase";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Coins,
  CreditCard,
  Landmark,
  CircleDollarSign,
} from "lucide-react";

// ===== Helper Functions =====
function toInputDate(d: Date) {
  const iso = new Date(
    d.getTime() - d.getTimezoneOffset() * 60000,
  ).toISOString();
  return iso.slice(0, 10);
}
export function formatGroupDate(dateStr: string) {
  const today = todayStr();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = toInputDate(yesterday);

  if (dateStr === today) return "Hari Ini";
  if (dateStr === yesterdayStr) return "Kemarin";
  return formatLongDateId(dateStr);
}

export function getMethodIcon(method: string | null) {
  const m = String(method || "").toLowerCase();
  if (m.includes("cash") || m.includes("tunai")) return Coins;
  if (m.includes("transfer") || m.includes("bank")) return Landmark;
  if (m.includes("wallet") || m.includes("gopay") || m.includes("ovo") || m.includes("dana")) return CreditCard;
  return CircleDollarSign;
}

export const LedgerTableSkeleton = () => (
  <>
    {[1, 2, 3, 4, 5].map((i) => (
      <tr key={i} className="animate-pulse border-b border-slate-100">
        <td className="px-4 py-4 w-10 align-middle">
          <div className="w-4 h-4 bg-slate-200/75 rounded" />
        </td>
        <td className="px-4 py-4 whitespace-nowrap align-middle">
          <div className="w-16 h-4 bg-slate-200/70 rounded" />
        </td>
        <td className="px-4 py-4 align-middle">
          <div className="w-48 h-4 bg-slate-200/85 rounded mb-2" />
          <div className="w-20 h-3 bg-slate-200/60 rounded" />
        </td>
        <td className="px-4 py-4 whitespace-nowrap align-middle">
          <div className="w-16 h-5 bg-slate-200/70 rounded-lg" />
        </td>
        <td className="px-4 py-4 whitespace-nowrap align-middle">
          <div className="w-14 h-5 bg-slate-200/70 rounded-full" />
        </td>
        <td className="px-4 py-4 whitespace-nowrap text-right align-middle">
          <div className="w-24 h-4 bg-slate-200/85 rounded ml-auto" />
        </td>
        <td className="px-4 py-4 whitespace-nowrap text-right align-middle">
          <div className="w-12 h-4 bg-slate-200/70 rounded ml-auto" />
        </td>
      </tr>
    ))}
  </>
);

export const LedgerMobileSkeleton = () => (
  <div className="divide-y divide-slate-100 bg-white border-y border-slate-100 animate-pulse">
    {[1, 2, 3, 4].map((i) => (
      <div key={i} className="p-4 flex items-center gap-3">
        <div className="w-5 h-5 bg-slate-200/75 rounded shrink-0" />
        <div className="w-10 h-10 rounded-full bg-slate-200/70 shrink-0" />
        <div className="flex-1 space-y-2 min-w-0">
          <div className="h-4 bg-slate-200/85 rounded w-1/2" />
          <div className="h-3 bg-slate-200/60 rounded w-1/3" />
        </div>
        <div className="w-5 h-5 bg-slate-200/75 rounded shrink-0" />
      </div>
    ))}
  </div>
);

// ===== Sub Components =====

export function StatCard({
  label,
  value,
  type,
  sub,
}: {
  label: string;
  value: number;
  type: "income" | "expense" | "balance";
  sub?: string;
}) {
  if (type === "balance") {
    return (
      <div className="relative overflow-hidden rounded-card bg-gradient-to-br from-brand-navyDark via-brand-navy to-brand-navyDark p-4 text-white shadow-lg border border-brand-navyDark/80 flex flex-col justify-between h-[130px] hover:shadow-xl transition-all duration-300 group">
        {/* Grid Decor */}
        <div 
          className="absolute inset-0 opacity-[0.03] group-hover:opacity-[0.05] transition-opacity pointer-events-none"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "16px 16px"
          }} 
        />
        <div className="absolute -top-10 -right-10 w-28 h-28 rounded-full bg-blue-500/10 blur-2xl group-hover:bg-blue-400/20 transition-all pointer-events-none" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-white/10 text-brand-navy/20">
              <Wallet className="w-4.5 h-4.5 text-brand-navy/30" />
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">{label}</span>
          </div>
          <div className="w-8 h-6 bg-gradient-to-br from-yellow-300 to-yellow-500 rounded-md opacity-80 shadow-inner flex items-center justify-center text-[10px] text-yellow-900 font-bold border border-yellow-200/50 select-none">
            VIP
          </div>
        </div>

        <div>
          <span className="text-2xl font-black font-mono tracking-tight text-white select-all">
            {formatIDR(value)}
          </span>
          {sub ? (
            <p className="text-[10px] text-slate-300 mt-1 font-semibold truncate">{sub}</p>
          ) : (
            <p className="text-[10px] text-slate-400 mt-1 font-semibold">Kas Aktif · Nihong Jastip</p>
          )}
        </div>
      </div>
    );
  }

  const config = {
    income: { 
      icon: TrendingUp, 
      color: "text-emerald-500", 
      bg: "bg-emerald-500/10", 
      accent: "bg-emerald-500" 
    },
    expense: { 
      icon: TrendingDown, 
      color: "text-rose-500", 
      bg: "bg-rose-500/10", 
      accent: "bg-rose-500" 
    },
  }[type as "income" | "expense"];

  const Icon = config.icon;

  return (
    <div
      className="relative overflow-hidden p-4 rounded-2xl bg-white border border-slate-100 shadow-sm flex flex-col justify-between h-[130px] transition-all hover:shadow-md duration-300 group"
    >
      <div className={`absolute top-0 left-0 w-full h-[3px] bg-transparent group-hover:${config.accent} transition-colors duration-300`} />
      <div className="flex items-center gap-3">
        <div className={`p-2.5 rounded-xl ${config.bg} ${config.color}`}>
          <Icon className="w-4.5 h-4.5" />
        </div>
        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{label}</span>
      </div>
      <div>
        <span className="text-2xl font-black text-slate-800 tracking-tight font-mono">
          {formatIDR(value)}
        </span>
      </div>
    </div>
  );
}

export function TypeBadge({ row }: { row: LedgerEntry }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${
        row.jenis
          ? "bg-brand-mist text-brand-navy border-brand-navy/15"
          : row.tipe === "Masuk"
          ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
          : "bg-rose-500/10 text-rose-700 border-rose-500/20"
      }`}
    >
      {ledgerKindLabel(row, { Masuk: "Pemasukan", Keluar: "Pengeluaran" })}
    </span>
  );
}

/** Warna nominal: hijau masuk, merah keluar, navy untuk pindah antar dompet. */
export const entryTone = (row: LedgerEntry) =>
  row.jenis ? "text-brand-navy" : row.tipe === "Masuk" ? "text-emerald-600" : "text-rose-600";

/** Nominal di tabel. Transaksi yen menampilkan yen dulu, lalu nilai rupiahnya. */
export function EntryAmount({ row }: { row: LedgerEntry }) {
  const yen = describeYenAmount(row, formatIDR);
  if (!yen) return <>{row.tipe === "Masuk" ? "+" : "-"}{formatIDR(Number(row.jumlah || 0))}</>;
  return <>{yen.main}<span className="mt-0.5 block font-sans text-xs font-semibold text-slate-500">{yen.sub}</span></>;
}

/** Props yang diisi Recharts ke komponen tooltip kustom. */
type ChartTooltipProps = {
  active?: boolean;
  label?: string | number;
  payload?: { name: string; value: number; color?: string }[];
};

export const CustomChartTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="bg-slate-900 border border-slate-800 shadow-xl rounded-xl p-3 text-xs">
      <p className="font-semibold text-slate-400 mb-2 uppercase tracking-wider">{label}</p>
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center justify-between gap-4 mb-1 last:mb-0">
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="text-slate-300 font-medium">{entry.name}</span>
          </div>
          <span className="font-bold text-white font-mono">{formatIDR(entry.value)}</span>
        </div>
      ))}
    </div>
  );
};

export function formatShortIDR(v: number) {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}M`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(0)}Jt`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}Rb`;
  return String(v);
}

export function CategorySummaryCard({ data }: { data: { kategori: string; total: number; tipe: "Masuk" | "Keluar" }[] }) {
  const [activeTab, setActiveTab] = useState<"Masuk" | "Keluar">("Keluar");

  const filteredData = useMemo(() => {
    // Tukar yen tanpa selisih bernilai 0 dan tidak perlu baris sendiri.
    return data.filter(d => d.tipe === activeTab && d.total > 0);
  }, [data, activeTab]);

  const maxTotal = useMemo(() => {
    return Math.max(...filteredData.map(d => d.total), 1);
  }, [filteredData]);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-slate-800">Alokasi Kategori</h3>
          <div className="flex bg-slate-100 rounded-lg p-0.5 text-[11px] font-semibold">
            <button
              onClick={() => setActiveTab("Masuk")}
              className={`px-2.5 py-1 rounded-md transition-all ${activeTab === "Masuk" ? "bg-white text-emerald-600 shadow-sm font-bold" : "text-slate-400 hover:text-slate-600"}`}
            >
              Masuk
            </button>
            <button
              onClick={() => setActiveTab("Keluar")}
              className={`px-2.5 py-1 rounded-md transition-all ${activeTab === "Keluar" ? "bg-white text-rose-600 shadow-sm font-bold" : "text-slate-400 hover:text-slate-600"}`}
            >
              Keluar
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {filteredData.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">Belum ada data kategori</div>
          ) : (
            filteredData.slice(0, 5).map((d, i) => {
              const pct = (d.total / maxTotal) * 100;
              return (
                <div key={i} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-600 truncate">{d.kategori}</span>
                    <span className="text-slate-800 font-bold font-mono">{formatIDR(d.total)}</span>
                  </div>
                  <div className="w-full bg-slate-50 border border-slate-100 rounded-full h-1.5 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.5, delay: i * 0.05 }}
                      className={`h-full rounded-full ${activeTab === "Masuk" ? "bg-gradient-to-r from-emerald-400 to-teal-500" : "bg-gradient-to-r from-rose-400 to-pink-500"}`}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
