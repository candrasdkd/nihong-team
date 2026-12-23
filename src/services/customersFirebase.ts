// src/services/customersFirebase.ts
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  DocumentData,
  documentId,
  getCountFromServer,
  getDocs,
  getDocsFromServer,
  increment,
  limit,
  onSnapshot,
  orderBy,
  QueryConstraint,
  QueryDocumentSnapshot,
  query,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

import { db } from "../lib/firebase";
import { Customer } from "../types";

// Nama koleksi di Firestore untuk menyimpan data pelanggan
const COL = "customer";
const CUSTOMER_NAME_SEARCH_FIELD = "namaSearchSubstrings";

/** Store each normalized name substring so Firestore can do case-insensitive contains search. */
function buildNameSearchSubstrings(name: string): string[] {
  const characters = Array.from(name.trim().toUpperCase());
  const substrings = new Set<string>();

  for (let start = 0; start < characters.length; start += 1) {
    for (let end = start + 1; end <= characters.length; end += 1) {
      substrings.add(characters.slice(start, end).join(""));
    }
  }

  return [...substrings];
}

export type CustomerProfileFilter = "all" | "wa" | "complete";

export interface CustomerPageOptions {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData>;
  search?: string;
  profileFilter?: CustomerProfileFilter;
}

export interface CustomerPageResult {
  rows: Customer[];
  cursor?: QueryDocumentSnapshot<DocumentData>;
  hasMore: boolean;
}

/** Load a single customer page. Search matches any case-insensitive name substring. */
export async function getCustomersPage({
  pageSize = 15,
  cursor,
  search = "",
  profileFilter = "all",
}: CustomerPageOptions = {}): Promise<CustomerPageResult> {
  const constraints: QueryConstraint[] = [];
  const keyword = search.trim().toUpperCase();

  if (profileFilter === "wa" || profileFilter === "complete") {
    constraints.push(where("telpon", ">", ""));
  }
  if (profileFilter === "complete") {
    constraints.push(where("alamat", ">", ""));
  }
  if (keyword) {
    constraints.push(where(CUSTOMER_NAME_SEARCH_FIELD, "array-contains", keyword));
  }

  // Inequality filters must lead the ordering; name is the final stable sort.
  if (profileFilter === "complete") {
    constraints.push(orderBy("telpon"), orderBy("alamat"), orderBy("nama"), orderBy(documentId()));
  } else if (profileFilter === "wa") {
    constraints.push(orderBy("telpon"), orderBy("nama"), orderBy(documentId()));
  } else {
    constraints.push(orderBy("nama"), orderBy(documentId()));
  }

  if (cursor) constraints.push(startAfter(cursor));
  // Fetch one look-ahead document so the UI can disable Next on the last page.
  constraints.push(limit(pageSize + 1));

  const snapshot = await getDocsFromServer(query(collection(db, COL), ...constraints));
  const pageDocs = snapshot.docs.slice(0, pageSize);
  return {
    rows: pageDocs.map((item) => ({ ...item.data(), id: item.id }) as Customer),
    cursor: pageDocs[pageDocs.length - 1],
    hasMore: snapshot.docs.length > pageSize,
  };
}

/** Jumlah pelanggan tanpa mengunduh isi koleksinya. */
export async function getCustomerCount() {
  return (await getCountFromServer(collection(db, COL))).data().count;
}

/** Aggregate counts keep the CRM summary accurate without downloading every customer. */
export async function getCustomerMetrics() {
  const customers = collection(db, COL);
  const [total, wa, complete] = await Promise.all([
    getCountFromServer(customers),
    getCountFromServer(query(customers, where("telpon", ">", ""))),
    getCountFromServer(query(
      customers,
      where("telpon", ">", ""),
      where("alamat", ">", ""),
    )),
  ]);

  return {
    total: total.data().count,
    wa: wa.data().count,
    complete: complete.data().count,
  };
}

