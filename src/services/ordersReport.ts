// src/services/ordersReport.ts
import { collection, query, where, getDocsFromServer } from "firebase/firestore";
import { db } from "../lib/firebase";
import { sumStoredProfitByCurrency } from "../utils/orders";

/**
 * Menghitung keuntungan dari koleksi 'orders' pada rentang tanggal tertentu,
 * dipakai untuk mencatat "Keuntungan Bulanan" di buku kas (Rupiah).
 *
 * Hanya pesanan Rupiah yang masuk ke `profitIdr`. Profit pesanan Yen tersimpan
 * dalam yen, jadi dilaporkan terpisah (`profitJpy`, `jpyCount`) dan tidak
 * dijumlahkan; pemanggil memberi tahu admin agar menambahkannya manual.
 *
 * @param from - Tanggal mulai, format 'YYYY-MM-DD'
 * @param to - Tanggal selesai, format 'YYYY-MM-DD'
 */
export async function calculateProfitFromOrders(from: string, to: string) {
  // Validasi input agar query range di Firestore tidak error
  if (!from || !to) {
    throw new Error("Tanggal mulai dan selesai harus diisi.");
  }

  // Rentang tanggal inklusif (perbandingan leksikografis). Dibaca dari server
  // agar angka yang masuk ke kas tidak berasal dari cache.
  const snapshot = await getDocsFromServer(query(
    collection(db, "orders"),
    where("tanggal", ">=", from),
    where("tanggal", "<=", to),
  ));
  return sumStoredProfitByCurrency(snapshot.docs.map((doc) => doc.data()));
}
