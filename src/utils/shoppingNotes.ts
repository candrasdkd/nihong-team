// Logika murni untuk daftar catatan belanja (tanpa Firebase).
import type { ShoppingNote } from "../services/shoppingNotesFirebase";

const SHOPPING_NOTE_NAME_COLLATOR = new Intl.Collator("id-ID", { numeric: true, sensitivity: "base" });

export type ShoppingNoteCustomerGroup = { key: string; customerName: string; notes: ShoppingNote[] };

/** Kelompokkan catatan per pelanggan; barang di tiap kelompok diurut berdasarkan nama. */
export function groupShoppingNotesByCustomer(notes: ShoppingNote[]): ShoppingNoteCustomerGroup[] {
  const groups = new Map<string, ShoppingNoteCustomerGroup>();

  for (const note of notes) {
    const customerName = note.pelanggan?.nama.trim() || "Tanpa pelanggan";
    const customerId = note.pelanggan?.id;
    const key = customerId
      ? `customer:${customerId}`
      : note.pelanggan?.nama.trim()
        ? `name:${customerName.toLocaleLowerCase("id-ID")}`
        : "customer:none";
    const existing = groups.get(key);
    if (existing) {
      existing.notes.push(note);
    } else {
      groups.set(key, { key, customerName, notes: [note] });
    }
  }

  return Array.from(groups.values()).map((group) => ({
    ...group,
    notes: [...group.notes].sort((left, right) => (
      SHOPPING_NOTE_NAME_COLLATOR.compare(left.namaBarang, right.namaBarang)
      || left.id.localeCompare(right.id)
    )),
  }));
}