/** Check duplicate names in Firestore, independent of the currently loaded page. */
export async function customerNameExists(name: string, excludeId?: string) {
  const normalizedName = name.trim().toUpperCase();
  if (!normalizedName) return false;

  const snapshot = await getDocs(query(
    collection(db, COL),
    where("nama", "==", normalizedName),
    limit(2),
  ));
  return snapshot.docs.some((item) => item.id !== excludeId);
}

/**
 * Mendengarkan data pelanggan secara real-time dari Firestore.
 * Data diurutkan berdasarkan alfabet nama pelanggan (A-Z).
 * 
 * @param cb - Callback function yang menerima list data pelanggan terupdate.
 */
export function listenCustomers(cb: (rows: Customer[]) => void) {
  const q = query(collection(db, COL), orderBy("nama"));
  return onSnapshot(q, (snap) => {
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as DocumentData),
    })) as Customer[];
    cb(rows);
  });
}

/**
 * Menambahkan data pelanggan baru ke Firestore.
 * Nama pelanggan otomatis dikonversi menjadi HURUF KAPITAL (Uppercase) untuk standarisasi pencarian.
 * 
 * @param data - Object data pelanggan tanpa field ID dan timestamps.
 */
export async function addCustomer(
  data: Omit<Customer, "id" | "createdAt" | "updatedAt">,
) {
  const nama = data.nama.toUpperCase().trim(); // Standarisasi nama agar seragam
  const cleanData: Record<string, unknown> = {
    ...data,
    nama,
    [CUSTOMER_NAME_SEARCH_FIELD]: buildNameSearchSubstrings(nama),
  };

  // Hapus properti bernilai undefined agar tidak menyebabkan error di Firestore
  Object.keys(cleanData).forEach((key) => {
    if (cleanData[key] === undefined) {
      delete cleanData[key];
    }
  });

  const ref = await addDoc(collection(db, COL), {
    ...cleanData,
    createdAt: serverTimestamp(), // Menggunakan timestamp server agar presisi
    updatedAt: serverTimestamp(),
  });
  return { id: ref.id, ...cleanData } as Customer;
}

/**
 * Memperbarui data profil pelanggan yang sudah ada di Firestore.
 * 
 * @param id - ID dokumen pelanggan yang akan diperbarui.
 * @param data - Data parsial pelanggan yang diubah.
 */
