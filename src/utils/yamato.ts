// Tarif dasar Yamato Takkyubin, pembayaran tunai (JPY termasuk pajak).
// Sumber resmi: https://www.kuronekoyamato.co.jp/ytc/search/estimate/ichiran.html
// Snapshot tarif diverifikasi pada 13 Oktober 2026.
// Tarif dapat berubah; perbarui yamatoRates.ts dari tabel resmi bila Yamato merevisi tarif.
import { CASH_RATES_BY_ORIGIN } from "./yamatoRates";

export const YAMATO_REGIONS = ["北海道", "北東北", "南東北", "関東", "信越", "北陸", "中部", "関西", "中国", "四国", "九州", "沖縄"] as const;
export type YamatoRegion = (typeof YAMATO_REGIONS)[number];

export const YAMATO_PREFECTURE_ZONES = {
  "Hokkaido": "北海道",
  "Aomori": "北東北",
  "Akita": "北東北",
  "Iwate": "北東北",
  "Miyagi": "南東北",
  "Yamagata": "南東北",
  "Fukushima": "南東北",
  "Ibaraki": "関東",
  "Tochigi": "関東",
  "Gunma": "関東",
  "Saitama": "関東",
  "Chiba": "関東",
  "Tokyo": "関東",
  "Kanagawa": "関東",
  "Yamanashi": "関東",
  "Niigata": "信越",
  "Nagano": "信越",
  "Toyama": "北陸",
  "Ishikawa": "北陸",
  "Fukui": "北陸",
  "Shizuoka": "中部",
  "Aichi": "中部",
  "Mie": "中部",
  "Gifu": "中部",
  "Osaka": "関西",
  "Kyoto": "関西",
  "Shiga": "関西",
  "Nara": "関西",
  "Wakayama": "関西",
  "Hyogo": "関西",
  "Okayama": "中国",
  "Hiroshima": "中国",
  "Yamaguchi": "中国",
  "Tottori": "中国",
  "Shimane": "中国",
  "Kagawa": "四国",
  "Tokushima": "四国",
  "Ehime": "四国",
  "Kochi": "四国",
  "Fukuoka": "九州",
  "Saga": "九州",
  "Nagasaki": "九州",
  "Kumamoto": "九州",
  "Oita": "九州",
  "Miyazaki": "九州",
  "Kagoshima": "九州",
  "Okinawa": "沖縄"
} as const satisfies Record<string, YamatoRegion>;
export type YamatoPrefecture = keyof typeof YAMATO_PREFECTURE_ZONES;
export const YAMATO_PREFECTURES = Object.keys(YAMATO_PREFECTURE_ZONES) as YamatoPrefecture[];

const WEIGHT_SIZE_BANDS = [
  { size: 60, maxWeightKg: 2 },
  { size: 80, maxWeightKg: 5 },
  { size: 100, maxWeightKg: 10 },
  { size: 120, maxWeightKg: 15 },
  { size: 140, maxWeightKg: 20 },
  { size: 160, maxWeightKg: 25 },
  { size: 180, maxWeightKg: 30 },
] as const;

export interface YamatoEstimate {
  size: number;
  maxWeightKg: number;
  amountYen: number;
  originRegion: YamatoRegion;
  destinationRegion: YamatoRegion;
  usesSamePrefectureRate: boolean;
}

export function estimateYamatoByRouteAndWeight(
  origin: YamatoPrefecture,
  destination: YamatoPrefecture,
  weightKg: number,
): YamatoEstimate | null {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 30) return null;

  const band = WEIGHT_SIZE_BANDS.find(({ maxWeightKg }) => weightKg <= maxWeightKg);
  if (!band) return null;

  const originRegion = YAMATO_PREFECTURE_ZONES[origin];
  const destinationRegion = YAMATO_PREFECTURE_ZONES[destination];
  const rateRow = CASH_RATES_BY_ORIGIN[originRegion][
    String(band.size) as "60" | "80" | "100" | "120" | "140" | "160" | "180" | "200"
  ];
  const destinationIndex = YAMATO_REGIONS.indexOf(destinationRegion);
  const usesSamePrefectureRate = origin === destination;
  const amountYen = usesSamePrefectureRate
    ? (rateRow[0] ?? rateRow[destinationIndex + 1])
    : rateRow[destinationIndex + 1];

  if (amountYen == null) return null;

  return {
    size: band.size,
    maxWeightKg: band.maxWeightKg,
    amountYen,
    originRegion,
    destinationRegion,
    usesSamePrefectureRate,
  };
}
