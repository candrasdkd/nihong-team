// Kartu utama dashboard: omset, laba, dan grafiknya. Satu-satunya tempat kedua angka itu ditampilkan.
import { Bar, BarChart, CartesianGrid, Rectangle, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dashboardMoney, type DashboardBucket } from "../../utils/dashboard";
import { formatLongDateId } from "../../utils/date";
import { formatCurrency } from "../../utils/format";

export type ChartCurrency = "IDR" | "JPY";
type Totals = { revIdr: number; revJpy: number; profIdr: number; profJpy: number; hasIdr: boolean; hasJpy: boolean };

// Pasangan warna ini sudah diuji tetap terbedakan di atas biru tua, termasuk untuk buta warna.
const OMSET = "#4A7DB5";
const LABA = "#F26522";
const CURRENCIES = [{ value: "IDR", label: "Rupiah" }, { value: "JPY", label: "Yen" }] as const;

const compact = (value: number) => new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 }).format(value);

/** Props yang diisi Recharts ke komponen tooltip kustom. */
type ChartTooltipProps = { active?: boolean; payload?: { payload: DashboardBucket }[]; currency: ChartCurrency };

function ChartTooltip({ active, payload, currency }: ChartTooltipProps) {
  const bucket = payload?.[0]?.payload;
  if (!active || !bucket) return null;
  const idr = currency === "IDR";
  const rows = [
    { label: "Omset", color: OMSET, value: idr ? bucket.revIdr : bucket.revJpy },
    { label: "Laba", color: LABA, value: idr ? bucket.profIdr : bucket.profJpy },
  ];
  return (
    <div className="min-w-[190px] rounded-xl bg-white p-3 text-sm shadow-xl">
      <p className="mb-2 font-semibold text-brand-navy">{bucket.label}</p>
      {rows.map((row) => (
        <p key={row.label} className="flex items-center gap-2 py-0.5 text-slate-600">
          <span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: row.color }} />
          <span className="flex-1">{row.label}</span>
          <span className="font-semibold tabular-nums text-slate-900">{formatCurrency(row.value, currency)}</span>
        </p>
      ))}
    </div>
  );
}

/** Batang laba: 42% lebar batang omset, di tengahnya, karena laba adalah bagian dari omset. */
const InnerBar = ({ x = 0, width = 0, ...props }: { x?: number; width?: number }) => <Rectangle {...props} x={x + width * 0.29} width={width * 0.42} />;

/** Kotak warna di samping label sekaligus menjadi legenda grafik di bawahnya. */
function Figure({ label, color, value, sub, size }: { label: string; color: string; value: string; sub?: string; size: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-2 text-sm text-slate-300">
        <span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: color }} />
        {label}
      </dt>
      <dd className={`mt-1 break-words font-bold leading-tight tracking-tight ${value.startsWith("-") ? "text-rose-300" : "text-white"} ${size}`}>{value}</dd>
      {sub && <dd className={`mt-0.5 text-sm font-medium ${sub.startsWith("-") ? "text-rose-300" : "text-slate-300"}`}>{sub}</dd>}
    </div>
  );
}

