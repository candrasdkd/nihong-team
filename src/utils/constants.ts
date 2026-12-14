

export const ORDER_STATUSES = [
  "Belum Membayar",
  "DP Terbayar",
  "Selesai",
] as const;
/** Nomor admin Nihong Jastip (kop invoice dan tombol "Hubungi Admin" di halaman publik). */
export const ADMIN_PHONE = "08157162517";
export const GRID = "rgba(0,0,0,0.06)";

export const DONE_SET = new Set(["Selesai"]);

// Catatan belanja
export const SHOPPING_NOTE_CATEGORIES = ["Makanan", "Minuman", "Kosmetik", "Obat", "Fashion"] as const;
export const SHOPPING_NOTE_UNITS = ["renceng", "pcs", "slop", "botol", "bungkus", "pack/pcs", "box"] as const;