export async function updateCustomer(
  id: string,
  data: Partial<Omit<Customer, "id" | "createdAt">>,
  /** `syncCopies`: perbarui juga salinan nama/telepon di pesanan dan booking pelanggan ini. */
  opts?: { syncCopies?: boolean },
) {
  const cleanData: Record<string, unknown> = { ...data };
  if (data.nama) {
    const nama = data.nama.toUpperCase().trim();
    cleanData.nama = nama;
    cleanData[CUSTOMER_NAME_SEARCH_FIELD] = buildNameSearchSubstrings(nama);
  }

  // Hapus properti bernilai undefined agar tidak menyebabkan error di Firestore
  Object.keys(cleanData).forEach((key) => {
    if (cleanData[key] === undefined) {
      delete cleanData[key];
    }
  });

  const customerUpdate = { ...cleanData, updatedAt: serverTimestamp() };
  if (!opts?.syncCopies) {
    await updateDoc(doc(db, COL, id), customerUpdate);
    return { syncedOrders: 0, syncedBookings: 0, syncedNotes: 0 };
  }

  // Pesanan dan booking menyimpan salinan nama (booking juga telepon) yang dipakai
  // daftar, invoice, dan pencarian. Pesanan lama tanpa idPelanggan tidak bisa dikenali.
  const nama = typeof cleanData.nama === "string" ? cleanData.nama : undefined;
  const telpon = typeof data.telpon === "string" ? data.telpon : undefined;
  const [orders, bookings, notes] = await Promise.all([
    getDocsFromServer(query(collection(db, "orders"), where("idPelanggan", "==", id))),
    getDocsFromServer(query(collection(db, "pre_orders"), where("idPelanggan", "==", id))),
    getDocsFromServer(query(collection(db, "shopping_notes"), where("pelanggan.id", "==", id))),
  ]);
  const writes: Array<{ ref: (typeof orders.docs)[number]["ref"]; patch: Record<string, unknown> }> = [];
  let syncedOrders = 0;
  for (const order of orders.docs) {
    if (nama === undefined || order.data().namaPelanggan === nama) continue;
    // Revisi dinaikkan agar form pesanan yang sedang terbuka tidak menyimpan nama lama.
    writes.push({ ref: order.ref, patch: { namaPelanggan: nama, revision: increment(1), updatedAt: serverTimestamp() } });
    syncedOrders += 1;
  }
  let syncedBookings = 0;
  for (const booking of bookings.docs) {
    const patch: Record<string, unknown> = {};
    if (nama !== undefined && booking.data().namaPelanggan !== nama) patch.namaPelanggan = nama;
    if (telpon !== undefined && (booking.data().noTelponPelanggan || "") !== telpon) patch.noTelponPelanggan = telpon;
    if (!Object.keys(patch).length) continue;
    writes.push({ ref: booking.ref, patch: { ...patch, updatedAt: Date.now() } });
    syncedBookings += 1;
  }
  // Catatan belanja mengelompokkan barang dengan salinan nama pelanggan.
  let syncedNotes = 0;
  for (const note of notes.docs) {
    if (nama === undefined || note.data().pelanggan?.nama === nama) continue;
    writes.push({ ref: note.ref, patch: { pelanggan: { id, nama }, updatedAt: serverTimestamp() } });
    syncedNotes += 1;
  }

  // Batch Firestore maksimal 500 operasi; pelanggan diperbarui di batch pertama.
  const BATCH_LIMIT = 450;
  for (let start = 0; start < writes.length || start === 0; start += BATCH_LIMIT) {
    const batch = writeBatch(db);
    if (start === 0) {
      batch.update(doc(db, COL, id), customerUpdate);
      if (syncedOrders) batch.set(doc(db, "metadata", "orders_revision"), { revision: increment(1) }, { merge: true });
    }
    for (const entry of writes.slice(start, start + BATCH_LIMIT)) batch.update(entry.ref, entry.patch);
    await batch.commit();
  }
  return { syncedOrders, syncedBookings, syncedNotes };
}

/**
 * Menghapus data pelanggan dari database Firestore.
 * 
 * @param id - ID dokumen pelanggan yang akan dihapus.
 */
export async function deleteCustomer(id: string) {
  // Pesanan dan booking menunjuk pelanggan lewat idPelanggan; menghapusnya membuat
  // nomor WhatsApp tidak ditemukan dan link produk/alamat pelanggan itu mati.
  const [orders, bookings] = await Promise.all([
    getCountFromServer(query(collection(db, "orders"), where("idPelanggan", "==", id))),
    getCountFromServer(query(collection(db, "pre_orders"), where("idPelanggan", "==", id))),
  ]);
  const orderCount = orders.data().count, bookingCount = bookings.data().count;
  if (orderCount || bookingCount) {
    const parts = [orderCount && `${orderCount} pesanan`, bookingCount && `${bookingCount} booking`].filter(Boolean);
    throw new Error(`Pelanggan ini masih punya ${parts.join(" dan ")}, jadi tidak bisa dihapus.`);
  }
  await deleteDoc(doc(db, COL, id));
}

/**
 * Menghapus data alamat pengiriman (Jepang atau Indonesia) dari profil pelanggan.
 *
 * @param id - ID dokumen pelanggan.
 * @param country - Negara tujuan pengiriman yang akan dihapus: 'japan' atau 'indonesia'.
 */
export async function clearCustomerDeliveryAddress(
  id: string,
  country: "japan" | "indonesia",
) {
  const field =
    country === "japan"
      ? "alamatPengirimanJepang"
      : "alamatPengirimanIndonesia";
  await updateDoc(doc(db, COL, id), {
    [field]: deleteField(),
    updatedAt: serverTimestamp(),
  });
}