export function FinanceCard({ loading, ready, range, totals, buckets, currency, onCurrencyChange, animate = true }: {
  loading: boolean;
  /** false saat memuat atau gagal: angka tidak pernah ditampilkan sebagai nol. */
  ready: boolean;
  range: { from: string; to: string };
  totals: Totals;
  buckets: DashboardBucket[];
  currency: ChartCurrency;
  onCurrencyChange: (currency: ChartCurrency) => void;
  animate?: boolean;
}) {
  const omset = dashboardMoney(totals.revIdr, totals.revJpy, totals.hasIdr, totals.hasJpy);
  const laba = dashboardMoney(totals.profIdr, totals.profJpy, totals.hasIdr, totals.hasJpy);
  const empty = !totals.hasIdr && !totals.hasJpy;
  const idr = currency === "IDR";
  const dense = buckets.length > 12;

  return (
    <section aria-label="Keuangan" className="flex h-full flex-col rounded-card bg-brand-navy p-4 text-white shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">Keuangan</h3>
          <p className="mt-0.5 text-sm text-slate-300">
            <span className="whitespace-nowrap">{formatLongDateId(range.from)} –</span> <span className="whitespace-nowrap">{formatLongDateId(range.to)}</span>
          </p>
        </div>
        {ready && totals.hasIdr && totals.hasJpy && (
          <div role="group" aria-label="Mata uang grafik" className="flex shrink-0 rounded-input bg-white/10 p-1">
            {CURRENCIES.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={currency === option.value}
                onClick={() => onCurrencyChange(option.value)}
                className={`min-h-9 rounded-lg px-3 text-sm font-semibold transition-colors ${currency === option.value ? "bg-white text-brand-navy" : "text-slate-200 hover:text-white"}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {ready ? (
        <dl className="mt-4 flex flex-wrap items-start gap-x-10 gap-y-3 sm:gap-x-14">
          <Figure label="Omset" color={OMSET} {...omset} size="text-[32px] sm:text-[40px]" />
          <Figure label="Laba kotor" color={LABA} {...laba} size="text-2xl sm:text-[28px] sm:mt-2.5" />
        </dl>
      ) : loading ? (
        <div role="status" className="mt-5 flex gap-10">
          <span className="sr-only">Memuat omset dan laba</span>
          <div className="h-12 w-56 animate-pulse rounded-lg bg-white/10" />
          <div className="hidden h-12 w-40 animate-pulse rounded-lg bg-white/10 sm:block" />
        </div>
      ) : (
        <p role="status" className="mt-5 text-sm text-slate-300">Omset dan laba belum tersedia.</p>
      )}

      <div className="mt-5 h-[210px] min-h-[210px] flex-1 sm:h-[230px]">
        {!ready ? (
          loading && <div aria-hidden className="h-full animate-pulse rounded-xl bg-white/5" />
        ) : empty ? (
          <div className="flex h-full flex-col items-center justify-center rounded-xl bg-white/5 px-6 text-center">
            <p className="text-sm font-semibold">Belum ada pesanan pada periode ini</p>
            <p className="mt-1 text-sm text-slate-300">Grafiknya muncul setelah ada pesanan.</p>
          </div>
        ) : (
          <>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={buckets} barCategoryGap="22%" margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.09)" />
                {/* Dua sumbu X yang sama supaya batang laba berdiri di dalam batang omset. */}
                <XAxis xAxisId="omset" dataKey="shortLabel" axisLine={false} tickLine={false} tick={{ fill: "#CBD5E1", fontSize: 12 }} dy={6} minTickGap={14} />
                <XAxis xAxisId="laba" dataKey="shortLabel" hide />
                <YAxis width={56} axisLine={false} tickLine={false} tickFormatter={compact} tick={{ fill: "#CBD5E1", fontSize: 12 }} tickCount={4} />
                <Tooltip content={<ChartTooltip currency={currency} />} cursor={{ fill: "rgba(255,255,255,0.07)" }} />
                <ReferenceLine xAxisId="omset" y={0} stroke="rgba(255,255,255,0.28)" />
                <Bar xAxisId="omset" dataKey={idr ? "revIdr" : "revJpy"} name="Omset" fill={OMSET} maxBarSize={24} radius={dense ? [2, 2, 0, 0] : [4, 4, 0, 0]} isAnimationActive={animate} animationDuration={500} />
                <Bar xAxisId="laba" dataKey={idr ? "profIdr" : "profJpy"} name="Laba" fill={LABA} maxBarSize={24} radius={dense ? [1, 1, 0, 0] : [3, 3, 0, 0]} shape={<InnerBar />} isAnimationActive={animate} animationDuration={500} />
              </BarChart>
            </ResponsiveContainer>
            <table className="sr-only">
              <caption>Omset dan laba {idr ? "rupiah" : "yen"} per {dense ? "hari" : "bulan"}</caption>
              <thead><tr><th scope="col">Periode</th><th scope="col">Omset</th><th scope="col">Laba</th></tr></thead>
              <tbody>
                {buckets.map((bucket) => (
                  <tr key={bucket.key}>
                    <th scope="row">{bucket.label}</th>
                    <td>{formatCurrency(idr ? bucket.revIdr : bucket.revJpy, currency)}</td>
                    <td>{formatCurrency(idr ? bucket.profIdr : bucket.profJpy, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </section>
  );
}
