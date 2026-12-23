import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/authContext";
import { useSettings } from "../context/settingsContext";
import { motion } from "framer-motion";
import { OrderStatus, PeriodType } from "../types";
import { formatCurrency, formatIDR } from "../utils/format";
import { compute } from "../utils/orderPricing";
import { dashboardMoney, dashboardRangeLabel, summarizeActiveOrders, summarizeDashboard } from "../utils/dashboard";
import { useDashboardData } from "../hooks/useDashboardData";
import { getCustomerCount } from "../services/customersFirebase";
import { FlagID, FlagJP } from "../components/ui/Flags";
import {
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ComposedChart,
  Area,
} from "recharts";
import { DONE_SET } from "../utils/constants";
import {
  Users,
  ShoppingBag,
  Wallet,
  Activity,
  ArrowRight,
  PackageCheck,
  CircleDollarSign,
  ChevronRight,
  RotateCw,
} from "lucide-react";
import { YenWatchCard } from "../components/Dashboard/YenWatchCard";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { StatCard } from "../components/ui/StatCard";

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Selamat pagi";
  if (h < 15) return "Selamat siang";
  if (h < 18) return "Selamat sore";
  return "Selamat malam";
}

function formatDate() {
  return new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Props yang diisi Recharts ke komponen tooltip kustom. */
type ChartTooltipProps = {
  active?: boolean;
  label?: string | number;
  payload?: { name: string; value: number; color?: string }[];
};

const CustomTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[170px] rounded-xl border border-white/10 bg-brand-navyDark p-3 text-sm shadow-2xl">
      <p className="font-semibold text-white/70 mb-3 text-xs uppercase tracking-wider">{label}</p>
      {payload.map((entry, i) => {
        const isJpy = entry.name.includes("JPY");
        const valStr = isJpy
          ? `¥${entry.value.toLocaleString("id-ID")}`
          : formatIDR(entry.value);
        return (
          <div key={i} className="flex items-center justify-between gap-4 mb-1.5 last:mb-0">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
              <span className="text-white/50 text-xs">{entry.name}</span>
            </div>
            <span className="font-bold text-white text-xs">{valStr}</span>
          </div>
        );
      })}
    </div>
  );
};

const STATUS_CONFIG: Record<string, { label: string; variant: "warning" | "success" }> = {
  "Belum Membayar": { label: "Belum Bayar", variant: "warning" },
  "DP Terbayar": { label: "DP Terbayar", variant: "warning" },
  "Selesai": { label: "Selesai", variant: "success" },
};

