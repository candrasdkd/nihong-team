import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import {
  Customer,
  DeliveryCountry,
  IndonesiaDeliveryAddress,
  JapanDeliveryAddress,
  PreOrder,
} from "../types";
import {
  cleanIndonesiaDeliveryAddress,
  cleanJapanDeliveryAddress,
  getIndonesiaDeliveryAddress,
  getJapanDeliveryAddress,
  validateIndonesiaDeliveryAddress,
  validateJapanDeliveryAddress,
} from "../utils/deliveryAddress";
import { errorCode } from "../utils/errors";
import { createShareToken, isShareToken } from "../utils/shareToken";
import type { FirestoreTime } from "../types";

const LINK_COLLECTION = "delivery_address_links";
const CUSTOMER_COLLECTION = "customer";
const BOOKING_COLLECTION = "pre_orders";

interface DeliveryAddressLinkRecord {
  bookingId: string;
  customerId: string;
  /** Salinan saat link dibuat; tidak ada pada link lama atau yang dibuat dari aplikasi mobile. */
  customerName?: string;
  savedAddress?: IndonesiaDeliveryAddress | JapanDeliveryAddress;
  route: string;
  country: DeliveryCountry;
  createdAt: FirestoreTime;
  usedAt?: FirestoreTime;
  submittedAddress?: IndonesiaDeliveryAddress | JapanDeliveryAddress;
}

export type PublicDeliveryAddressLinkResult =
  | { status: "active" | "used"; link: DeliveryAddressLinkRecord; customerName: string }
  | { status: "invalid" };

export class PublicDeliveryAddressLinkError extends Error {
  constructor(public readonly code: "invalid" | "used") {
    super(code === "used" ? "Link sudah pernah digunakan." : "Link tidak valid.");
  }
}

/**
 * Membuat link form alamat sekali pakai. Link lama yang belum dipakai dihapus.
 * Nama dan alamat tersimpan disalin ke dokumen link supaya halaman publik tidak
 * perlu membaca data pelanggan.
 */
export async function createDeliveryAddressLink(
  booking: PreOrder,
  country: DeliveryCountry,
  token = createShareToken(),
) {
  if (!booking.id || !booking.idPelanggan) {
    throw new Error("Booking belum terhubung ke customer.");
  }
  if (!isShareToken(token)) {
    throw new Error("Token link alamat tidak valid.");
  }

  await runTransaction(db, async (transaction) => {
    const bookingRef = doc(db, BOOKING_COLLECTION, booking.id);
    const bookingSnap = await transaction.get(bookingRef);
    if (!bookingSnap.exists()) throw new Error("Booking tidak ditemukan. Muat ulang halaman.");
    const current = bookingSnap.data() as PreOrder;
    if (!current.idPelanggan) throw new Error("Booking belum terhubung ke customer.");

    const customerSnap = await transaction.get(doc(db, CUSTOMER_COLLECTION, current.idPelanggan));
    if (!customerSnap.exists()) throw new Error("Data pelanggan booking ini tidak ditemukan.");
    const customer = customerSnap.data() as Customer;

    const oldToken = current.deliveryAddressShareToken;
    const oldLinkRef = isShareToken(oldToken) && oldToken !== token ? doc(db, LINK_COLLECTION, oldToken) : null;
    const oldLinkSnap = oldLinkRef ? await transaction.get(oldLinkRef) : null;

    transaction.set(doc(db, LINK_COLLECTION, token), {
      bookingId: booking.id,
      customerId: current.idPelanggan,
      customerName: customer.nama || current.namaPelanggan || "",
      savedAddress: country === "japan"
        ? getJapanDeliveryAddress(customer)
        : getIndonesiaDeliveryAddress(customer),
      route: current.rute || "",
      country,
      createdAt: Date.now(),
      usedAt: null,
    } satisfies DeliveryAddressLinkRecord);
    transaction.update(bookingRef, {
      deliveryAddressShareToken: token,
      deliveryAddressShareCreatedAt: Date.now(),
      updatedAt: Date.now(),
    });
    // Link yang sudah dipakai menyimpan alamat kiriman pelanggan, jadi dibiarkan.
    if (oldLinkRef && oldLinkSnap?.exists() && !oldLinkSnap.data().usedAt) transaction.delete(oldLinkRef);
  });
  return token;
}

