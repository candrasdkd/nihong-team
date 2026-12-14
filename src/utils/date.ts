// src/utils/date.ts
// Utilitas tanggal: tanggal lokal, rentang bulan, dan normalisasi string tanggal.
/** Tanggal hari ini (zona waktu lokal perangkat) dalam format YYYY-MM-DD. */
export const todayStr = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const monthKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export const formatAndAddYear = (dateString: string) => {
  // 1. Buat objek Date dari string input
  const date = new Date(dateString);

  // 2. Tambahkan satu tahun ke tanggal tersebut
  date.setFullYear(date.getFullYear());

  // 3. Format tanggal ke "5 November 2025" menggunakan Intl.DateTimeFormat
  // 'id-ID' digunakan untuk memastikan nama bulan dalam Bahasa Indonesia
  const options = {
    day: "numeric" as const,
    month: "long" as const,
    year: "numeric" as const,
  };

  return new Intl.DateTimeFormat("id-ID", options).format(date);
};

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
