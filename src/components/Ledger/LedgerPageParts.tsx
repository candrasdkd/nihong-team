// Komponen dan helper tampilan kecil untuk halaman Buku Kas.
import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatIDR } from "../../utils/format";
import { todayStr } from "../../utils/date";
import { formatLongDateId } from "../../utils/date";
import { averageYenRate, describeYenAmount, formatYenAmount, formatYenRate, type YenBalance } from "../../utils/ledgerWallet";
import type { LedgerEntry } from "../../services/ledgerFirebase";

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

export const LedgerTableSkeleton = () => (
  <>
    {[1, 2, 3, 4, 5].map((i) => (
      <tr key={i} className="animate-pulse">
        <td className="w-12 py-4 pl-5 pr-2"><div className="h-4 w-4 rounded bg-slate-200/75" /></td>
        <td className="px-3 py-4"><div className="mb-2 h-4 w-48 rounded bg-slate-200/85" /><div className="h-3 w-20 rounded bg-slate-200/60" /></td>
        <td className="px-3 py-4"><div className="h-4 w-24 rounded bg-slate-200/70" /></td>
        <td className="px-3 py-4"><div className="ml-auto h-4 w-24 rounded bg-slate-200/85" /></td>
        <td className="w-24 py-4 pl-2 pr-5" />
      </tr>
    ))}
  </>
);

export const LedgerMobileSkeleton = () => (
  <div className="animate-pulse divide-y divide-slate-100">
    {[1, 2, 3, 4].map((i) => (
      <div key={i} className="flex items-center justify-between gap-4 px-4 py-3.5">
        <div className="flex-1 space-y-2"><div className="h-4 w-2/3 rounded bg-slate-200/85" /><div className="h-3 w-1/3 rounded bg-slate-200/60" /></div>
        <div className="h-4 w-24 rounded bg-slate-200/75" />
      </div>
    ))}
  </div>
);

// ===== Sub Components =====

/** Uang masuk hijau, uang keluar warna teks biasa; tanda + dan - tetap membedakan tanpa warna. */
export const entryTone = (row: LedgerEntry) =>
  !row.jenis && row.tipe === "Masuk" ? "text-emerald-700" : "text-slate-900";

/** Nominal satu transaksi. Transaksi yen menampilkan yen dulu, lalu nilai rupiahnya. */
export function EntryAmount({ row }: { row: LedgerEntry }) {
  const yen = describeYenAmount(row, formatIDR);
  if (!yen) return <>{row.tipe === "Masuk" ? "+" : "-"}{formatIDR(Number(row.jumlah || 0))}</>;
  return <>{yen.main}<span className="mt-0.5 block text-xs font-normal text-slate-500">{yen.sub}</span></>;
}

/** Props yang diisi Recharts ke komponen tooltip kustom. */
type ChartTooltipProps = {
  active?: boolean;
  label?: string | number;
  payload?: { name: string; value: number; color?: string }[];
};

const CustomChartTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-input bg-brand-navyDark p-3 text-xs shadow-card-hover">
      <p className="mb-2 font-medium text-slate-300">{label}</p>
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center justify-between gap-4 mb-1 last:mb-0">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-300 font-medium">{entry.name}</span>
          </div>
          <span className="font-semibold tabular-nums text-white">{formatIDR(entry.value)}</span>
        </div>
      ))}
    </div>
  );
};

