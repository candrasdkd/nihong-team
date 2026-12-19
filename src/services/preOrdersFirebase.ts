// src/services/preOrdersFirebase.ts
import {
  collection,
  updateDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  runTransaction,
  increment,
  getDocs,
  getDoc,
  where,
  getDocsFromServer,
  getCountFromServer,
  startAfter,
  limit as qLimit,
  documentId,
  type DocumentData,
  type QueryDocumentSnapshot,
  type QueryConstraint,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { PreOrder, PreOrderItem, PreOrderStatus } from "../types";
import { productRevision } from "../utils/bookingProducts";
import { storeDb } from "./nihongStoreFirebase";
import { autoBookingPricing, readPricingStandards, type CustomerPricingDefaults } from "../utils/orderPricing";
import { getJpyIdrRate } from "../hooks/useExchangeRate";

const COL = "pre_orders";
const isShareToken = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{48}$/.test(value);
export const ITEMS_CHANGED_MESSAGE = "Daftar barang booking ini baru saja berubah, mungkin diubah pelanggan lewat link produk. Muat ulang, lalu coba lagi.";

export type PreOrdersPageCursor = QueryDocumentSnapshot<DocumentData>;

function buildPreOrderListQuery(status?: string) {
  const constraints: QueryConstraint[] = [];
  if (status) constraints.push(where("status", "==", status));
  constraints.push(orderBy("createdAt", "desc"), orderBy(documentId(), "desc"));
  return constraints;
}

/** Fetch one server-backed booking page; a lookahead document determines hasMore. */
export async function getPreOrdersPage(
  status: string,
  pageSize = 15,
  cursor?: PreOrdersPageCursor,
) {
  const constraints = buildPreOrderListQuery(status);
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(qLimit(pageSize + 1));

  const snap = await getDocsFromServer(query(collection(db, COL), ...constraints));
  const hasMore = snap.docs.length > pageSize;
  const pageDocs = snap.docs.slice(0, pageSize);
  return {
    rows: pageDocs.map((d) => ({ id: d.id, ...d.data() }) as PreOrder),
    hasMore,
    cursor: hasMore ? pageDocs[pageDocs.length - 1] : undefined,
  };
}

/** Full status-scoped booking set for explicitly requested substring searches. */
export async function fetchPreOrders(status?: string) {
  const snap = await getDocsFromServer(query(collection(db, COL), ...buildPreOrderListQuery(status)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PreOrder);
}

export async function getPreOrderCounts() {
  const [pending, selesai] = await Promise.all([
    getCountFromServer(query(collection(db, COL), where("status", "==", "Pending"), orderBy("createdAt", "desc"))),
    getCountFromServer(query(collection(db, COL), where("status", "==", "Selesai"), orderBy("createdAt", "desc"))),
  ]);
  return { pending: pending.data().count, selesai: selesai.data().count };
}

/**
 * Mendengarkan Pre Order berdasarkan ID Jadwal tertentu.
 */
export function listenPreOrdersBySchedule(scheduleId: string, cb: (rows: PreOrder[]) => void) {
  const q = query(
    collection(db, COL),
    where("idJadwal", "==", scheduleId),
    orderBy("createdAt", "desc"),
  );
  return onSnapshot(q, (snap) => {
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as PreOrder[];
    cb(rows);
  });
}

/**
 * Membuat Pre Order baru dan memperbarui berat terpakai di Jadwal secara atomik.
 * Booking tanpa jadwal (`idJadwal` kosong, "Belum ada jastiper") tidak mengubah
 * kapasitas jadwal mana pun.
 *
 * @param data - Data Pre Order baru tanpa ID dan timestamps.
 */
export async function addPreOrder(
  data: Omit<PreOrder, "id" | "createdAt" | "updatedAt">,
) {
  const totalKg = Number(data.totalKg ?? 0);
  if (!Number.isFinite(totalKg) || totalKg < 0) {
    throw new Error("Berat booking harus nol atau lebih");
  }

  const payload = {
    ...data,
    totalKg,
    status: "Pending" as PreOrderStatus,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const ref = doc(collection(db, COL));
  if (!data.idJadwal) {
    await runTransaction(db, async (transaction) => {
      transaction.set(ref, { ...payload, idJadwal: "" });
    });
    return ref.id;
  }
  const scheduleRef = doc(db, "departure_schedules", data.idJadwal);

  await runTransaction(db, async (transaction) => {
    const scheduleSnap = await transaction.get(scheduleRef);
    if (!scheduleSnap.exists()) throw new Error("Jadwal keberangkatan tidak ditemukan");

    transaction.set(ref, payload);
    transaction.update(scheduleRef, {
      beratTerpakai: increment(totalKg),
      updatedAt: serverTimestamp(),
    });
  });

  return ref.id;
}

/**
 * Memperbarui Pre Order. Menghitung selisih berat lama vs baru untuk re-sync Jadwal.
 */
export async function updatePreOrder(
  id: string,
  data: Partial<Omit<PreOrder, "id" | "createdAt">>,
  /**
   * `expectedItems`: daftar barang yang dilihat admin saat mulai mengedit. Jika
   * `data.items` ikut disimpan dan daftar di server sudah berbeda (mis. pelanggan
   * mengubahnya lewat link publik), simpan ditolak agar perubahan itu tidak tertimpa.
   */
  opts?: { expectedItems?: PreOrderItem[] },
) {
  const docRef = doc(db, COL, id);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(docRef);
    if (!snap.exists()) throw new Error("Pre Order tidak ditemukan");

    const oldData = snap.data() as PreOrder;
    if (data.items !== undefined && opts?.expectedItems
      && productRevision(oldData.items || []) !== productRevision(opts.expectedItems)) {
      throw new Error(ITEMS_CHANGED_MESSAGE);
    }
    const oldTotalKg = Number(oldData.totalKg || 0);
    const oldScheduleId = oldData.idJadwal;
    const newTotalKg = typeof data.totalKg === "number" ? data.totalKg : oldTotalKg;
    // idJadwal "" berarti booking dipindah ke "Belum ada jastiper".
    const newScheduleId = data.idJadwal !== undefined ? data.idJadwal : oldScheduleId;
    if (!Number.isFinite(newTotalKg) || newTotalKg < 0) {
      throw new Error("Berat booking harus nol atau lebih");
    }

    const oldScheduleRef = oldScheduleId ? doc(db, "departure_schedules", oldScheduleId) : null;
    const newScheduleRef = newScheduleId ? doc(db, "departure_schedules", newScheduleId) : null;
    const oldScheduleSnap = oldScheduleRef ? await transaction.get(oldScheduleRef) : null;
    const newScheduleSnap = !newScheduleRef
      ? null
      : oldScheduleId === newScheduleId
        ? oldScheduleSnap
        : await transaction.get(newScheduleRef);
    if (newScheduleRef && !newScheduleSnap?.exists()) {
      throw new Error("Jadwal booking tidak ditemukan");
    }
    // Jadwal lama yang sudah dihapus tidak perlu (dan tidak bisa) dikurangi beratnya.
    const oldScheduleExists = Boolean(oldScheduleSnap?.exists());

    transaction.update(docRef, {
      ...data,
      totalKg: newTotalKg,
      updatedAt: Date.now(),
    });

    // Status Pending/Selesai tidak mengubah kapasitas; hanya perubahan booking yang dihitung.
    if (oldScheduleId === newScheduleId) {
      const delta = newTotalKg - oldTotalKg;
      if (delta !== 0 && oldScheduleRef && oldScheduleExists) {
        transaction.update(oldScheduleRef, {
          beratTerpakai: increment(delta),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      if (oldScheduleRef && oldScheduleExists) {
        transaction.update(oldScheduleRef, {
          beratTerpakai: increment(-oldTotalKg),
          updatedAt: serverTimestamp(),
        });
      }
      if (newScheduleRef) {
        transaction.update(newScheduleRef, {
          beratTerpakai: increment(newTotalKg),
          updatedAt: serverTimestamp(),
        });
      }
    }
  });
}

/**
 * Menghapus Pre Order dan mengembalikan berat ke Jadwal Keberangkatan.
 */
export async function deletePreOrder(id: string) {
  const docRef = doc(db, COL, id);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(docRef);
    if (!snap.exists()) return;

    const data = snap.data() as PreOrder;
    const scheduleRef = data.idJadwal ? doc(db, "departure_schedules", data.idJadwal) : null;
    const scheduleSnap = scheduleRef ? await transaction.get(scheduleRef) : null;
    // Link alamat yang sudah dipakai menyimpan alamat kiriman pelanggan, jadi dibiarkan.
    const addressLinkRef = isShareToken(data.deliveryAddressShareToken)
      ? doc(db, "delivery_address_links", data.deliveryAddressShareToken) : null;
    const addressLinkSnap = addressLinkRef ? await transaction.get(addressLinkRef) : null;

    transaction.delete(docRef);
    // Bersihkan dokumen link publik agar tidak tertinggal tanpa booking.
    if (isShareToken(data.productShareToken)) transaction.delete(doc(db, "booking_product_links", data.productShareToken));
    if (addressLinkRef && addressLinkSnap?.exists() && !addressLinkSnap.data().usedAt) transaction.delete(addressLinkRef);
    // Booking tanpa jadwal / jadwal sudah dihapus: tidak ada berat yang perlu dikembalikan.
    if (!scheduleRef || !scheduleSnap?.exists()) return;
    transaction.update(scheduleRef, {
      beratTerpakai: increment(-Number(data.totalKg || 0)),
      updatedAt: serverTimestamp(),
    });
  });
}

/**
 * Mengkonversi satu Pre Order menjadi satu Pesanan resmi (Order) di koleksi 'orders'.
 * 
 * Semua barang dalam Pre Order digabung menjadi satu Order:
 * - namaBarang = semua nama barang digabung dengan koma
 * - jumlahKg = total Kg seluruh items
 * - Harga (hargaJastip, ongkir, dll) perlu diisi admin saat konversi lewat OrderFormModal
 * 
 * Setelah konversi berhasil, status Pre Order berubah menjadi "Selesai".
 * 
 * @param preOrderId - ID Pre Order yang dikonversi
 * @param orderPayload - Data Order lengkap termasuk harga (diisi admin saat konversi)
 */
export async function convertPreOrderToOrder(
  preOrderId: string,
  orderPayload: Record<string, unknown>,
) {
  const totalPembayaran = Number(orderPayload.hargaJastipMarkup || 0) + Number(orderPayload.hargaOngkirMarkup || 0);
  const totalKeuntungan = totalPembayaran - Number(orderPayload.hargaJastip || 0) - Number(orderPayload.hargaOngkir || 0);
  const isJpy = orderPayload.tipeNominal === "JPY";
  const newOrderRef = doc(collection(db, "orders"));
  const preOrderRef = doc(db, COL, preOrderId);
  const monthKey = String(orderPayload.tanggal || "").substring(0, 7) || new Date().toISOString().substring(0, 7);
  const idPelanggan = String(orderPayload.idPelanggan || "");
  const summaryRef = doc(db, "orders_monthly_summaries", monthKey);

  const conversion = await runTransaction(db, async (transaction) => {
    const preOrderSnap = await transaction.get(preOrderRef);
    if (!preOrderSnap.exists()) throw new Error("Pre Order tidak ditemukan");
    const preOrderData = preOrderSnap.data() as PreOrder;

    if (preOrderData.status === "Selesai") {
      if (preOrderData.convertedOrderId) {
        return { orderId: preOrderData.convertedOrderId, created: false };
      }
      throw new Error("Pre Order sudah dipindahkan ke Pesanan");
    }

    // 1. Tulis dokumen Order baru
    transaction.set(newOrderRef, {
      ...orderPayload,
      // Hubungkan pesanan ke jadwal asalnya untuk ringkasan per keberangkatan.
      idJadwal: preOrderData.idJadwal || "",
      totalPembayaran, totalKeuntungan, revision: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    transaction.set(doc(db, "metadata", "orders_revision"), { revision: increment(1) }, { merge: true });

    // 2. Centang semua barang dan update status Pre Order menjadi "Selesai" secara atomik
    const updatedItems = (preOrderData.items || []).map((item) => ({
      ...item,
      checked: true,
    }));

    transaction.update(preOrderRef, {
      status: "Selesai" as PreOrderStatus,
      items: updatedItems,
      convertedOrderId: newOrderRef.id,
      updatedAt: Date.now(),
    });

    // beratTerpakai di jadwal TIDAK dikurangi saat pre-order dikonversi ke pesanan,
    // karena barang tetap ada dan kapasitas jadwal harus tetap terhitung.

    // 3. Update jumlah order bulanan di ringkasan (orderCount +1)
    transaction.set(summaryRef, {
      revenueIdr: increment(isJpy ? 0 : totalPembayaran),
      revenueJpy: increment(isJpy ? totalPembayaran : 0),
      profitIdr: increment(isJpy ? 0 : totalKeuntungan),
      profitJpy: increment(isJpy ? totalKeuntungan : 0),
      orderCount: increment(1)
    }, { merge: true });

    // 4. Update jumlah order milik customer terkait
    if (idPelanggan) {
      const customerRef = doc(db, "customer", idPelanggan);
      transaction.set(customerRef, {
        totalSpendIdr: increment(isJpy ? 0 : totalPembayaran),
        totalSpendJpy: increment(isJpy ? totalPembayaran : 0),
        orderCount: increment(1)
      }, { merge: true });
    }

    return { orderId: newOrderRef.id, created: true };
  });

  // 5. Sinkronkan status linimasa NihongStore jika PreOrder berasal dari NihongStore
  try {
    if (!conversion.created) return conversion.orderId;
    const preOrderSnap = await getDoc(preOrderRef);
    if (preOrderSnap.exists()) {
      const data = preOrderSnap.data() as PreOrder;
      if (data.nihongStoreOrderId) {
        const storeOrderRef = doc(storeDb, "nihongstore_orders", data.nihongStoreOrderId);
        const storeSnap = await getDoc(storeOrderRef);
        if (storeSnap.exists()) {
          const curTimeline = storeSnap.data().timeline || [];
          await updateDoc(storeOrderRef, {
            displayStatus: "Diproses di Jepang",
            assignedOrderId: conversion.orderId,
            timeline: [
              ...curTimeline,
              {
                status: "Diproses di Jepang",
                note: "Booking telah dikonversi menjadi pesanan resmi & sedang dibelanjakan oleh jastiper di Tokyo.",
                at: new Date().toISOString(),
              },
            ],
            updatedAt: Date.now(),
          });
        }
      }
    }
  } catch (err) {
    console.warn("Could not sync NihongStore timeline on preorder conversion:", err);
  }

  return conversion.orderId;
}

/** Lama kunci proses tutup jadwal berlaku sebelum perangkat lain boleh mengambil alih. */
export const EXPIRED_SCHEDULES_LOCK_MS = 5 * 60 * 1000;

/**
 * Menentukan apakah perangkat ini boleh menjalankan proses tutup jadwal sekarang.
 * - Sudah selesai hari ini (lastCronRunDate = hari ini) → tidak.
 * - Perangkat lain sedang memproses dan kuncinya belum kedaluwarsa → tidak.
 * - Selain itu (termasuk proses kemarin/sebelumnya yang terputus) → ya.
 */
export function canRunExpiredSchedules(data: Record<string, unknown>, todayYmd: string, nowMs: number): boolean {
  if (data.lastCronRunDate === todayYmd) return false;
  const lock = data.cronLock as { until?: unknown } | undefined;
  const lockUntil = Number(lock?.until) || 0;
  return lockUntil <= nowMs;
}

/**
 * Memeriksa dan memproses jadwal keberangkatan yang telah kadaluarsa.
 * Jadwal yang tanggal keberangkatannya < hari ini (lokal) akan ditutup,
 * dan pre-orders milik jadwal tersebut yang masih Pending akan dipindahkan ke Pesanan.
 *
 * Supaya tidak ada booking yang terlewat jika proses terputus (internet putus,
 * tab ditutup), urutannya: pindahkan semua booking dulu, baru tutup jadwalnya.
 * Tanda "sudah jalan hari ini" hanya disimpan setelah semuanya berhasil; selama
 * berjalan dipakai kunci sementara yang kedaluwarsa sendiri, jadi proses yang
 * terputus akan diulang saat aplikasi dibuka lagi. Pemindahan booking aman diulang
 * karena convertPreOrderToOrder melewati booking yang sudah Selesai.
 */
export async function checkAndProcessExpiredSchedules() {
  const d = new Date();
  const todayYmd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  // 🔒 Kunci sementara: hanya satu perangkat admin yang memproses dalam satu waktu.
  const cronRef = doc(db, "settings", "global");
  const lockId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let shouldRun = false;
  let settingsData: Record<string, unknown> = {};

  await runTransaction(db, async (transaction) => {
    const cronSnap = await transaction.get(cronRef);
    const data = cronSnap.exists() ? cronSnap.data() : {};
    settingsData = data;

    if (canRunExpiredSchedules(data, todayYmd, Date.now())) {
      shouldRun = true;
      transaction.set(cronRef, {
        cronLock: { id: lockId, until: Date.now() + EXPIRED_SCHEDULES_LOCK_MS },
        updatedAt: new Date().toISOString()
      }, { merge: true });
    }
  });

  if (!shouldRun) {
    console.log("[Auto-Close] Proses kadaluarsa sudah selesai hari ini atau sedang dijalankan admin lain.");
    return { closed: 0, converted: 0, failed: 0 };
  }

  /** Melepas kunci milik perangkat ini; tandai selesai hanya jika tidak ada yang gagal. */
  const finish = async (completed: boolean) => {
    try {
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(cronRef);
        const data = snap.exists() ? snap.data() : {};
        // Jangan menimpa kunci perangkat lain yang mengambil alih setelah kunci kita kedaluwarsa.
        if (data.cronLock?.id !== lockId) return;
        transaction.set(cronRef, {
          cronLock: null,
          ...(completed ? { lastCronRunDate: todayYmd } : {}),
          updatedAt: new Date().toISOString()
        }, { merge: true });
      });
    } catch (err) {
      console.warn("[Auto-Close] Gagal melepas kunci proses:", err);
    }
  };

  let closedCount = 0;
  let convertedCount = 0;
  let failedCount = 0;

  try {
    // 1. Ambil jadwal yang statusnya Open dan tanggalBerangkat < hari ini
    const schedulesRef = collection(db, "departure_schedules");
    const qSchedules = query(
      schedulesRef,
      where("status", "==", "Open"),
      where("tanggalBerangkat", "<", todayYmd)
    );

    const schedulesSnap = await getDocs(qSchedules);

    const standards = readPricingStandards(settingsData);
    // Kurs hanya diambil sekali, dan hanya jika ada booking yang perlu dihitung.
    let ratePromise: Promise<number | null> | null = null;
    const getRate = () => (ratePromise ??= getJpyIdrRate());

    for (const schDoc of schedulesSnap.docs) {
      const schId = schDoc.id;
      const feeJastiperIdr = Number(schDoc.data().hargaFeeJastiper) || 0;
      const kursJastiper = Number(schDoc.data().kursJastiper) || 0;
      let scheduleFailed = false;

      // 2. Pindahkan pre-orders jadwal ini yang masih Pending ke Pesanan
      const preOrdersRef = collection(db, "pre_orders");
      const qPreOrders = query(
        preOrdersRef,
        where("idJadwal", "==", schId),
        where("status", "==", "Pending")
      );
      const preOrdersSnap = await getDocs(qPreOrders);

      for (const poDoc of preOrdersSnap.docs) {
        const poId = poDoc.id;
        const poData = poDoc.data() as PreOrder;
        const namaBarang = poData.items.map((i) => i.namaBarang).join("\n");

        // Hitung biaya bagasi dari tarif standar / kebiasaan pelanggan. Jika gagal,
        // pesanan tetap Rp 0 dan muncul sebagai "Cek harga".
        let auto: ReturnType<typeof autoBookingPricing> = null;
        try {
          let defaults: CustomerPricingDefaults | undefined;
          if (poData.idPelanggan) {
            const custSnap = await getDoc(doc(db, "customer", poData.idPelanggan));
            defaults = custSnap.exists() ? (custSnap.data().pricingDefaults as CustomerPricingDefaults | undefined) : undefined;
          }
          auto = autoBookingPricing({
            rute: poData.rute,
            totalKg: poData.totalKg,
            itemNames: poData.items.map((i) => i.namaBarang).filter(Boolean),
            defaults,
            standards,
            // Kurs hari ini juga dipakai sebagai kurs modal (untung kurs).
            liveRate: await getRate(),
            feeJastiperIdr,
            kursJastiper,
          });
        } catch (err) {
          console.warn("[Auto-Close] Gagal menghitung harga otomatis:", err);
        }

        try {
          await convertPreOrderToOrder(poId, {
            no: `PO-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            tanggal: todayYmd,
            idPelanggan: poData.idPelanggan,
            namaPelanggan: poData.namaPelanggan,
            namaBarang,
            kategori: "",
            pengiriman: poData.rute,
            jumlahKg: poData.totalKg,
            kgCeil: Math.ceil(poData.totalKg),
            hargaJastip: auto?.result.hargaJastip ?? 0,
            hargaJastipMarkup: auto?.result.hargaJastipMarkup ?? 0,
            hargaOngkir: auto?.result.hargaOngkir ?? 0,
            hargaOngkirMarkup: auto?.result.hargaOngkirMarkup ?? 0,
            totalPembayaran: auto?.result.total ?? 0,
            totalKeuntungan: auto?.result.untung ?? 0,
            tipeNominal: "IDR",
            pricing: auto?.pricing ?? null,
            status: "Belum Membayar",
            catatan: poData.catatan || "",
          });
          convertedCount++;
        } catch (err) {
          // Lanjutkan booking lain; jadwal ini tidak ditutup supaya dicoba lagi nanti.
          scheduleFailed = true;
          failedCount++;
          console.error(`[Auto-Close] Gagal memindahkan booking ${poId}:`, err);
        }
      }

      // 3. Tutup jadwal hanya setelah semua bookingnya berhasil dipindah.
      if (!scheduleFailed) {
        await updateDoc(doc(db, "departure_schedules", schId), {
          status: "Closed",
          updatedAt: serverTimestamp(),
        });
        closedCount++;
      }
    }
  } catch (err) {
    await finish(false);
    throw err;
  }

  await finish(failedCount === 0);
  return { closed: closedCount, converted: convertedCount, failed: failedCount };
}
