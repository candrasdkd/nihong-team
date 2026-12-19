// Teks estimasi ongkir domestik Jepang untuk dikirim ke pelanggan (tanpa React/Firebase).
import type { YamatoPrefecture, YamatoSizing } from "./yamato";
import { LETTER_PACK_OPTIONS, type LetterPackType } from "./letterPack";

const number = (value: number, digits = 2) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: digits }).format(value);

export function buildYamatoEstimateMessage(input: {
  origin: YamatoPrefecture;
  destination: YamatoPrefecture;
  weightKg: number;
  sizing: Extract<YamatoSizing, { ok: true }>;
  amountYen: number;
}): string {
  const { origin, destination, weightKg, sizing, amountYen } = input;
  const measured = sizing.totalCm !== null;
  const sizeLine = measured
    ? `📦 Ukuran paket: ${sizing.size} (P+L+T ${number(sizing.totalCm as number, 1)} cm, maks. ${sizing.maxWeightKg} kg)`
    : `📦 Ukuran minimum berdasarkan berat: ${sizing.size} (maks. ${sizing.maxWeightKg} kg)`;
  const disclaimer = measured
    ? "Estimasi ini memakai tarif tunai Yamato dari berat dan dimensi di atas. Ongkir final mengikuti hasil pengukuran saat paket diserahkan."
    : "Estimasi ini memakai tarif tunai Yamato dan ukuran minimum berdasarkan berat saja. Ukuran final ditentukan dari dimensi dan berat paket, sehingga ongkir dapat berubah setelah paket diukur.";
  return (
    `Halo Kak! Berikut perkiraan biaya pengiriman domestik Jepang menggunakan Yamato:\n\n` +
    `📍 Rute: ${origin} → ${destination}\n` +
    `⚖️ Berat paket: ${number(weightKg)} kg\n` +
    `${sizeLine}\n` +
    `🚚 Estimasi ongkir Yamato: *¥${number(amountYen, 0)}*\n\n` +
    `${disclaimer} Biaya ini belum termasuk tarif handcarry.`
  );
}

export function buildLetterPackEstimateMessage(input: { type: LetterPackType; weightKg: number }): string {
  const option = LETTER_PACK_OPTIONS[input.type];
  return (
    `Halo Kak! Berikut perkiraan biaya pengiriman domestik Jepang menggunakan Japan Post Letter Pack:\n\n` +
    `📮 Jenis: ${option.label} · ${option.delivery}\n` +
    `⚖️ Berat paket: ${number(input.weightKg)} kg\n` +
    `🚚 Ongkir domestik: *¥${number(option.priceYen, 0)}* (tarif tetap seluruh Jepang)\n\n` +
    `Letter Pack hanya berlaku untuk pengiriman domestik di Jepang dan menggunakan amplop khusus Japan Post. Biaya ini belum termasuk tarif handcarry.`
  );
}
