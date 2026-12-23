import type { PreOrderItem } from "../types";

export interface CustomerProductDraft {
  originalIndex: number | null;
  namaBarang: string;
}

export function productRevision(items: PreOrderItem[]) {
  return JSON.stringify(items.map(item => [item.namaBarang, item.kategori || "", item.catatan || "", !!item.checked]));
}

export function productDrafts(items: PreOrderItem[]): CustomerProductDraft[] {
  return items.map((item, originalIndex) => ({
    originalIndex, namaBarang: item.namaBarang,
  }));
}

/** Batas di sini sama dengan customerItemsValid di firestore/firestore.rules. */
export const MAX_PRODUCTS = 100;
/** Barang lama yang boleh diganti nama atau dihapus dalam satu kali simpan. */
export const MAX_CHANGED_PRODUCTS = 40;
/** Barang lama yang berubah + barang baru/berubah dalam satu kali simpan (ganti nama dihitung dua). */
export const MAX_PRODUCT_CHANGES = 100;

/** Whitelist customer edits; checklist status and other item metadata stay owned by admin. */
export function applyCustomerProducts(
  current: PreOrderItem[],
  expectedRevision: string,
  drafts: CustomerProductDraft[],
): PreOrderItem[] {
  if (productRevision(current) !== expectedRevision) {
    throw new Error("Produk telah diperbarui. Muat data terbaru sebelum menyimpan kembali.");
  }
  if (!Array.isArray(drafts) || drafts.length < 1 || drafts.length > MAX_PRODUCTS) {
    throw new Error(`Isi minimal 1 dan maksimal ${MAX_PRODUCTS} produk.`);
  }
  const seen = new Set<number>();
  let unchanged = 0;
  const result = drafts.map(draft => {
    if (!draft || typeof draft !== "object") throw new Error("Data produk tidak valid.");
    const index = draft.originalIndex;
    if (index !== null && (!Number.isInteger(index) || index < 0 || index >= current.length || seen.has(index))) {
      throw new Error("Data produk tidak valid. Muat data terbaru.");
    }
    if (index !== null) seen.add(index);
    const original = index === null ? undefined : current[index];
    // Completed products cannot be renamed, removed, or have their status reset.
    if (original?.checked) { unchanged++; return { ...original }; }
    const field = (value: unknown, max: number) => {
      if (typeof value !== "string" || value.trim().length > max) throw new Error("Detail produk terlalu panjang atau tidak valid.");
      return value.trim();
    };
    const namaBarang = field(draft.namaBarang, 200);
    if (!namaBarang) throw new Error("Nama setiap produk wajib diisi.");
    // Barang yang tidak diubah disimpan apa adanya.
    if (original && original.namaBarang === namaBarang) { unchanged++; return { ...original }; }
    return {
      ...original, namaBarang,
      kategori: original?.kategori || "", catatan: original?.catatan || "",
      checked: !!original?.checked,
    };
  });
  if (current.some((item, index) => item.checked && !seen.has(index))) {
    throw new Error("Produk yang sudah selesai tidak dapat dihapus.");
  }
  const gone = current.length - unchanged;
  const added = result.length - unchanged;
  if (gone > MAX_CHANGED_PRODUCTS || gone + added > MAX_PRODUCT_CHANGES) {
    throw new Error(`Terlalu banyak perubahan sekaligus. Ubah atau hapus maksimal ${MAX_CHANGED_PRODUCTS} produk, simpan, lalu lanjutkan.`);
  }
  return result;
}
