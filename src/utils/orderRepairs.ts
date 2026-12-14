import type { Customer } from "../types";
import { resolveOrderCustomer } from "./orders";

// Legacy rows missing source prices require review instead of inventing a zero bill.
export function storedOrderTotals(row: Record<string, unknown>) {
  /** Angka valid (≥ 0) di field itu, atau null jika tidak ada / rusak. */
  const amount = (key: string): number | null => {
    const value = row[key];
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
  };
  const jastipMarkup = amount("hargaJastipMarkup");
  const ongkirMarkup = amount("hargaOngkirMarkup");
  const jastip = amount("hargaJastip");
  const ongkir = amount("hargaOngkir");
  const hasBill = jastipMarkup !== null && ongkirMarkup !== null;
  const totalPembayaran = hasBill ? jastipMarkup + ongkirMarkup : Number(row.totalPembayaran || 0);
  const totalKeuntungan = hasBill && jastip !== null && ongkir !== null
    ? totalPembayaran - jastip - ongkir : Number(row.totalKeuntungan || 0);
  return { hasBill, totalPembayaran, totalKeuntungan };
}

export function planOrderRepair(row: Record<string, unknown>, customers: Customer[]) {
  const totals = storedOrderTotals(row);
  const patch: Record<string, unknown> = {};
  const warnings: string[] = [];
  if (totals.hasBill) {
    if (row.totalPembayaran !== totals.totalPembayaran) patch.totalPembayaran = totals.totalPembayaran;
    if (row.totalKeuntungan !== totals.totalKeuntungan) patch.totalKeuntungan = totals.totalKeuntungan;
  } else warnings.push("Harga markup tidak lengkap; nominal perlu diperiksa manual.");
  // Dokumen mentah dari Firestore; resolveOrderCustomer hanya membaca idPelanggan & namaPelanggan.
  const customer = resolveOrderCustomer({
    idPelanggan: typeof row.idPelanggan === "string" ? row.idPelanggan : undefined,
    namaPelanggan: typeof row.namaPelanggan === "string" ? row.namaPelanggan : "",
  }, customers);
  if (!row.idPelanggan && customer?.id) patch.idPelanggan = customer.id;
  if (!customer) warnings.push("Pelanggan tidak ditemukan atau namanya ganda; ID tidak diubah otomatis.");
  return { patch, warnings };
}
