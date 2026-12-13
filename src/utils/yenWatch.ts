// Pantau kurs yen: 1 JPY dianggap "murah" untuk menukar Rupiah ke Yen
// bila nilainya berada di atau di bawah ambang berikut.
export const YEN_CHEAP_THRESHOLD = 112;

export interface YenRateStatus {
  isCheap: boolean;
  /** Selisih rate terhadap ambang (positif = masih di atas ambang). */
  gap: number;
}

export function evaluateYenRate(rate: number, threshold = YEN_CHEAP_THRESHOLD): YenRateStatus {
  const rounded = Math.round(rate * 100) / 100;
  return {
    isCheap: rounded <= threshold,
    gap: Math.round((rounded - threshold) * 100) / 100,
  };
}

/** Kunci tanggal lokal (YYYY-MM-DD) agar notifikasi "yen murah" hanya dikirim sekali per hari. */
export function yenAlertDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
