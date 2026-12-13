// src/utils/scheduleSummary.ts
/** Ringkasan tagihan, pembayaran, dan profit untuk satu jadwal keberangkatan. */
import type { OrderDoc } from "../types";
import { getPaymentSummary } from "./payment";
import { needsPriceCheck } from "./orderPricing";

export interface ScheduleOrdersSummary {
  count: number;
  /** Pesanan dalam yen tidak ikut dijumlahkan ke angka rupiah. */
  jpyCount: number;
  needsPrice: number;
  lunas: number;
  total: number;
  paid: number;
  remaining: number;
  profit: number;
  totalKg: number;
}

export function summarizeScheduleOrders(orders: Pick<OrderDoc,
  "tipeNominal" | "totalPembayaran" | "totalKeuntungan" | "dpNominal" | "pelunasanNominal" |
  "hargaJastipMarkup" | "hargaOngkirMarkup" | "jumlahKg">[]): ScheduleOrdersSummary {
  const s: ScheduleOrdersSummary = { count: orders.length, jpyCount: 0, needsPrice: 0, lunas: 0, total: 0, paid: 0, remaining: 0, profit: 0, totalKg: 0 };
  for (const o of orders) {
    s.totalKg += Number(o.jumlahKg) || 0;
    if (needsPriceCheck(o)) {
      s.needsPrice += 1;
      continue;
    }
    if (o.tipeNominal === "JPY") {
      s.jpyCount += 1;
      continue;
    }
    const total = Number(o.totalPembayaran) || 0;
    const pay = getPaymentSummary(o, total);
    s.total += total;
    s.paid += Math.min(pay.paid, total);
    s.remaining += pay.remaining;
    s.profit += Number(o.totalKeuntungan) || 0;
    if (pay.status === "Selesai") s.lunas += 1;
  }
  s.totalKg = Math.round(s.totalKg * 100) / 100;
  return s;
}
