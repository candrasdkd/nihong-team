// Japan Post Letter Pack: amplop A4 bertarif tetap untuk seluruh Jepang.
// Sumber resmi: https://www.post.japanpost.jp/service/letterpack/
// Tarif dapat berubah; perbarui LETTER_PACK_OPTIONS bila Japan Post merevisinya.

export const LETTER_PACK_ENVELOPE_CM = { long: 34, short: 24.8 } as const;
export const LETTER_PACK_MAX_WEIGHT_KG = 4;
export const LETTER_PACK_LIGHT_MAX_THICKNESS_CM = 3;

export const LETTER_PACK_OPTIONS = {
  light: { label: "Letter Pack Light", priceYen: 430, delivery: "Dikirim ke kotak surat" },
  plus: { label: "Letter Pack Plus", priceYen: 600, delivery: "Diantar langsung, perlu tanda terima" },
} as const;
export type LetterPackType = keyof typeof LETTER_PACK_OPTIONS;

export interface LetterPackParcel {
  weightKg: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
}

/** "unknown": belum bisa dipastikan karena dimensi belum diisi. */
export interface LetterPackCheck {
  status: "ok" | "no" | "unknown";
  note: string;
}

const positive = (value?: number) => typeof value === "number" && Number.isFinite(value) && value > 0;

/** Cek kelayakan satu jenis Letter Pack dari berat dan (bila ada) dimensi paket. */
export function checkLetterPack(type: LetterPackType, parcel: LetterPackParcel): LetterPackCheck {
  if (!Number.isFinite(parcel.weightKg) || parcel.weightKg <= 0) {
    return { status: "unknown", note: "Isi berat paket dulu." };
  }
  if (parcel.weightKg > LETTER_PACK_MAX_WEIGHT_KG) {
    return { status: "no", note: `Melebihi batas ${LETTER_PACK_MAX_WEIGHT_KG} kg.` };
  }

  const hasDimensions = positive(parcel.lengthCm) && positive(parcel.widthCm) && positive(parcel.heightCm);
  if (!hasDimensions) {
    return type === "light"
      ? { status: "unknown", note: `Isi dimensi untuk memastikan tebal maksimal ${LETTER_PACK_LIGHT_MAX_THICKNESS_CM} cm.` }
      : { status: "unknown", note: "Isi dimensi untuk memastikan muat di amplop A4." };
  }

  // Sisi terpendek dianggap ketebalan; dua sisi lainnya harus muat di amplop.
  const [long, short, thickness] = [parcel.lengthCm!, parcel.widthCm!, parcel.heightCm!].sort((a, b) => b - a);
  if (long > LETTER_PACK_ENVELOPE_CM.long || short > LETTER_PACK_ENVELOPE_CM.short) {
    return { status: "no", note: `Tidak muat di amplop ${LETTER_PACK_ENVELOPE_CM.long} × ${LETTER_PACK_ENVELOPE_CM.short} cm.` };
  }
  if (type === "light") {
    return thickness > LETTER_PACK_LIGHT_MAX_THICKNESS_CM
      ? { status: "no", note: `Tebal lebih dari ${LETTER_PACK_LIGHT_MAX_THICKNESS_CM} cm.` }
      : { status: "ok", note: "Memenuhi batas berat, ukuran, dan tebal." };
  }
  return { status: "ok", note: "Tanpa batas tebal, asalkan amplop masih bisa ditutup rapat." };
}
