import type { ExtendedOrder, OrderDoc } from "../types";
// src/utils/orderPricing.ts
/**
 * Kalkulator harga pesanan.
 *
 * Tagihan ke pelanggan = (bagasi dalam yen + barang dalam yen) × kurs tagihan
 *                        + barang yang harganya dalam rupiah.
 * Modal dihitung dengan kurs modal (kurs hari ini saat pesanan disimpan),
 * jadi selisih kurs tagihan dan kurs modal menjadi "untung kurs".
 *
 * Semua hasil dipetakan ke 4 kolom harga lama (hargaJastip, hargaJastipMarkup,
 * hargaOngkir, hargaOngkirMarkup) dalam rupiah, sehingga laporan, ringkasan
 * bulanan, dan pembayaran tetap bekerja seperti sebelumnya.
 */

export type PricingRoute = "JEPANG - INDO" | "INDO - JEPANG" | "Lainnya";
export type PricingCurrency = "JPY" | "IDR";
export type WeightRounding = 0 | 0.5 | 1;
export type RateMode = "hariIni" | "tetap" | "custom";
export type TariffMode = "standar" | "custom";
/** Kurs jastiper: ikut kurs hari ini, atau kurs sendiri dari jastiper (per trip). */
export type JastiperRateMode = "hariIni" | "custom";

export interface PricingItem {
  nama: string;
  harga: number;
  mataUang: PricingCurrency;
}

export interface PricingStandards {
  /** Tarif standar per kg Jepang → Indonesia (yen). */
  tarifJepangIndo: number;
  /** Tarif standar per kg Indonesia → Jepang (yen). */
  tarifIndoJepang: number;
  /** Kurs tetap yang sering dipakai untuk tagihan. */
  kursTetap: number;
}

export const DEFAULT_PRICING_STANDARDS: PricingStandards = {
  tarifJepangIndo: 1400,
  tarifIndoJepang: 1200,
  kursTetap: 115,
};

export interface PricingInput {
  arah: PricingRoute;
  tarifMode: TariffMode;
  /** Dipakai jika tarifMode = custom, atau arah = Lainnya. */
  tarifCustomYen: number;
  beratTimbang: number;
  pembulatan: WeightRounding;
  barang: PricingItem[];
  kursMode: RateMode;
  /** Kurs yang dipakai untuk menagih pelanggan (sudah di-resolve dari kursMode). */
  kursTagih: number;
  /** Kurs jastiper untuk menghitung modal (yang dibayar ke jastiper dalam yen). */
  kursModal: number;
  /** Asal kurs jastiper; absen pada pesanan lama = kurs hari ini. */
  kursJastiperMode?: JastiperRateMode;
  /** Tarif yang dibayar ke jastiper per kg. */
  tarifModal: number;
  tarifModalMataUang: PricingCurrency;
}

/** Rincian yang disimpan di dokumen pesanan (field `pricing`). */
export interface OrderPricing extends PricingInput {
  versi: 1;
  tarifJualYen: number;
  beratDitagih: number;
  totalYen: number;
  totalRupiahBarang: number;
  /** True jika dihitung otomatis saat jadwal ditutup; hilang setelah admin menyimpan ulang lewat kalkulator. */
  otomatis?: boolean;
}

/** Kebiasaan harga per pelanggan, disimpan di dokumen customer. */
export interface CustomerPricingDefaults {
  pembulatan: WeightRounding;
  kursMode: RateMode;
  kursCustom?: number;
  tarifMode: TariffMode;
  tarifCustomYen?: number;
  tarifModal?: number;
  tarifModalMataUang?: PricingCurrency;
}

const finite = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Membulatkan berat ke atas ke kelipatan 0,5 kg atau 1 kg; 0 = tidak dibulatkan. */
export function roundWeight(kg: number, step: WeightRounding): number {
  const w = Math.max(0, finite(kg));
  if (!step) return Math.round(w * 100) / 100;
  // Toleransi kecil supaya 6.5 tidak menjadi 7 karena galat floating point.
  return Math.ceil(w / step - 1e-9) * step + 0; // + 0 mengubah -0 menjadi 0
}

