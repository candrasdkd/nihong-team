import type { Customer, ExtendedOrder } from "../types";
import { formatLongDateId } from "./date";
import { compute } from "./orderPricing";
import { formatCurrency } from "./format";
import { getPaymentSummary } from "./payment";

const customerName = (name?: string) => (name || "").trim().toLocaleUpperCase("id-ID");

// A name is a legacy fallback only when it identifies exactly one customer.
export function resolveOrderCustomer(order: Pick<ExtendedOrder, "idPelanggan" | "namaPelanggan">, customers: Customer[]) {
  if (order.idPelanggan) return customers.find(customer => customer.id === order.idPelanggan);
  const matches = customers.filter(customer => customerName(customer.nama) === customerName(order.namaPelanggan));
  return matches.length === 1 ? matches[0] : undefined;
}

export function invoiceSelectionError(items: ExtendedOrder[], customers: Customer[] = []): string | null {
  if (!items.length) return "Pilih minimal satu pesanan untuk membuat invoice.";
  if (new Set(items.map(item => item.tipeNominal || "IDR")).size > 1) return "Pisahkan invoice rupiah dan yen. Mata uang pesanan harus sama.";
  if (items.length > 1) {
    const ids = items.map(item => item.idPelanggan || resolveOrderCustomer(item, customers)?.id);
    if (ids.some(id => !id)) return "Pilih ulang pelanggan pada pesanan lama sebelum menggabungkan invoice.";
    if (new Set(ids).size !== 1) return "Pesanan harus dari pelanggan yang sama.";
  }
  return null;
}

export function summarizeInvoice(items: ExtendedOrder[], unitPrice: number) {
  if (new Set(items.map(item => item.tipeNominal || "IDR")).size > 1) throw new Error("Mata uang invoice harus sama.");
  return items.reduce((sum, item) => {
    const total = compute(item, unitPrice).totalPembayaran;
    const payment = getPaymentSummary(item, total);
    sum.subtotal += total;
    sum.paid += payment.paid;
    sum.remaining += payment.remaining;
    return sum;
  }, { subtotal: 0, paid: 0, remaining: 0, currency: items[0]?.tipeNominal || "IDR" });
}

/**
 * Menjumlahkan profit tersimpan per mata uang. Profit pesanan Yen tersimpan
 * dalam yen, jadi tidak boleh dijumlahkan dengan Rupiah.
 */
export function sumStoredProfitByCurrency(rows: Array<{ tipeNominal?: string | null; totalKeuntungan?: unknown }>) {
  let profitIdr = 0, profitJpy = 0, jpyCount = 0;
  for (const row of rows) {
    const profit = typeof row.totalKeuntungan === "number" && Number.isFinite(row.totalKeuntungan) ? row.totalKeuntungan : 0;
    if (row.tipeNominal === "JPY") { jpyCount++; profitJpy += profit; }
    else profitIdr += profit;
  }
  return { profitIdr, profitJpy, jpyCount };
}

export type OrderFilters = { q?: string; status?: string; currency?: "" | "IDR" | "JPY"; from?: string; to?: string };
export function filterOrders(orders: ExtendedOrder[], filters: OrderFilters) {
  const text = (filters.q || "").trim().toLocaleLowerCase("id-ID");
  return orders.filter(order => (!filters.status || order.status === filters.status)
    && (!filters.currency || (order.tipeNominal || "IDR") === filters.currency)
    && (!filters.from || order.tanggal >= filters.from)
    && (!filters.to || order.tanggal <= filters.to)
    && (!text || [order.no, order.namaBarang, order.namaPelanggan, order.catatan].some(value => String(value || "").toLocaleLowerCase("id-ID").includes(text))));
}

export function buildUnpaidRecap(orders: ExtendedOrder[], unitPrice: number, date = new Date()): string | null {
  const unpaid = orders.filter(order => order.status !== "Selesai");
  if (!unpaid.length) return null;
  const totals = new Map<string, number>();
  const lines = unpaid.map((order, index) => {
    const bill = compute(order, unitPrice);
    const payment = getPaymentSummary(order, bill.totalPembayaran);
    totals.set(bill.currency, (totals.get(bill.currency) || 0) + payment.remaining);
    const amount = payment.partial
      ? `Total: ${formatCurrency(bill.totalPembayaran, bill.currency)}, Terbayar: ${formatCurrency(payment.paid, bill.currency)}, Sisa: ${formatCurrency(payment.remaining, bill.currency)}`
      : `Tagihan: ${formatCurrency(bill.totalPembayaran, bill.currency)}${order.status === "DP Terbayar" ? " (sudah DP)" : ""}`;
    return `${index + 1}. *${order.namaPelanggan}* (${formatLongDateId(order.tanggal)}) — ${amount} (${order.namaBarang})`;
  });
  const totalLines = [...totals].map(([currency, amount]) => `• ${currency}: ${formatCurrency(amount, currency)}`).join("\n");
  return `*REKAP JASTIP BELUM LUNAS* 📦\nTanggal: ${date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}\n\n${lines.join("\n")}\n\n*Total Tagihan Belum Lunas per Mata Uang:*\n${totalLines}`;
}

/** Menjumlahkan profit, tagihan, dan berat pesanan terpilih (dipisah per mata uang). */
export function summarizeSelectedProfit(items: ExtendedOrder[], unitPrice: number) {
  return items.reduce(
    (sum, item) => {
      const d = compute(item, unitPrice);
      sum.count += 1;
      sum.totalKg += d.kg;
      if (d.currency === "JPY") {
        sum.profitJpy += d.totalKeuntungan;
        sum.revenueJpy += d.totalPembayaran;
        sum.hasJpy = true;
      } else {
        sum.profitIdr += d.totalKeuntungan;
        sum.revenueIdr += d.totalPembayaran;
        sum.hasIdr = true;
      }
      return sum;
    },
    { count: 0, totalKg: 0, profitIdr: 0, profitJpy: 0, revenueIdr: 0, revenueJpy: 0, hasIdr: false, hasJpy: false },
  );
}

/**
 * Daftar barang per baris. Data lama menulis beberapa barang dalam satu baris
 * dengan tanda (xN); baris seperti itu ikut dipecah.
 */
export function parseOrderItems(rawText?: string | null): string[] {
  if (!rawText) return [];
  // eslint-disable-next-line no-control-regex
  const clean = rawText.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ").trim();
  const lines = clean.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length === 1 && (clean.match(/\(x\d+\)/g) || []).length > 1) {
    const byQty = clean.split(/(?<=\))\s+(?=[A-Z0-9])/g).map(line => line.trim()).filter(Boolean);
    if (byQty.length > 1) return byQty;
  }
  return lines;
}

/** "Tas (x2)" menjadi nama "Tas" dan jumlah 2, supaya jumlahnya tampil sekali saja. */
export function splitItemQuantity(item: string): { name: string; quantity: number | null } {
  const match = /^(.*\S)\s*\(x(\d+)\)$/i.exec(item.trim());
  return match ? { name: match[1], quantity: Number(match[2]) } : { name: item.trim(), quantity: null };
}

/** Berat dengan koma desimal: 3.5 menjadi "3,5 kg". */
export const formatOrderKg = (kg: number) => `${(Math.round(kg * 10) / 10).toLocaleString("id-ID")} kg`;

/** Rute tersimpan dengan huruf besar ("JEPANG - INDO"); ditampilkan "Jepang - Indo". */
export const formatOrderRoute = (route?: string) =>
  (route || "").toLocaleLowerCase("id-ID").replace(/(^|[\s(/-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase("id-ID"));