function StatusPills({
  counts,
  totalCount,
  unpaidSummary,
}: {
  counts: Record<OrderStatus, number>;
  totalCount: number;
  unpaidSummary: { idr: number; jpy: number; hasIdr: boolean; hasJpy: boolean };
}) {
  const completedCount = counts["Selesai"] || 0;
  const total = totalCount;
  const completedPct = total > 0 ? Math.round((completedCount / total) * 100) : 0;
  const unpaidMoney = dashboardMoney(unpaidSummary.idr, unpaidSummary.jpy, unpaidSummary.hasIdr, unpaidSummary.hasJpy);

  return (
    <Card className="!p-4">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-extrabold text-brand-navyDark">Status Pesanan</h3>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 tabular-nums">
            {total} total
          </span>
        </div>
        <span className="text-xs font-extrabold text-brand-navy tabular-nums">
          {completedPct}% selesai
        </span>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 mb-3">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${completedPct}%` }}
          transition={{ duration: 0.6, delay: 0.15 }}
          className="h-full rounded-full bg-gradient-to-r from-brand-navy to-emerald-500"
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {Object.entries(STATUS_CONFIG).map(([status, cfg]) => {
          const count = counts[status as OrderStatus] || 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const isSuccess = cfg.variant === "success";
          const isWarning = status === "Belum Membayar";
          return (
            <div
              key={status}
              className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5"
            >
              <div className="flex items-center justify-between gap-1">
                <span className={`h-2 w-2 rounded-full ${isSuccess ? "bg-emerald-500" : isWarning ? "bg-brand-orange" : "bg-amber-400"}`} />
                <span className="text-[10px] font-bold text-slate-400 tabular-nums">{pct}%</span>
              </div>
              <div className="mt-1.5 text-lg sm:text-xl font-black leading-none text-brand-navyDark tabular-nums">
                {count}
              </div>
              <div className="mt-1 text-[10px] font-bold text-slate-500 truncate">
                {cfg.label}
              </div>
              {isWarning && count > 0 && (
                <div className="mt-1.5 border-t border-slate-200/70 pt-1 text-[10px] font-extrabold text-brand-orange tabular-nums truncate">
                  {unpaidMoney.value}
                  {unpaidMoney.sub ? ` · ${unpaidMoney.sub}` : ""}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function DashboardView({
  unitPrice, userName, customerCount, customersLoading, onToast, onSeeAllOrders, onRecalculate, onOpenFeature,
}: {
  unitPrice: number;
  userName: string;
  /** Jumlah pelanggan dari daftar yang sudah dimuat kerangka aplikasi admin. */
  /** null jika jumlah pelanggan gagal dimuat. */
  customerCount: number | null;
  customersLoading: boolean;
  onToast: (message: string, type?: "success" | "error") => void;
  onSeeAllOrders: () => void;
  onRecalculate: () => Promise<void> | void;
  onOpenFeature: (feature: string) => void;
}) {
  const [period, setPeriod] = useState<PeriodType>("12m");
  const [chartCurrency, setChartCurrency] = useState<"IDR" | "JPY">("IDR");
  const [syncing, setSyncing] = useState(false);
  const data = useDashboardData(period);
  const { monthlyData, kpi, statusCounts, unpaidSummary } = useMemo(
    () => summarizeDashboard(data.orders.rows, data.range),
    [data.orders.rows, data.range],
  );
  const activeSummary = useMemo(() => summarizeActiveOrders(data.active.rows), [data.active.rows]);
  const activeReady = !data.active.loading && !data.active.error;
  const activeUnpaid = dashboardMoney(activeSummary.idr, activeSummary.jpy, activeSummary.hasIdr, activeSummary.hasJpy);
  const reportReady = !data.orders.loading && !data.orders.error;
  const reportPlaceholder = data.orders.loading ? "Memuat..." : "Data belum tersedia";

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onRecalculate();
      data.retry();
      // Angka di halaman ini dihitung langsung dari pesanan; yang dihitung ulang
      // adalah ringkasan bulanan dan total belanja tiap pelanggan yang tersimpan.
      onToast("Ringkasan bulanan dan total belanja pelanggan dihitung ulang.", "success");
    } catch (err) {
      console.error(err);
      onToast(err instanceof Error && err.message ? err.message : "Gagal melakukan sinkronisasi data.", "error");
    } finally {
      setSyncing(false);
    }
  };

  const PERIOD_OPTIONS = [
    { label: "30 hari", value: "30d" },
    { label: "3 bulan", value: "3m" },
    { label: "1 tahun", value: "12m" },
  ];

  const KPI_CARDS = [
    {
      label: "Total Omset",
      ...(reportReady ? dashboardMoney(kpi.revIdr, kpi.revJpy, kpi.hasIdr, kpi.hasJpy) : { value: "—", sub: reportPlaceholder }),
      icon: Wallet,
      tone: "navy" as const,
      badge: "Semua Status",
      fallbackSub: "Nilai akumulasi seluruh pesanan",
    },
    {
      label: "Total Laba",
      ...(reportReady ? dashboardMoney(kpi.profIdr, kpi.profJpy, kpi.hasIdr, kpi.hasJpy) : { value: "—", sub: reportPlaceholder }),
      icon: CircleDollarSign,
      tone: "navy" as const,
      badge: "Laba Kotor",
      fallbackSub: "Sebelum biaya operasional",
    },
    {
      label: "Pesanan Aktif",
      value: activeReady ? activeSummary.count : "—",
      sub: !activeReady
        ? (data.active.loading ? "Memuat..." : "Data belum tersedia")
        : activeSummary.hasIdr || activeSummary.hasJpy
          ? `Semua periode · belum bayar ${activeUnpaid.value}${activeUnpaid.sub ? ` + ${activeUnpaid.sub}` : ""}`
          : "Semua periode",
      icon: Activity,
      tone: "orange" as const,
      badge: "Perlu Tindakan",
      live: activeReady && activeSummary.count > 0,
      fallbackSub: "Belum lunas & DP",
    },
    {
      label: "Total Pelanggan",
      value: customerCount ?? "—",
      sub: customersLoading ? "Memuat pelanggan..." : customerCount === null ? "Jumlah pelanggan gagal dimuat" : reportReady ? `${kpi.totalOrders} total transaksi · periode terpilih` : reportPlaceholder,
      icon: Users,
      tone: "navy" as const,
      badge: "Database",
      fallbackSub: "Pelanggan terdaftar",
    },
  ];

  return (
    <div className="page-container space-y-3.5 sm:space-y-4 pb-24 sm:pb-8">

      {/* Clean Editorial Header */}
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-brand-orange">
            {formatDate()}
          </p>
          <h2 className="mt-0.5 truncate text-xl font-black tracking-tight text-brand-navyDark sm:text-2xl">
            {getGreeting()}, {userName}
          </h2>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            Ringkasan <span className="font-bold text-slate-700">{dashboardRangeLabel(data.range)}</span> · Semua pelanggan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-surface-border bg-white p-1 shadow-xs">
            {PERIOD_OPTIONS.map((p) => (
              <button
                key={p.value}
                onClick={() => setPeriod(p.value as PeriodType)}
                aria-pressed={period === p.value}
                className={`min-h-[34px] rounded-lg px-2.5 sm:px-3 text-xs font-bold transition-all ${period === p.value
                    ? "bg-brand-navy text-white shadow-xs"
                    : "text-slate-500 hover:text-brand-navy"
                  }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleSync}
            disabled={syncing}
            aria-label="Sinkronisasi ringkasan laporan"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-surface-border bg-white px-3 text-xs font-bold text-slate-600 shadow-xs transition-all hover:border-brand-navy/30 hover:text-brand-navy disabled:opacity-50"
            title="Sinkronisasi ringkasan laporan"
          >
            <RotateCw size={14} className={syncing ? "animate-spin text-brand-orange" : ""} />
            <span className="hidden sm:inline">Sinkronkan</span>
          </button>
        </div>
      </motion.div>

      {/* Quick Navigation Pills */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Pesanan", sub: "Kelola order", icon: ShoppingBag, feature: "orders" },
          { label: "Booking", sub: "Titipan masuk", icon: PackageCheck, feature: "preorders" },
          { label: "Kas", sub: "Buku kas", icon: Wallet, feature: "cash" },
        ].map((action) => (
          <button
            key={action.feature}
            onClick={() => onOpenFeature(action.feature)}
            className="group flex items-center justify-between gap-2 rounded-xl border border-surface-border bg-white px-3 py-2.5 text-left shadow-xs transition-all hover:border-brand-navy/30 hover:shadow-sm active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-navy/5 text-brand-navy group-hover:bg-brand-navy group-hover:text-white transition-colors">
                <action.icon size={15} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-brand-navyDark truncate">{action.label}</div>
                <div className="hidden sm:block text-[10px] font-medium text-slate-400 truncate">{action.sub}</div>
              </div>
            </div>
            <ArrowRight size={13} className="hidden sm:block shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-navy" />
          </button>
        ))}
      </div>

      <YenWatchCard />

      {/* Loading/error states never render a failed read as an empty database. */}
      {(data.orders.error || data.active.error || data.recent.error) && (
        <div role="alert" className="rounded-card border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {[data.orders.error, data.active.error, data.recent.error].filter(Boolean).map(message => <p key={message}>{message}</p>)}
          <button onClick={data.retry} className="mt-2 min-h-[44px] rounded-input bg-white px-4 font-bold text-brand-navy">Coba lagi</button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        {KPI_CARDS.map((card, index) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: index * 0.04 }}
          >
            <StatCard {...card} />
          </motion.div>
        ))}
      </div>

      {/* Status Pills */}
      {reportReady ? <StatusPills counts={statusCounts} totalCount={kpi.totalOrders} unpaidSummary={unpaidSummary} /> : (
        <Card><p role="status" className="text-sm text-slate-500">{data.orders.loading ? "Memuat status pesanan..." : "Status pesanan belum tersedia."}</p></Card>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 items-start">

        {/* Chart (2/3) */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="xl:col-span-2"
        >
          <Card className="xl:sticky xl:top-4">
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="eyebrow text-brand-orange">Laporan</p>
                <h3 className="mt-0.5 text-sm font-extrabold text-brand-navyDark">Analisis Keuangan</h3>
                <p className="mt-0.5 text-xs text-slate-500">Transaksi dan profit per bulan · {chartCurrency}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div role="group" aria-label="Mata uang grafik" className="flex rounded-input border border-surface-border p-1">
                  {(["IDR", "JPY"] as const).map(currency => (
                    <button key={currency} aria-pressed={chartCurrency === currency} onClick={() => setChartCurrency(currency)}
                      className={`min-h-[32px] rounded-lg px-2.5 text-xs font-bold ${chartCurrency === currency ? "bg-brand-navy text-white" : "text-brand-navy"}`}>
                      {currency}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-4 text-[10px] font-bold text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-1.5 w-3 rounded-full bg-brand-navyLight" />
                    Transaksi
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-1.5 w-3 rounded-full bg-brand-orange" />
                    Profit
                  </span>
                </div>
              </div>
            </div>

            <div className="h-[240px] sm:h-[280px] xl:h-[320px]">
              {!reportReady ? (
                <div role="status" className="flex h-full items-center justify-center text-sm text-slate-500">{data.orders.loading ? "Memuat analisis keuangan..." : "Analisis keuangan belum tersedia."}</div>
              ) : !(chartCurrency === "IDR" ? kpi.hasIdr : kpi.hasJpy) ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-300 py-8">
                  <div className="w-16 h-16 rounded-2xl bg-slate-50 flex items-center justify-center border border-slate-100 mb-4 text-slate-400">
                    <Activity size={26} className="opacity-50 text-brand-navy" />
                  </div>
                  <h4 className="font-bold text-slate-700 text-sm tracking-tight">Belum Ada Transaksi {chartCurrency}</h4>
                  <p className="text-xs text-slate-400 max-w-[320px] mt-1.5 leading-relaxed text-center font-medium">
                    Tidak ada pesanan {chartCurrency} pada periode terpilih. Pilih mata uang atau periode lain.
                  </p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={monthlyData} margin={{ top: 5, right: 5, left: -15, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gradRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#154574" stopOpacity={0.22} />
                        <stop offset="100%" stopColor="#154574" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gradProfit" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#F26522" stopOpacity={0.14} />
                        <stop offset="100%" stopColor="#F26522" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#94a3b8", fontSize: 11, fontWeight: 500 }}
                      dy={8}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 }).format(v)}
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                    />
                    <Tooltip content={<CustomTooltip />} cursor={{ stroke: "#e2e8f0", strokeWidth: 1 }} />
                    <Area
                      type="monotone"
                      dataKey={chartCurrency === "IDR" ? "revIdr" : "revJpy"}
                      name={`Transaksi (${chartCurrency})`}
                      stroke="#154574"
                      strokeWidth={2.5}
                      fill="url(#gradRevenue)"
                      dot={false}
                      activeDot={{ r: 5, fill: "#154574", stroke: "#fff", strokeWidth: 2 }}
                    />
                    <Area
                      type="monotone"
                      dataKey={chartCurrency === "IDR" ? "profIdr" : "profJpy"}
                      name={`Profit (${chartCurrency})`}
                      stroke="#F26522"
                      strokeWidth={2.5}
                      fill="url(#gradProfit)"
                      dot={false}
                      activeDot={{ r: 5, fill: "#F26522", stroke: "#fff", strokeWidth: 2 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
        </motion.div>

        {/* Right column (1/3) */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex flex-col gap-3"
        >
          {/* Recent Orders */}
          <Card className="overflow-hidden !p-0">
            <div className="flex items-center justify-between border-b border-surface-border/80 px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-[10px] bg-brand-mist">
                  <ShoppingBag size={13} className="text-brand-navy" />
                </div>
                <h3 className="text-sm font-extrabold text-brand-navyDark">Pesanan Terbaru</h3>
              </div>
              <button
                onClick={onSeeAllOrders}
                className="flex items-center gap-1 text-xs font-semibold text-brand-navy hover:text-brand-navyLight transition-colors"
              >
                Lihat Semua <ChevronRight size={13} />
              </button>
            </div>

            <p className="px-4 pt-3 text-xs text-slate-500">8 pesanan terbaru · Semua periode</p>
            <div className="divide-y divide-surface-border">
              {data.recent.loading || data.recent.error ? (
                <p role="status" className="px-4 py-6 text-center text-sm text-slate-500">{data.recent.loading ? "Memuat pesanan terbaru..." : "Daftar pesanan belum tersedia."}</p>
              ) : data.recent.rows.length === 0 ? (
                <div className="py-6 flex flex-col items-center text-slate-300">
                  <ShoppingBag size={28} className="mb-2 opacity-40" />
                  <p className="text-xs text-slate-400">Belum ada pesanan</p>
                </div>
              ) : (
                data.recent.rows.map((order) => {
                  const isDone = DONE_SET.has(order.status);
                  const d = compute(order, unitPrice);
                  return (
                    <div key={order.id} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-brand-mist/40">
                      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-xs font-extrabold ${isDone ? "bg-slate-100 text-slate-500" : "bg-brand-mist text-brand-navy"}`}>
                        {(order.namaPelanggan || "?").charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-700 truncate">{order.namaPelanggan || "Umum"}</p>
                        <p className="text-[10px] text-slate-400 truncate mt-0.5">{order.namaBarang || "-"}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-slate-800 flex items-center justify-end gap-1.5">
                          {d.currency === "JPY" ? <FlagJP /> : <FlagID />}
                          <span>{formatCurrency(d.totalPembayaran, d.currency)}</span>
                        </div>
                        <Badge variant="neutral" dot className={isDone ? "" : "!text-brand-orange"}>
                          {STATUS_CONFIG[order.status]?.label || order.status || "Belum Bayar"}
                        </Badge>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>

        </motion.div>
      </div>
    </div>
  );
}

export function DashboardPage({
  onToast, onSeeAllOrders, setActiveFeature, onRecalculateStats,
}: {
  onToast: (message: string, type?: "success" | "error") => void;
  onSeeAllOrders: () => void;
  setActiveFeature: (v: string) => void;
  onRecalculateStats: () => Promise<void> | void;
}) {
  const { user } = useAuth();
  const { unitPrice } = useSettings();
  const [customerCount, setCustomerCount] = useState<number | null>(null);
  const [customersLoading, setCustomersLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getCustomerCount()
      .then((count) => { if (active) setCustomerCount(count); })
      .catch((err: unknown) => console.error("Gagal memuat jumlah pelanggan:", err))
      .finally(() => { if (active) setCustomersLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div className="min-h-screen bg-surface-base font-sans text-slate-800">
      <DashboardView
        unitPrice={unitPrice}
        userName={user?.displayName || user?.email?.split("@")[0] || "Admin"}
        customerCount={customerCount}
        customersLoading={customersLoading}
        onToast={onToast}
        onSeeAllOrders={onSeeAllOrders}
        onRecalculate={onRecalculateStats}
        onOpenFeature={setActiveFeature}
      />
    </div>
  );
}
