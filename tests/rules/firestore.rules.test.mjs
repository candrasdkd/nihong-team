// Tes aturan Firestore di emulator. Jalankan: yarn test:rules
import { after, before, beforeEach, describe, test } from "node:test";
import { readFile } from "node:fs/promises";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
  collection, deleteDoc, doc, getDoc, getDocs, runTransaction, serverTimestamp, setDoc, updateDoc,
} from "firebase/firestore";

const PRODUCT_TOKEN = "a".repeat(48);
const DELIVERY_TOKEN = "b".repeat(48);
const REPORT_TOKEN = "c".repeat(48);
const REVOKED_TOKEN = "d".repeat(48);

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-nihong",
    firestore: { rules: await readFile(new URL("../../firestore/firestore.rules", import.meta.url), "utf8") },
  });
});
after(() => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "admins/admin1"), { active: true });
    await setDoc(doc(db, "admins/former"), { active: false });
    await setDoc(doc(db, "customer/c1"), { nama: "SARAH", telpon: "0812" });
    await setDoc(doc(db, "pre_orders/b1"), {
      idPelanggan: "c1", status: "Pending", totalKg: 2, hargaJastip: 100000,
      items: [{ namaBarang: "Coklat", checked: true }],
      productShareToken: PRODUCT_TOKEN, deliveryAddressShareToken: DELIVERY_TOKEN,
    });
    await setDoc(doc(db, "pre_orders/b2"), { idPelanggan: "c1", status: "Pending", items: [] });
    await setDoc(doc(db, `booking_product_links/${PRODUCT_TOKEN}`), { bookingId: "b1", customerId: "c1" });
    await setDoc(doc(db, `delivery_address_links/${DELIVERY_TOKEN}`), {
      bookingId: "b1", customerId: "c1", country: "japan", route: "INDO - JEPANG", usedAt: null,
    });
    await setDoc(doc(db, "orders/o1"), { namaPelanggan: "SARAH", totalPembayaran: 100 });
    await setDoc(doc(db, "ledger/l1"), { jumlah: 100, tipe: "Masuk" });
    await setDoc(doc(db, `ledger_reports/${REPORT_TOKEN}`), { revoked: false, expiresAt: Date.now() + 86400000, rows: [] });
    await setDoc(doc(db, `ledger_reports/${REVOKED_TOKEN}`), { revoked: true, expiresAt: Date.now() + 86400000, rows: [] });
  });
});

const guest = () => env.unauthenticatedContext().firestore();
const admin = () => env.authenticatedContext("admin1").firestore();
const stranger = () => env.authenticatedContext("random-signup").firestore();
const former = () => env.authenticatedContext("former").firestore();
const address = { penerima: "Sarah", kodePos: "6000000", alamat: "Kyoto" };