export function standardTariff(arah: PricingRoute, s: PricingStandards): number | null {
  if (arah === "JEPANG - INDO") return s.tarifJepangIndo;
  if (arah === "INDO - JEPANG") return s.tarifIndoJepang;
  return null;
}

/** Tarif jual per kg (yen) yang benar-benar dipakai. Rute "Lainnya" selalu memakai tarif custom. */
export function resolveTariff(input: Pick<PricingInput, "arah" | "tarifMode" | "tarifCustomYen">, s: PricingStandards): number {
  const std = standardTariff(input.arah, s);
  if (input.tarifMode === "custom" || std === null) return Math.max(0, finite(input.tarifCustomYen));
  return std;
}

export interface PricingResult {
  tarifJualYen: number;
  beratDitagih: number;
  bagasiYen: number;
  barangYen: number;
  barangRupiah: number;
  totalYen: number;
  /** Total tagihan ke pelanggan (rupiah). */
  total: number;
  modal: number;
  untung: number;
  untungBagasi: number;
  untungKurs: number;
  /** Nilai untuk 4 kolom harga lama, dalam rupiah bulat. */
  hargaJastip: number;
  hargaJastipMarkup: number;
  hargaOngkir: number;
  hargaOngkirMarkup: number;
}

export function computePricing(input: PricingInput, s: PricingStandards): PricingResult {
  const tarifJualYen = resolveTariff(input, s);
  const beratDitagih = roundWeight(input.beratTimbang, input.pembulatan);
  const kursTagih = Math.max(0, finite(input.kursTagih));
  const kursModal = Math.max(0, finite(input.kursModal));

  const barang = input.barang.filter((b) => finite(b.harga) > 0);
  const barangYen = barang.filter((b) => b.mataUang === "JPY").reduce((a, b) => a + finite(b.harga), 0);
  const barangRupiah = barang.filter((b) => b.mataUang === "IDR").reduce((a, b) => a + finite(b.harga), 0);
  const bagasiYen = beratDitagih * tarifJualYen;
  const totalYen = bagasiYen + barangYen;

  const hargaJastipMarkup = Math.round(barangYen * kursTagih + barangRupiah);
  const hargaJastip = Math.round(barangYen * kursModal + barangRupiah);
  const hargaOngkirMarkup = Math.round(bagasiYen * kursTagih);
  const tarifModal = Math.max(0, finite(input.tarifModal));
  const hargaOngkir = Math.round(
    beratDitagih * tarifModal * (input.tarifModalMataUang === "JPY" ? kursModal : 1),
  );

  const total = hargaJastipMarkup + hargaOngkirMarkup;
  const modal = hargaJastip + hargaOngkir;
  const untungKurs = Math.round(totalYen * (kursTagih - kursModal));
  const untung = total - modal;

  return {
    tarifJualYen,
    beratDitagih,
    bagasiYen,
    barangYen,
    barangRupiah,
    totalYen,
    total,
    modal,
    untung,
    untungKurs,
    untungBagasi: untung - untungKurs,
    hargaJastip,
    hargaJastipMarkup,
    hargaOngkir,
    hargaOngkirMarkup,
  };
}

export function buildOrderPricing(input: PricingInput, result: PricingResult): OrderPricing {
  return {
    ...input,
    barang: input.barang
      .map((b) => ({ nama: b.nama.trim(), harga: Math.max(0, finite(b.harga)), mataUang: b.mataUang }))
      .filter((b) => b.nama),
    versi: 1,
    tarifJualYen: result.tarifJualYen,
    beratDitagih: result.beratDitagih,
    totalYen: result.totalYen,
    totalRupiahBarang: result.barangRupiah,
  };
}