function formatShortIDR(v: number) {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}M`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(0)}Jt`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}Rb`;
  return String(v);
}

type CategoryTotal = { kategori: string; total: number; tipe: "Masuk" | "Keluar" };

function CategoryBreakdown({ data }: { data: CategoryTotal[] }) {
  const [activeTab, setActiveTab] = useState<"Masuk" | "Keluar">("Keluar");
  // Tukar yen tanpa selisih bernilai 0 dan tidak perlu baris sendiri.
  const rows = useMemo(() => data.filter((d) => d.tipe === activeTab && d.total > 0), [data, activeTab]);
  const maxTotal = Math.max(...rows.map((d) => d.total), 1);

  return (
    <div>
      <div className="mb-3 flex min-h-11 items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-800">Per kategori</h3>
        <div className="flex rounded-input bg-slate-100 p-0.5">
          {(["Masuk", "Keluar"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`min-h-10 rounded-lg px-3 text-sm font-medium transition-colors sm:min-h-8 ${activeTab === tab ? "bg-white text-brand-navy shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">Belum ada data kategori</p>
      ) : (
        <ul className="space-y-3.5">
          {rows.slice(0, 5).map((d) => (
            <li key={d.kategori}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate text-slate-600">{d.kategori}</span>
                <span className="font-medium tabular-nums text-slate-900">{formatIDR(d.total)}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${activeTab === "Masuk" ? "bg-emerald-600" : "bg-brand-navy"}`} style={{ width: `${(d.total / maxTotal) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SummaryFigure({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3 sm:block sm:px-6 sm:py-4 sm:first:pl-0">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="text-right sm:text-left">
        <span className="text-base font-semibold tabular-nums text-slate-900 sm:text-xl">{formatIDR(value)}</span>
        {note && <span className="block text-xs text-slate-500">{note}</span>}
      </dd>
    </div>
  );
}

/** Isi tombol Ringkasan: total masuk dan keluar, nilai yen hari ini, grafik, dan kategori. */
export function LedgerSummaryPanel({ filtered, totalMasuk, totalKeluar, flow, wallet, todayRate, chartData, categories, partialCount }: {
  /** true = angka mengikuti filter atau pencarian yang aktif. */
  filtered: boolean;
  totalMasuk: number;
  totalKeluar: number;
  /** Bagian yen dari pemasukan dan pengeluaran di atas. */
  flow: YenBalance;
  /** Isi dompet yen saat ini; null jika belum dibuka. */
  wallet: YenBalance | null;
  /** Kurs penyedia hari ini; null jika belum termuat (jangan pakai kurs tebakan). */
  todayRate: number | null;
  chartData: { label: string; masuk: number; keluar: number }[];
  categories: CategoryTotal[];
  /** Jumlah transaksi yang sudah dimuat bila belum semuanya; null jika lengkap. */
  partialCount: number | null;
}) {
  const yenPart = (yen: number) => (yen > 0 ? `termasuk ${formatYenAmount(yen)}` : undefined);
  const recordedRate = wallet && averageYenRate(wallet);
  return (
    <section id="ledger-summary" aria-label="Ringkasan kas" className="rounded-card border border-surface-border bg-surface-card px-4 sm:px-6">
      <dl className="divide-y divide-slate-100 border-b border-slate-100 sm:flex sm:divide-x sm:divide-y-0">
        <SummaryFigure label={filtered ? "Pemasukan (filter)" : "Total pemasukan"} value={totalMasuk} note={yenPart(flow.yenMasuk)} />
        <SummaryFigure label={filtered ? "Pengeluaran (filter)" : "Total pengeluaran"} value={totalKeluar} note={yenPart(flow.yenKeluar)} />
        {wallet && wallet.yenSaldo > 0 && todayRate !== null && (
          <SummaryFigure
            label="Nilai yen hari ini"
            value={wallet.yenSaldo * todayRate}
            note={`kurs ${formatYenRate(todayRate)}${recordedRate ? `, tercatat ${formatYenRate(recordedRate)}` : ""}`}
          />
        )}
      </dl>
      <div className="grid grid-cols-1 gap-x-10 gap-y-5 py-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h3 className="text-sm font-semibold text-slate-800">Arus kas</h3>
            <div className="flex items-center gap-4 text-sm text-slate-600">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-600" />Masuk</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-brand-navy" />Keluar</span>
            </div>
          </div>
          <div className="h-52 w-full sm:h-60">
            {chartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">Tidak ada data untuk grafik</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 5, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke="#EEF1F4" vertical={false} />
                  <XAxis dataKey="label" stroke="#64748b" fontSize={12} axisLine={false} tickLine={false} dy={8} />
                  <YAxis stroke="#64748b" fontSize={12} axisLine={false} tickLine={false} tickFormatter={formatShortIDR} />
                  <Tooltip content={<CustomChartTooltip />} />
                  <Area type="monotone" dataKey="masuk" name="Pemasukan" stroke="#059669" strokeWidth={2} fill="#059669" fillOpacity={0.08} />
                  <Area type="monotone" dataKey="keluar" name="Pengeluaran" stroke="#0B2545" strokeWidth={2} fill="#0B2545" fillOpacity={0.06} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
        <CategoryBreakdown data={categories} />
      </div>
      {partialCount !== null && (
        <p className="border-t border-slate-100 py-3 text-xs text-slate-500">Grafik dan kategori dihitung dari {partialCount} transaksi yang sudah dimuat.</p>
      )}
    </section>
  );
}
