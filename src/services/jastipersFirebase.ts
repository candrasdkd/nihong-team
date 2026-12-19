// src/services/jastipersFirebase.ts
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  getCountFromServer,
  getDocsFromServer,
  where,
  limit,
  startAfter,
  writeBatch,
} from "firebase/firestore";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { Jastiper } from "../types";

// Nama koleksi Firestore untuk data Jastiper
const COL = "jastipers";

export type JastiperProfileFilter = "all" | "complete" | "needs";
export type JastiperPageCursor = QueryDocumentSnapshot<DocumentData>;

const isProfileComplete = (jastiper: Jastiper) =>
  Boolean(jastiper.noTelpon?.trim()) && Boolean(jastiper.alamat?.trim());

function matchesProfileFilter(jastiper: Jastiper, profileFilter: JastiperProfileFilter) {
  if (profileFilter === "complete") return isProfileComplete(jastiper);
  if (profileFilter === "needs") return !isProfileComplete(jastiper);
  return true;
}

function buildJastiperListQuery() {
  // Firestore uses the document ID as a stable tie-breaker for equal names.
  return query(collection(db, COL), orderBy("nama"));
}

/** Fetch one server page in stable name order, scanning candidates for profile filters. */
export async function getJastipersPage(
  profileFilter: JastiperProfileFilter = "all",
  pageSize = 15,
  cursor?: JastiperPageCursor,
) {
  const matches: Array<{ row: Jastiper; snapshot: JastiperPageCursor }> = [];
  let scanCursor = cursor;
  let exhausted = false;

  while (!exhausted && matches.length <= pageSize) {
    const constraints = [];
    if (scanCursor) constraints.push(startAfter(scanCursor));
    constraints.push(limit(pageSize + 1));
    const snapshot = await getDocsFromServer(query(buildJastiperListQuery(), ...constraints));

    if (snapshot.empty) {
      exhausted = true;
      break;
    }

    for (const item of snapshot.docs) {
      const row = { id: item.id, ...item.data() } as Jastiper;
      if (matchesProfileFilter(row, profileFilter)) matches.push({ row, snapshot: item });
      if (matches.length > pageSize) break;
    }

    scanCursor = snapshot.docs[snapshot.docs.length - 1];
    exhausted = snapshot.docs.length < pageSize + 1;
  }

  const hasMore = matches.length > pageSize;
  const pageMatches = matches.slice(0, pageSize);
  return {
    rows: pageMatches.map(({ row }) => row),
    cursor: hasMore ? pageMatches[pageMatches.length - 1]?.snapshot : undefined,
    hasMore,
  };
}

/** Full active profile scope for substring search, which Firestore cannot query directly. */
export async function fetchJastipers(profileFilter: JastiperProfileFilter = "all") {
  const snapshot = await getDocsFromServer(buildJastiperListQuery());
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }) as Jastiper)
    .filter((jastiper) => matchesProfileFilter(jastiper, profileFilter));
}

/** Keep summary cards accurate without downloading the entire jastiper collection. */
export async function getJastiperMetrics() {
  const collectionRef = collection(db, COL);
  const [total, contact, complete] = await Promise.all([
    getCountFromServer(collectionRef),
    getCountFromServer(query(collectionRef, where("noTelpon", ">", ""))),
    getCountFromServer(query(
      collectionRef,
      where("noTelpon", ">", ""),
      where("alamat", ">", ""),
    )),
  ]);

  return {
    total: total.data().count,
    contact: contact.data().count,
    complete: complete.data().count,
  };
}

/**
 * Mendengarkan daftar Jastiper secara real-time dari Firestore.
 * Diurutkan berdasarkan alfabet nama.
 */
export function listenJastipers(cb: (rows: Jastiper[]) => void) {
  const q = query(collection(db, COL), orderBy("nama"));
  return onSnapshot(q, (snap) => {
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as Jastiper[];
    cb(rows);
  });
}

/** Cek nama kembar langsung di Firestore, tidak bergantung pada halaman yang sedang dimuat. */
export async function jastiperNameExists(name: string, excludeId?: string) {
  const normalizedName = name.toUpperCase().trim();
  if (!normalizedName) return false;
  const snapshot = await getDocsFromServer(query(collection(db, COL), where("nama", "==", normalizedName), limit(2)));
  return snapshot.docs.some((item) => item.id !== excludeId);
}

/**
 * Menambahkan data Jastiper baru ke Firestore.
 * Nama dikonversi menjadi HURUF KAPITAL untuk konsistensi.
 */
export async function addJastiper(
  data: Omit<Jastiper, "id" | "createdAt" | "updatedAt">,
) {
  const payload = {
    ...data,
    nama: data.nama.toUpperCase().trim(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COL), payload);
  return ref.id;
}

/**
 * Memperbarui data profil Jastiper yang sudah ada.
 */
export async function updateJastiper(
  id: string,
  data: Partial<Omit<Jastiper, "id" | "createdAt">>,
  /** `syncCopies`: perbarui juga salinan nama di jadwal jastiper ini dan booking jadwal itu. */
  opts?: { syncCopies?: boolean },
) {
  const payload = { ...data, updatedAt: serverTimestamp() };
  if (payload.nama) {
    payload.nama = payload.nama.toUpperCase().trim();
  }
  if (!opts?.syncCopies || !payload.nama) {
    await updateDoc(doc(db, COL, id), payload);
    return { syncedSchedules: 0, syncedBookings: 0 };
  }

  // Jadwal dan booking menyimpan salinan nama jastiper untuk daftar dan pesan WhatsApp.
  const nama = payload.nama;
  const schedules = await getDocsFromServer(query(collection(db, "departure_schedules"), where("idJastiper", "==", id)));
  const bookingSnaps = await Promise.all(schedules.docs.map((schedule) =>
    getDocsFromServer(query(collection(db, "pre_orders"), where("idJadwal", "==", schedule.id)))));
  const staleSchedules = schedules.docs.filter((item) => item.data().namaJastiper !== nama);
  const staleBookings = bookingSnaps.flatMap((snap) => snap.docs).filter((item) => item.data().namaJastiper !== nama);
  const writes = [
    ...staleSchedules.map((item) => ({ ref: item.ref, patch: { namaJastiper: nama, updatedAt: serverTimestamp() } })),
    ...staleBookings.map((item) => ({ ref: item.ref, patch: { namaJastiper: nama, updatedAt: Date.now() } })),
  ];
  // Batch Firestore maksimal 500 operasi; jastiper diperbarui di batch pertama.
  const BATCH_LIMIT = 450;
  for (let start = 0; start < writes.length || start === 0; start += BATCH_LIMIT) {
    const batch = writeBatch(db);
    if (start === 0) batch.update(doc(db, COL, id), payload);
    for (const entry of writes.slice(start, start + BATCH_LIMIT)) batch.update(entry.ref, entry.patch);
    await batch.commit();
  }
  return { syncedSchedules: staleSchedules.length, syncedBookings: staleBookings.length };
}

/**
 * Menghapus data Jastiper secara permanen dari database.
 */
export async function deleteJastiper(id: string) {
  // Jadwal menunjuk jastiper lewat idJastiper; tanpa jastipernya, jadwal tidak bisa diedit dengan benar.
  const schedules = await getCountFromServer(query(collection(db, "departure_schedules"), where("idJastiper", "==", id)));
  const scheduleCount = schedules.data().count;
  if (scheduleCount) {
    throw new Error(`Jastiper ini masih punya ${scheduleCount} jadwal, jadi tidak bisa dihapus. Hapus atau pindahkan jadwalnya dulu.`);
  }
  await deleteDoc(doc(db, COL, id));
}