export async function getPublicDeliveryAddressLink(
  token: string,
): Promise<PublicDeliveryAddressLinkResult> {
  if (!isShareToken(token)) return { status: "invalid" };

  const linkSnap = await getDoc(doc(db, LINK_COLLECTION, token));
  if (!linkSnap.exists()) return { status: "invalid" };

  const link = linkSnap.data() as DeliveryAddressLinkRecord;
  // Diperiksa sebelum booking: alamat yang sudah dikirim tetap bisa dilihat walau bookingnya sudah dihapus.
  if (link.usedAt) return { status: "used", link, customerName: link.customerName || "" };

  let booking: PreOrder | null = null;
  try {
    const bookingSnap = await getDoc(doc(db, BOOKING_COLLECTION, link.bookingId));
    if (bookingSnap.exists()) booking = bookingSnap.data() as PreOrder;
  } catch (error) {
    // Aturan menolak booking yang sudah dihapus atau tidak punya link aktif.
    if (errorCode(error) !== "permission-denied") throw error;
  }
  if (
    !booking
    || booking.deliveryAddressShareToken !== token
    || booking.idPelanggan !== link.customerId
  ) {
    return { status: "invalid" };
  }

  return { status: "active", link, customerName: link.customerName || booking.namaPelanggan || "" };
}

export async function submitPublicDeliveryAddress(
  token: string,
  country: "indonesia",
  address: IndonesiaDeliveryAddress,
): Promise<void>;
export async function submitPublicDeliveryAddress(
  token: string,
  country: "japan",
  address: JapanDeliveryAddress,
): Promise<void>;
export async function submitPublicDeliveryAddress(
  token: string,
  country: DeliveryCountry,
  address: IndonesiaDeliveryAddress | JapanDeliveryAddress,
) {
  let storedAddress = address;
  if (country === "japan") {
    const cleanedAddress = cleanJapanDeliveryAddress(address as JapanDeliveryAddress);
    const validationErrors = validateJapanDeliveryAddress(cleanedAddress);
    const firstError = Object.values(validationErrors)[0];
    if (firstError) throw new Error(firstError);
    storedAddress = cleanedAddress;
  } else {
    // Link ini sekali pakai, jadi alamat kosong atau tidak wajar ditolak sebelum disimpan.
    const cleanedAddress = cleanIndonesiaDeliveryAddress(address as IndonesiaDeliveryAddress);
    const error = validateIndonesiaDeliveryAddress(cleanedAddress);
    if (error) throw new Error(error);
    storedAddress = cleanedAddress;
  }

  await runTransaction(db, async (transaction) => {
    const linkRef = doc(db, LINK_COLLECTION, token);
    const linkSnap = await transaction.get(linkRef);
    if (!linkSnap.exists()) throw new PublicDeliveryAddressLinkError("invalid");

    const link = linkSnap.data() as DeliveryAddressLinkRecord;
    if (link.usedAt) throw new PublicDeliveryAddressLinkError("used");
    if (link.country !== country) throw new PublicDeliveryAddressLinkError("invalid");

    const bookingRef = doc(db, BOOKING_COLLECTION, link.bookingId);
    const customerRef = doc(db, CUSTOMER_COLLECTION, link.customerId);
    const bookingSnap = await transaction.get(bookingRef);
    if (!bookingSnap.exists()) {
      throw new PublicDeliveryAddressLinkError("invalid");
    }

    const booking = bookingSnap.data() as PreOrder;
    if (
      booking.deliveryAddressShareToken !== token
      || booking.idPelanggan !== link.customerId
    ) {
      throw new PublicDeliveryAddressLinkError("invalid");
    }

    const addressField = country === "japan"
      ? "alamatPengirimanJepang"
      : "alamatPengirimanIndonesia";
    // Token link ikut dicatat agar aturan Firestore bisa memastikan perubahan alamat
    // tanpa login hanya berasal dari link yang sah, belum dipakai, dan untuk pelanggan ini.
    transaction.update(customerRef, {
      [addressField]: storedAddress,
      deliveryAddressLinkToken: token,
      updatedAt: serverTimestamp(),
    });
    transaction.update(linkRef, {
      usedAt: serverTimestamp(),
      submittedAddress: storedAddress,
    });
  });
}
