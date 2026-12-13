// src/utils/exportExcelLazy.ts
/**
 * Pembungkus export Excel yang memuat library xlsx (~1 MB) hanya saat tombol
 * export ditekan, supaya halaman Pesanan dan Kas tidak ikut berat saat dibuka.
 */
type ExcelModule = typeof import("./exportExcel");

export async function exportOrdersToExcel(...args: Parameters<ExcelModule["exportOrdersToExcel"]>) {
  const mod = await import("./exportExcel");
  return mod.exportOrdersToExcel(...args);
}

export async function exportLedgerToExcel(...args: Parameters<ExcelModule["exportLedgerToExcel"]>) {
  const mod = await import("./exportExcel");
  return mod.exportLedgerToExcel(...args);
}
