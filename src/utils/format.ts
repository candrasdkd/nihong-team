export type CurrencyCode = "IDR" | "JPY" | "SGD" | "MYR";

/** Nama bulan penuh bahasa Indonesia, indeks 0 = Januari. */
export const MONTHS_ID_LONG = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
] as const;

/** Singkatan bulan bahasa Indonesia, indeks 0 = Jan. */
export const MONTHS_ID_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
] as const;

/**
 * Pecahan tanggal keberangkatan untuk kartu jadwal: hari (2 digit), singkatan bulan kapital,
 * tahun, dan nama hari. "YYYY-MM-DD" dibaca sebagai tanggal lokal agar tidak bergeser zona waktu.
 */
export function departureDateParts(dateStr?: string) {
  if (!dateStr) {
    return { day: "—", month: "TANPA", year: "", dayName: "Info" };
  }
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    const year = parts[0];
    const monthIndex = parseInt(parts[1], 10) - 1;
    const day = parts[2].padStart(2, "0");
    const d = new Date(parseInt(year, 10), monthIndex, parseInt(day, 10));
    const month = MONTHS_ID_SHORT[monthIndex]?.toUpperCase() || parts[1];
    const dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const dayName = !isNaN(d.getDay()) ? dayNames[d.getDay()] : "";
    return { day, month, year, dayName };
  }

  const d = new Date(dateStr);
  if (isNaN(d.getTime())) {
    return { day: "—", month: "TGL", year: "", dayName: "" };
  }
  const day = d.getDate().toString().padStart(2, "0");
  const month = d.toLocaleDateString("id-ID", { month: "short" }).toUpperCase();
  const year = d.getFullYear().toString();
  const dayName = d.toLocaleDateString("id-ID", { weekday: "short" });
  return { day, month, year, dayName };
}

/**
 * Angka desimal dari isian teks (koma atau titik). Mengembalikan null jika kosong
 * atau tidak valid, supaya salah ketik tidak diam-diam tersimpan sebagai 0.
 */
export function parseDecimal(text: unknown): number | null {
  const raw = String(text ?? "").trim().replace(",", ".");
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export const formatIDR = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Math.round(n || 0));

const currencyFormatters: Record<CurrencyCode, (n: number) => string> = {
  IDR: (n) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(Math.round(n || 0)),
  JPY: (n) =>
    new Intl.NumberFormat("ja-JP", {
      style: "currency",
      currency: "JPY",
      minimumFractionDigits: 0,
    }).format(n || 0),
  SGD: (n) =>
    new Intl.NumberFormat("en-SG", {
      style: "currency",
      currency: "SGD",
      maximumFractionDigits: 0,
    }).format(n || 0),
  MYR: (n) =>
    new Intl.NumberFormat("ms-MY", {
      style: "currency",
      currency: "MYR",
      maximumFractionDigits: 0,
    }).format(n || 0),
};

export const formatCurrency = (val: number, currency?: string) => {
  if (currency && currency in currencyFormatters) {
    return currencyFormatters[currency as CurrencyCode](val);
  }
  return formatIDR(val);
};

export const parseSafeDate = (d: unknown): Date | null => {
  if (!d) return null;
  try {
    if (d instanceof Date) return isNaN(d.getTime()) ? null : d;
    // Firestore Timestamp (atau objek serupa dari cache/JSON).
    const ts = d as { toDate?: unknown; seconds?: unknown };
    if (typeof d === "object" && typeof ts.toDate === "function") return (ts.toDate as () => Date).call(d);
    if (typeof d === "object" && typeof ts.seconds === "number") return new Date(ts.seconds * 1000);
    if (typeof d === "number") return new Date(d);
    if (typeof d === "string") {
      // "YYYY-MM-DD" dibaca sebagai tanggal lokal; new Date() membacanya sebagai UTC.
      const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d.trim());
      if (ymd) {
        const local = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
        return isNaN(local.getTime()) ? null : local;
      }
      const parsed = new Date(d);
      return isNaN(parsed.getTime()) ? null : parsed;
    }
    return null;
  } catch {
    return null;
  }
};

export const formatDate = (d: unknown) => {
  const dateObj = parseSafeDate(d);
  if (!dateObj) return "-";
  return dateObj.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
};

export const formatDateTime = (d: unknown) => {
  const dateObj = parseSafeDate(d);
  if (!dateObj) return "-";
  const dateStr = dateObj.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  const timeStr = dateObj.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(".", ":");
  return `${dateStr} · ${timeStr}`;
};

/**
 * Membandingkan dua tanggal keberangkatan (YYYY-MM-DD) secara ascending (terdekat lebih dulu).
 * Tanggal kosong/tidak valid akan diletakkan di akhir.
 */
export function compareDepartureDates(dateA?: string | null, dateB?: string | null): number {
  const valA = dateA?.trim() || "";
  const valB = dateB?.trim() || "";
  if (!valA && !valB) return 0;
  if (!valA) return 1;
  if (!valB) return -1;
  return valA.localeCompare(valB);
}
