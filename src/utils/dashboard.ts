import type { OrderDoc, OrderStatus, PeriodType } from "../types";
import { storedOrderTotals } from "./orderRepairs";
import { formatLongDateId, monthKey, todayStr } from "./date";
import { formatCurrency } from "./format";

export function dashboardRange(period: PeriodType, today: string) {
  const [year, month, day] = today.split("-").map(Number);
  const from = period === "30d"
    ? new Date(year, month - 1, day - 29)
    : new Date(year, month - 1 - (period === "3m" ? 2 : 11), 1);
  return { from: todayStr(from), to: today };
}

/** Satu batang grafik: satu hari (periode 30 hari) atau satu bulan. */
export type DashboardBucket = { key: string; label: string; shortLabel: string; count: number; revIdr: number; revJpy: number; profIdr: number; profJpy: number };

/** 30 hari digambar per hari; kalau per bulan hanya jadi dua batang, dan bulan pertamanya tidak utuh. */
export const dashboardBucketUnit = (period: PeriodType): "day" | "month" => (period === "30d" ? "day" : "month");

export function summarizeDashboard(orders: OrderDoc[], range: { from: string; to: string }, unit: "day" | "month" = "month") {
  const statusCounts: Record<OrderStatus, number> = { "Belum Membayar": 0, "DP Terbayar": 0, "Selesai": 0 };
  const buckets = new Map<string, DashboardBucket>();
  const daily = unit === "day";
  const [year, month, day] = range.from.split("-").map(Number);
  for (const date = new Date(year, month - 1, daily ? day : 1); todayStr(date) <= range.to; daily ? date.setDate(date.getDate() + 1) : date.setMonth(date.getMonth() + 1)) {
    const key = daily ? todayStr(date) : monthKey(date);
    buckets.set(key, {
      key,
      label: daily ? formatLongDateId(key) : date.toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
      shortLabel: date.toLocaleDateString("id-ID", daily ? { day: "numeric", month: "short" } : { month: "short" }),
      count: 0, revIdr: 0, revJpy: 0, profIdr: 0, profJpy: 0,
    });
  }
  const kpi = { revIdr: 0, revJpy: 0, profIdr: 0, profJpy: 0, totalOrders: 0, activeOrders: 0, hasIdr: false, hasJpy: false };
  for (const row of orders) {
    if (row.tanggal < range.from || row.tanggal > range.to) continue;
    const bucket = buckets.get(daily ? row.tanggal : row.tanggal.slice(0, 7));
    if (!bucket) continue;
    const totals = storedOrderTotals(row);
    const yen = row.tipeNominal === "JPY";
    const revenue = yen ? "revJpy" : "revIdr", profit = yen ? "profJpy" : "profIdr";
    kpi[yen ? "hasJpy" : "hasIdr"] = true;
    kpi[revenue] += totals.totalPembayaran;
    kpi[profit] += totals.totalKeuntungan;
    kpi.totalOrders++;
    bucket[revenue] += totals.totalPembayaran;
    bucket[profit] += totals.totalKeuntungan;
    bucket.count++;
    if (Object.prototype.hasOwnProperty.call(statusCounts, row.status)) statusCounts[row.status]++;
  }
  kpi.activeOrders = statusCounts["Belum Membayar"] + statusCounts["DP Terbayar"];
  return { kpi, statusCounts, chartData: [...buckets.values()] };
}

/** Pesanan belum lunas dari semua periode; nominal hanya untuk yang belum membayar sama sekali. */
export function summarizeActiveOrders(orders: OrderDoc[]) {
  const summary = { count: 0, idr: 0, jpy: 0, hasIdr: false, hasJpy: false };
  for (const row of orders) {
    if (row.status !== "Belum Membayar" && row.status !== "DP Terbayar") continue;
    summary.count++;
    if (row.status !== "Belum Membayar") continue;
    const yen = row.tipeNominal === "JPY";
    summary[yen ? "hasJpy" : "hasIdr"] = true;
    summary[yen ? "jpy" : "idr"] += storedOrderTotals(row).totalPembayaran;
  }
  return summary;
}

// Currency visibility depends on the orders' currency, never on profit's sign.
export function dashboardMoney(idr: number, jpy: number, hasIdr: boolean, hasJpy: boolean) {
  return {
    value: hasIdr || !hasJpy ? formatCurrency(idr, "IDR") : formatCurrency(jpy, "JPY"),
    sub: hasIdr && hasJpy ? formatCurrency(jpy, "JPY") : undefined,
  };
}
