

export const ORDER_STATUSES = [
  "Belum Membayar",
  "DP Terbayar",
  "Selesai",
] as const;
/** Nomor admin Nihong Jastip (kop invoice dan tombol "Hubungi Admin" di halaman publik). */
export const ADMIN_PHONE = "08157162517";
export const GRID = "rgba(0,0,0,0.06)";

export const DONE_SET = new Set(["Selesai"]);

// Shared Tailwind classes for consistent Mobile FAB (Floating Action Button) styling
export const FAB_COLOR_CLASS = "bg-slate-950 text-white shadow-slate-950/30 hover:bg-slate-900 active:bg-slate-900 border border-white/10";

// Catatan belanja
export const SHOPPING_NOTE_CATEGORIES = ["Makanan", "Minuman", "Kosmetik", "Obat", "Fashion"] as const;
export const SHOPPING_NOTE_UNITS = ["renceng", "pcs", "slop", "botol", "bungkus", "pack/pcs", "box"] as const;