export function pricingDefaultsFrom(input: PricingInput): CustomerPricingDefaults {
  return {
    pembulatan: input.pembulatan,
    kursMode: input.kursMode,
    ...(input.kursMode === "custom" ? { kursCustom: finite(input.kursTagih) } : {}),
    tarifMode: input.arah === "Lainnya" ? "custom" : input.tarifMode,
    ...(input.tarifMode === "custom" || input.arah === "Lainnya" ? { tarifCustomYen: finite(input.tarifCustomYen) } : {}),
    tarifModal: finite(input.tarifModal),
    tarifModalMataUang: input.tarifModalMataUang,
  };
}

/** Membaca standar harga dari dokumen settings, dengan fallback nilai bawaan. */
export function readPricingStandards(data: Record<string, unknown> | null | undefined): PricingStandards {
  const pick = (key: keyof PricingStandards) => {
    const v = Number(data?.[key]);
    return Number.isFinite(v) && v > 0 ? v : DEFAULT_PRICING_STANDARDS[key];
  };
  return { tarifJepangIndo: pick("tarifJepangIndo"), tarifIndoJepang: pick("tarifIndoJepang"), kursTetap: pick("kursTetap") };
}

export function normalizeRoute(value: string | undefined | null): PricingRoute {
  const v = String(value || "").toUpperCase().replace(/\s+/g, " ").trim();
  if (v === "JEPANG - INDO" || v === "JEPANG-INDO") return "JEPANG - INDO";
  if (v === "INDO - JEPANG" || v === "INDO-JEPANG") return "INDO - JEPANG";
  if (v.startsWith("JEPANG") || v.startsWith("JAPAN") || v.startsWith("JP")) return "JEPANG - INDO";
  if (v.startsWith("INDO") || v.startsWith("ID")) return "INDO - JEPANG";
  return "Lainnya";
}

/** Pesanan tanpa harga jual (mis. hasil pindah otomatis booking) perlu dicek admin. */
export function needsPriceCheck(order: { hargaJastipMarkup?: unknown; hargaOngkirMarkup?: unknown; totalPembayaran?: unknown }): boolean {
  const total = finite(order.hargaJastipMarkup) + finite(order.hargaOngkirMarkup);
  return total <= 0 && finite(order.totalPembayaran) <= 0;
}

export interface AutoBookingPricingArgs {
  rute: string;
  totalKg: number;
  itemNames: string[];
  /** Kebiasaan harga pelanggan dari pesanan terakhirnya. */
  defaults?: CustomerPricingDefaults;
  standards: PricingStandards;
  /** Kurs JPY→IDR hari ini; null jika tidak bisa diambil. */
  liveRate: number | null;
  /** Fee jastiper per kg dari jadwal (rupiah). */
  feeJastiperIdr?: number;
  /** Kurs jastiper dari jadwal; 0/absen = ikut kurs hari ini. */
  kursJastiper?: number;
}

/**
 * Harga bagasi untuk booking yang dipindah otomatis saat jadwal ditutup.
 * Memakai tarif standar atau kebiasaan pelanggan; harga barang dibiarkan kosong.
 * Mengembalikan null jika tarif atau kurs tidak bisa ditentukan, sehingga
 * pesanan tetap Rp 0 dan ditandai "Cek harga".
 */
