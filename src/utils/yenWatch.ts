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
