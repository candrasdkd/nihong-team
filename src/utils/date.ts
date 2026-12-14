// src/utils/date.ts
// Utilitas tanggal: tanggal lokal, rentang bulan, dan normalisasi string tanggal.
import { MONTHS_ID_LONG, parseSafeDate } from "./format";
/** Tanggal hari ini (zona waktu lokal perangkat) dalam format YYYY-MM-DD. */
export const todayStr = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const monthKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/**
 * Format tanggal panjang bahasa Indonesia: "5 November 2025".
 * String `YYYY-MM-DD` dibedah langsung (tanpa `new Date("YYYY-MM-DD")`) agar
 * tidak bergeser satu hari di zona waktu tertentu. Input tidak valid tidak melempar error.
 */
export function formatLongDateId(value?: string | number | Date | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(typeof value === "string" ? value.trim() : "");
  if (match) {
    const month = MONTHS_ID_LONG[Number(match[2]) - 1];
    if (month) return `${Number(match[3])} ${month} ${match[1]}`;
  }
  const date = parseSafeDate(value);
  if (!date) return value ? String(value) : "-";
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

export function normalizeTanggalString(v?: string) {
  if (!v) return "";
  // Jika sudah 'yyyy-MM-dd' biarkan
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date(v);
  if (!Number.isNaN(d.getTime())) return toInputDate(d);
  return String(v); // fallback apa adanya (range bisa tidak akurat jika bukan yyyy-MM-dd)
}

export function toInputDate(d: Date) {
  const iso = new Date(
    d.getTime() - d.getTimezoneOffset() * 60000,
  ).toISOString();
  return iso.slice(0, 10);
}
export function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
export function endOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}
