// src/utils/bookingWarnings.ts
/**
 * Peringatan sebelum menyimpan booking: kapasitas jadwal terlampaui,
 * jadwal sudah ditutup, atau sudah lewat tanggal last drop.
 * Peringatan tidak memblokir; admin tetap bisa menyimpan setelah konfirmasi.
 */

import { MONTHS_ID_LONG } from "./format";

/** Memformat YYYY-MM-DD menjadi "25 September 2026" tanpa risiko geser zona waktu. */
export function formatLongDate(ymd: string | undefined | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || "").trim());
  if (!m) return String(ymd || "-");
  const month = MONTHS_ID_LONG[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : String(ymd);
}

export function localYmd(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * Label sisa kapasitas jadwal. Saat booking melebihi kapasitas, tampilkan
 * kelebihannya ("Lebih 31.0 Kg") alih-alih "Sisa 0.0 Kg" agar overbooking terlihat.
 */
export function capacityBalanceLabel(slotKg: number, usedKg: number): {
  label: string;
  tone: "over" | "full" | "low" | "ok";
} {
  const balance = Math.round(((Number(slotKg) || 0) - (Number(usedKg) || 0)) * 10) / 10;
  if (balance < 0) return { label: `Lebih ${Math.abs(balance).toFixed(1)} Kg`, tone: "over" };
  if (balance === 0) return { label: "Penuh · Sisa 0.0 Kg", tone: "full" };
  return { label: `Sisa ${balance.toFixed(1)} Kg`, tone: balance <= 5 ? "low" : "ok" };
}

/**
 * Kelebihan berat jadwal (Kg) jika berat satu booking diganti menjadi `newKg`.
 * 0 berarti masih muat. Booking tanpa jadwal tidak punya kapasitas.
 */
export function capacityOverflowKg(
  schedule: { id: string; slotBeratKg: number },
  bookings: { id: string; totalKg: number }[],
  changedId: string,
  newKg: number,
): number {
  if (schedule.id === "__unscheduled__") return 0;
  const total = bookings.reduce(
    (sum, p) => sum + (p.id === changedId ? newKg : Number(p.totalKg) || 0),
    0,
  );
  const over = Math.round((total - (Number(schedule.slotBeratKg) || 0)) * 10) / 10;
  return over > 0 ? over : 0;
}

const kg = (n: number) => `${(Math.round(n * 100) / 100).toLocaleString("id-ID")} kg`;

export interface BookingWarningInput {
  schedule: {
    status?: string;
    slotBeratKg?: number;
    beratTerpakai?: number;
    tanggalLastDrop?: string;
  };
  /** Berat booking yang akan disimpan. */
  totalKg: number;
  /** Berat booking ini yang sudah terhitung di jadwal (saat edit di jadwal yang sama). */
  existingKgOnSchedule?: number;
  /** True jika booking baru atau dipindah ke jadwal lain. */
  isNewOnSchedule: boolean;
  today?: string;
}

export function getBookingWarnings(input: BookingWarningInput): string[] {
  const { schedule, totalKg } = input;
  const warnings: string[] = [];
  const today = input.today || localYmd();

  if (schedule.status === "Closed") {
    warnings.push("Jadwal ini sudah ditutup.");
  }

  const lastDrop = String(schedule.tanggalLastDrop || "");
  if (input.isNewOnSchedule && /^\d{4}-\d{2}-\d{2}$/.test(lastDrop) && today > lastDrop) {
    warnings.push(`Sudah lewat last drop (${formatLongDate(lastDrop)}).`);
  }

  const slot = Number(schedule.slotBeratKg) || 0;
  if (slot > 0 && totalKg > 0) {
    const usedByOthers = Math.max(0, (Number(schedule.beratTerpakai) || 0) - (input.existingKgOnSchedule || 0));
    const available = slot - usedByOthers;
    if (totalKg > available + 1e-9) {
      warnings.push(
        available > 0
          ? `Berat ${kg(totalKg)} melebihi sisa kapasitas ${kg(available)} (kapasitas ${kg(slot)}).`
          : `Kapasitas jadwal sudah penuh (${kg(usedByOthers)} dari ${kg(slot)}).`,
      );
    }
  }

  return warnings;
}
