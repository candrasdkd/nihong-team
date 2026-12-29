import { useEffect, useMemo, useState } from "react";
import { RotateCw } from "lucide-react";
import { useAuth } from "../context/authContext";
import { useSettings } from "../context/settingsContext";
import { useDashboardData } from "../hooks/useDashboardData";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { getCustomerCount } from "../services/customersFirebase";
import type { PeriodType } from "../types";
import { dashboardBucketUnit, summarizeActiveOrders, summarizeDashboard } from "../utils/dashboard";
import { CustomerCountCard } from "../components/Dashboard/CustomerCountCard";
import { FinanceCard, type ChartCurrency } from "../components/Dashboard/FinanceCard";
import { OrderStatusCard } from "../components/Dashboard/OrderStatusCard";
import { ReceivableCard } from "../components/Dashboard/ReceivableCard";
import { RecentOrdersCard } from "../components/Dashboard/RecentOrdersCard";
import { YenWatchCard } from "../components/Dashboard/YenWatchCard";
import { ActionMenu } from "../components/ui/ActionMenu";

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

const PERIOD_OPTIONS: { label: string; value: PeriodType }[] = [
  { label: "30 hari", value: "30d" },
  { label: "3 bulan", value: "3m" },
  { label: "1 tahun", value: "12m" },
];

function DashboardView({
  unitPrice, userName, customerCount, customersLoading, onToast, onSeeAllOrders, onRecalculate, onOpenFeature,
}: {
  unitPrice: number;
  userName: string;
  /** null jika jumlah pelanggan gagal dimuat. */
  customerCount: number | null;
  customersLoading: boolean;
  onToast: (message: string, type?: "success" | "error") => void;
  onSeeAllOrders: () => void;
  onRecalculate: () => Promise<void> | void;
  onOpenFeature: (feature: string) => void;
}) {
  const [period, setPeriod] = useState<PeriodType>("12m");
  const [chosenCurrency, setChosenCurrency] = useState<ChartCurrency>("IDR");
  const [syncing, setSyncing] = useState(false);
  const reduceMotion = useReducedMotion();
  const data = useDashboardData(period);
  const { chartData, kpi, statusCounts } = useMemo(
    () => summarizeDashboard(data.orders.rows, data.range, dashboardBucketUnit(period)),
    [data.orders.rows, data.range, period],
  );
  const activeSummary = useMemo(() => summarizeActiveOrders(data.active.rows), [data.active.rows]);
  const activeReady = !data.active.loading && !data.active.error;
  const reportReady = !data.orders.loading && !data.orders.error;
  // Kalau periode ini hanya punya satu mata uang, grafiknya langsung memakai mata uang itu.
  const chartCurrency: ChartCurrency = kpi.hasIdr && kpi.hasJpy ? chosenCurrency : kpi.hasJpy ? "JPY" : "IDR";
  const errors = [data.orders.error, data.active.error, data.recent.error].filter(Boolean);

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

  return (
    <div className="page-container space-y-3 pb-24 sm:space-y-4 sm:pb-8">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-bold tracking-tight text-brand-navy sm:text-2xl">{getGreeting()}, {userName}</h2>
          <p className="mt-0.5 text-sm text-slate-500">{formatDate()}</p>
        </div>
        <div role="group" aria-label="Periode ringkasan" className="order-last flex w-full rounded-input border border-surface-border bg-white p-1 lg:order-none lg:w-auto">
          {PERIOD_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setPeriod(option.value)}
              aria-pressed={period === option.value}
              className={`min-h-10 flex-1 rounded-lg px-4 text-sm font-semibold transition-colors lg:min-h-9 lg:flex-none ${period === option.value ? "bg-brand-navy text-white" : "text-slate-600 hover:text-brand-navy"}`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <ActionMenu
          label="Aksi lainnya"
          busy={syncing}
          items={[{ label: "Hitung ulang ringkasan", icon: RotateCw, onSelect: () => void handleSync(), disabled: syncing }]}
        />
      </header>

      {/* Gagal memuat tidak pernah ditampilkan sebagai data kosong. */}
      {errors.length > 0 && (
        <div role="alert" className="rounded-card border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {errors.map((message) => <p key={message}>{message}</p>)}
          <button type="button" onClick={data.retry} className="mt-2 min-h-[44px] rounded-input bg-white px-4 font-semibold text-brand-navy">Coba lagi</button>
        </div>
      )}

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <FinanceCard
            loading={data.orders.loading}
            ready={reportReady}
            range={data.range}
            totals={kpi}
            buckets={chartData}
            currency={chartCurrency}
            onCurrencyChange={setChosenCurrency}
            animate={!reduceMotion}
          />
        </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-1 lg:grid-rows-[auto_1fr_auto]">
          <ReceivableCard loading={data.active.loading} ready={activeReady} summary={activeSummary} onOpen={onSeeAllOrders} />
          <YenWatchCard />
          <div className="sm:col-span-2 lg:col-span-1">
            <CustomerCountCard loading={customersLoading} count={customerCount} onOpen={() => onOpenFeature("customers")} />
          </div>
        </div>
        {/* Di ponsel dan tablet, status tampil sebelum daftar pesanan yang panjang. */}
        <div className="min-w-0 lg:order-last">
          <OrderStatusCard loading={data.orders.loading} ready={reportReady} counts={statusCounts} total={kpi.totalOrders} />
        </div>
        <div className="min-w-0 lg:col-span-2">
          <RecentOrdersCard loading={data.recent.loading} error={Boolean(data.recent.error)} orders={data.recent.rows} unitPrice={unitPrice} onSeeAll={onSeeAllOrders} />
        </div>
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
