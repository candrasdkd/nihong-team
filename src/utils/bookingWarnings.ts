// src/utils/bookingWarnings.ts
/**
 * Peringatan sebelum menyimpan booking: kapasitas jadwal terlampaui,
 * jadwal sudah ditutup, atau sudah lewat tanggal last drop.
 * Peringatan tidak memblokir; admin tetap bisa menyimpan setelah konfirmasi.
 */

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/** Memformat YYYY-MM-DD menjadi "25 September 2026" tanpa risiko geser zona waktu. */
export function formatLongDate(ymd: string | undefined | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || "").trim());
  if (!m) return String(ymd || "-");
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : String(ymd);
}

export function localYmd(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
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