export function autoBookingPricing(a: AutoBookingPricingArgs): { pricing: OrderPricing; result: PricingResult } | null {
  const beratTimbang = Math.max(0, finite(a.totalKg));
  if (beratTimbang <= 0) return null;
  const d = a.defaults;
  const arah = normalizeRoute(a.rute);
  const tarifMode: TariffMode = d?.tarifMode ?? "standar";
  const tarifCustomYen = finite(d?.tarifCustomYen);
  if (resolveTariff({ arah, tarifMode, tarifCustomYen }, a.standards) <= 0) return null;

  const live = a.liveRate && a.liveRate > 0 ? a.liveRate : null;
  const kursMode: RateMode = d?.kursMode ?? "hariIni";
  const kursTagih =
    kursMode === "tetap" ? a.standards.kursTetap : kursMode === "custom" ? finite(d?.kursCustom) : live ?? 0;
  if (kursTagih <= 0) return null;

  const fee = finite(a.feeJastiperIdr);
  const kursJastiper = finite(a.kursJastiper);
  const input: PricingInput = {
    arah,
    tarifMode,
    tarifCustomYen,
    beratTimbang,
    pembulatan: d?.pembulatan ?? 0.5,
    barang: a.itemNames.map((nama) => ({ nama, harga: 0, mataUang: "JPY" as const })),
    kursMode,
    kursTagih,
    kursModal: kursJastiper > 0 ? kursJastiper : live ?? kursTagih,
    kursJastiperMode: kursJastiper > 0 ? "custom" : "hariIni",
    tarifModal: fee > 0 ? fee : finite(d?.tarifModal),
    tarifModalMataUang: fee > 0 ? "IDR" : d?.tarifModalMataUang ?? "IDR",
  };
  const result = computePricing(input, a.standards);
  return { pricing: { ...buildOrderPricing(input, result), otomatis: true }, result };
}

/**
 * Standar yang dipakai saat membuka ulang pesanan tersimpan: kurs tetap dan
 * tarif standar diambil dari nilai saat pesanan disimpan, supaya mengubah
 * pengaturan Tarif dan Kurs Standar tidak menggeser tagihan pesanan lama.
 */
export function standardsForSavedOrder(current: PricingStandards, saved: OrderPricing | null | undefined): PricingStandards {
  if (!saved) return current;
  const out = { ...current };
  if (saved.kursMode === "tetap" && finite(saved.kursTagih) > 0) out.kursTetap = finite(saved.kursTagih);
  if (saved.tarifMode === "standar" && finite(saved.tarifJualYen) > 0) {
    if (saved.arah === "JEPANG - INDO") out.tarifJepangIndo = finite(saved.tarifJualYen);
    if (saved.arah === "INDO - JEPANG") out.tarifIndoJepang = finite(saved.tarifJualYen);
  }
  return out;
}

// ---- Kalkulasi per pesanan ----
export function ceilKg(jumlahKg?: number) {
  return Math.ceil(Number(jumlahKg ?? 0) * 2) / 2;
}

export function computeDerived(input: Partial<OrderDoc>, unitPrice: number) {
  const kgCeil = ceilKg(input.jumlahKg);
  const baseOngkir =
    typeof input.hargaOngkir === "number"
      ? input.hargaOngkir
      : kgCeil * unitPrice;
  const baseJastip = Number(input.hargaJastip ?? 0);
  const jastipMarkup = Number(input.hargaJastipMarkup ?? 0);
  const ongkirMarkup = Number(input.hargaOngkirMarkup ?? 0);
  const totalPembayaran = jastipMarkup + ongkirMarkup;
  const totalKeuntungan =
    jastipMarkup + ongkirMarkup - (baseOngkir + baseJastip);
  return {
    kgCeil,
    baseOngkir,
    baseJastip,
    jastipMarkup,
    ongkirMarkup,
    totalPembayaran,
    totalKeuntungan,
  };
}

export const compute = (o: ExtendedOrder, unitPrice: number) => {
  const kg = Math.ceil(Number(o.jumlahKg ?? 0) * 2) / 2;
  // Ambil currency dari order, default ke IDR jika tidak ada
  const currency = o.tipeNominal || "IDR";

  const baseOngkir =
    typeof o.hargaOngkir === "number" ? o.hargaOngkir : kg * unitPrice;
  const jastipMarkup = Number(o.hargaJastipMarkup ?? 0);
  const baseJastip = Number(o.hargaJastip ?? 0);
  const ongkirMarkup = Number(o.hargaOngkirMarkup ?? 0);

  const totalPembayaran = jastipMarkup + ongkirMarkup;
  const totalKeuntungan =
    jastipMarkup + ongkirMarkup - (baseOngkir + baseJastip);

  return {
    kg,
    baseJastip,
    jastipMarkup,
    baseOngkir,
    ongkirMarkup,
    totalPembayaran,
    totalKeuntungan,
    currency,
  };
};
