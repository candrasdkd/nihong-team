import type { Order } from "../types";

/** Nominal DP untuk pesan tagihan: 50% dari total. */
export const dpBillAmount = (total: number) => Math.round(total * 0.5);

/**
 * Sudah dibayar dan sisa tagihan, ditentukan oleh status pesanan. Nominal DP dan pelunasan
 * tidak dicatat lagi. Pesanan lama yang masih menyimpannya tetap dikurangi selama statusnya
 * "DP Terbayar" (atau "Menunggu Pelunasan" di dokumen lama), supaya pelanggan tidak ditagih dua kali.
 */
export function getPaymentSummary(
  order: Partial<Pick<Order, "status" | "dpNominal" | "pelunasanNominal">>,
  total: number,
) {
  const recorded = Math.max(0, Number(order.dpNominal) || 0) + Math.max(0, Number(order.pelunasanNominal) || 0);
  const paid = order.status === "Selesai" ? total
    : order.status === "Belum Membayar" ? 0
    : Math.min(total, recorded);
  const remaining = Math.max(0, total - paid);
  const percent = total > 0 ? Math.floor((paid / total) * 100) : 0;
  return { paid, remaining, percent, partial: paid > 0 && remaining > 0 };
}

/** Baris tagihan untuk pesan "Barang Tiba & Pelunasan". */
export function settlementBillLine(
  order: Partial<Pick<Order, "status" | "dpNominal" | "pelunasanNominal">>,
  total: number,
  money: (amount: number) => string,
) {
  const payment = getPaymentSummary(order, total);
  if (order.status === "Selesai") return "Tagihan: *Sudah lunas*";
  if (payment.partial) return `Sisa Tagihan: *${money(payment.remaining)}*`;
  return `Total Tagihan: *${money(total)}*${order.status === "DP Terbayar" ? " (belum dikurangi DP yang sudah dibayar)" : ""}`;
}