describe("tanpa login", () => {
  test("tidak bisa membaca atau menulis data admin", async () => {
    const db = guest();
    for (const name of ["customer", "pre_orders", "orders", "ledger", "departure_schedules", "booking_product_links"]) {
      await assertFails(getDocs(collection(db, name)));
    }
    await assertFails(getDoc(doc(db, "orders/o1")));
    await assertFails(getDoc(doc(db, "ledger/l1")));
    await assertFails(getDoc(doc(db, "pre_orders/b2")), "booking tanpa link aktif");
    await assertFails(setDoc(doc(db, "orders/o2"), { x: 1 }));
    await assertFails(deleteDoc(doc(db, "customer/c1")));
    await assertFails(updateDoc(doc(db, "customer/c1"), { telpon: "0899" }));
    await assertFails(setDoc(doc(db, "admins/hacker"), { active: true }));
  });

  test("link produk: baca link dan booking, ubah hanya daftar barang", async () => {
    const db = guest();
    await assertSucceeds(getDoc(doc(db, `booking_product_links/${PRODUCT_TOKEN}`)));
    await assertSucceeds(getDoc(doc(db, "pre_orders/b1")));
    await assertSucceeds(updateDoc(doc(db, "pre_orders/b1"), {
      items: [{ namaBarang: "Coklat", checked: true }, { namaBarang: "Kitkat" }], updatedAt: Date.now(),
    }));
    await assertFails(updateDoc(doc(db, "pre_orders/b1"), { hargaJastip: 1 }), "harga");
    await assertFails(updateDoc(doc(db, "pre_orders/b1"), { status: "Selesai" }), "status");
    await assertFails(updateDoc(doc(db, "pre_orders/b1"), { items: [], productShareToken: "" }), "token");
    await assertFails(deleteDoc(doc(db, "pre_orders/b1")));
  });

  test("link produk: booking Selesai atau link dicabut tidak bisa diubah", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "pre_orders/b1"), { status: "Selesai" }));
    await assertFails(updateDoc(doc(guest(), "pre_orders/b1"), { items: [] }));
    await env.withSecurityRulesDisabled((ctx) => Promise.all([
      updateDoc(doc(ctx.firestore(), "pre_orders/b1"), { status: "Pending" }),
      deleteDoc(doc(ctx.firestore(), `booking_product_links/${PRODUCT_TOKEN}`)),
    ]));
    await assertFails(updateDoc(doc(guest(), "pre_orders/b1"), { items: [] }));
  });

  test("link alamat: isi alamat sekali, hanya field alamat negara link", async () => {
    const submit = (db, field = "alamatPengirimanJepang", extra = {}) => runTransaction(db, async (tx) => {
      const linkRef = doc(db, `delivery_address_links/${DELIVERY_TOKEN}`);
      await tx.get(linkRef);
      tx.update(doc(db, "customer/c1"), {
        [field]: address, deliveryAddressLinkToken: DELIVERY_TOKEN, updatedAt: serverTimestamp(), ...extra,
      });
      tx.update(linkRef, { usedAt: serverTimestamp(), submittedAddress: address });
    });
    await assertSucceeds(getDoc(doc(guest(), `delivery_address_links/${DELIVERY_TOKEN}`)));
    await assertSucceeds(getDoc(doc(guest(), "customer/c1")));
    await assertFails(submit(guest(), "alamatPengirimanIndonesia"), "negara salah");
    await assertFails(submit(guest(), "alamatPengirimanJepang", { telpon: "0899" }), "field lain");
    await assertFails(updateDoc(doc(guest(), "customer/c1"), {
      alamatPengirimanJepang: address, deliveryAddressLinkToken: DELIVERY_TOKEN, updatedAt: serverTimestamp(),
    }), "tanpa menandai link terpakai");
    await assertSucceeds(submit(guest()));
    await assertFails(submit(guest()), "link sudah terpakai");
  });

  test("laporan kas: hanya laporan aktif yang bisa dibaca lewat token", async () => {
    await assertSucceeds(getDoc(doc(guest(), `ledger_reports/${REPORT_TOKEN}`)));
    await assertFails(getDoc(doc(guest(), `ledger_reports/${REVOKED_TOKEN}`)));
    await assertFails(getDocs(collection(guest(), "ledger_reports")));
  });
});

describe("login", () => {
  test("admin aktif bisa membaca dan menulis data operasional", async () => {
    const db = admin();
    await assertSucceeds(getDocs(collection(db, "customer")));
    await assertSucceeds(getDocs(collection(db, "pre_orders")));
    await assertSucceeds(setDoc(doc(db, "orders/o2"), { namaPelanggan: "BARU" }));
    await assertSucceeds(updateDoc(doc(db, "pre_orders/b1"), { hargaJastip: 5 }));
    await assertSucceeds(deleteDoc(doc(db, "pre_orders/b2")));
    await assertSucceeds(setDoc(doc(db, "ledger/l2"), { jumlah: 5 }));
    await assertFails(deleteDoc(doc(db, "ledger/l1")), "kas tidak pernah dihapus permanen");
    await assertFails(setDoc(doc(db, "admins/someone"), { active: true }), "daftar admin hanya dari console");
    await assertFails(getDocs(collection(db, "koleksi_tak_dikenal")));
  });

  test("akun yang bukan admin, atau admin nonaktif, ditolak", async () => {
    for (const db of [stranger(), former()]) {
      await assertFails(getDocs(collection(db, "customer")));
      await assertFails(getDoc(doc(db, "orders/o1")));
      await assertFails(setDoc(doc(db, "orders/o3"), { x: 1 }));
    }
  });

  test("setiap akun hanya bisa membaca status admin miliknya", async () => {
    await assertSucceeds(getDoc(doc(admin(), "admins/admin1")));
    await assertSucceeds(getDoc(doc(stranger(), "admins/random-signup")));
    await assertFails(getDoc(doc(stranger(), "admins/admin1")));
    await assertFails(getDocs(collection(admin(), "admins")));
  });
});
