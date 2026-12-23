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
const address = {
  namaPenerima: "Sarah", alamatPenerimaRomaji: "Kyoto", alamatPenerimaKanji: "", kodePos: "6000000",
  noHpAktif: "090-1234-5678", jamPenerimaPaket: "No preference",
};
const indonesiaAddress = { namaPenerima: "Budi", alamatPenerima: "Jl. Mawar 1", kodePos: "40123", noHp: "081234567890" };
/** Pengiriman alamat seperti submitPublicDeliveryAddress: pelanggan dan link ditulis dalam satu transaksi. */
const submitAddress = (db, { field = "alamatPengirimanJepang", value = address, extra = {} } = {}) => runTransaction(db, async (tx) => {
  const linkRef = doc(db, `delivery_address_links/${DELIVERY_TOKEN}`);
  await tx.get(linkRef);
  tx.update(doc(db, "customer/c1"), {
    [field]: value, deliveryAddressLinkToken: DELIVERY_TOKEN, updatedAt: serverTimestamp(), ...extra,
  });
  tx.update(linkRef, { usedAt: serverTimestamp(), submittedAddress: value });
});
const seed = (fn) => env.withSecurityRulesDisabled((ctx) => fn(ctx.firestore()));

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
      items: [{ namaBarang: "Coklat", checked: true }, { namaBarang: "Kitkat", checked: false }], updatedAt: Date.now(),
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
    await assertSucceeds(getDoc(doc(guest(), `delivery_address_links/${DELIVERY_TOKEN}`)));
    await assertFails(getDoc(doc(guest(), "customer/c1")), "data pelanggan tidak bisa dibaca tanpa login");
    await assertFails(submitAddress(guest(), { field: "alamatPengirimanIndonesia" }), "negara salah");
    await assertFails(submitAddress(guest(), { extra: { telpon: "0899" } }), "field lain");
    await assertFails(updateDoc(doc(guest(), "customer/c1"), {
      alamatPengirimanJepang: address, deliveryAddressLinkToken: DELIVERY_TOKEN, updatedAt: serverTimestamp(),
    }), "tanpa menandai link terpakai");
    await assertSucceeds(submitAddress(guest()));
    await assertFails(submitAddress(guest()), "link sudah terpakai");
  });

  test("link alamat: isi alamat diperiksa per negara", async () => {
    for (const [name, value] of Object.entries({
      "field asing": { ...address, catatan: "x" },
      "nama kosong": { ...address, namaPenerima: "" },
      "alamat terlalu panjang": { ...address, alamatPenerimaRomaji: "x".repeat(501) },
      "kode pos salah": { ...address, kodePos: "123" },
      "bukan teks": { ...address, noHpAktif: 90 },
      "format Indonesia di link Jepang": indonesiaAddress,
    })) await assertFails(submitAddress(guest(), { value }), name);

    await seed((db) => updateDoc(doc(db, `delivery_address_links/${DELIVERY_TOKEN}`), { country: "indonesia" }));
    const field = "alamatPengirimanIndonesia";
    await assertFails(submitAddress(guest(), { field, value: { ...indonesiaAddress, alamatPenerima: "" } }));
    await assertFails(submitAddress(guest(), { field, value: { ...indonesiaAddress, kodePos: "4012" } }));
    await assertSucceeds(submitAddress(guest(), { field, value: indonesiaAddress }));
  });

  test("link alamat: link yang sudah diganti atau bookingnya dihapus tidak berlaku", async () => {
    await seed((db) => updateDoc(doc(db, "pre_orders/b1"), { deliveryAddressShareToken: "e".repeat(48) }));
    await assertFails(submitAddress(guest()), "sudah diganti");
    await seed((db) => deleteDoc(doc(db, "pre_orders/b1")));
    await assertFails(submitAddress(guest()), "booking dihapus");
  });

  test("link produk: barang yang sudah dibeli terkunci dan pelanggan tidak bisa mencentang", async () => {
    const ref = (db) => doc(db, "pre_orders/b1");
    const bought = { namaBarang: "Coklat", checked: true };
    const open = { namaBarang: "Teh", checked: false };
    const legacy = { namaBarang: "Lama" };
    const write = (items) => updateDoc(ref(guest()), { items, updatedAt: Date.now() });
    await seed((db) => updateDoc(ref(db), { items: [open, bought, legacy] }));

    await assertFails(write([open, legacy]), "menghapus barang yang sudah dibeli");
    await assertFails(write([open, { ...bought, namaBarang: "Kopi" }, legacy]), "mengganti nama");
    await assertFails(write([open, { ...bought, checked: false }, legacy]), "melepas centang");
    await assertFails(write([{ ...open, checked: true }, bought, legacy]), "mencentang barang");
    await assertFails(write([open, bought, legacy, { namaBarang: "Baru", checked: true }]), "menambah barang tercentang");
    await assertSucceeds(write([bought, { ...open, namaBarang: "Teh hijau" }, { namaBarang: "Baru", checked: false }]));
  });

  test("link produk: batas jumlah sama dengan aplikasi (40 diubah, 100 perubahan, 100 total)", async () => {
    const list = (prefix, n) => Array.from({ length: n }, (_, i) => ({ namaBarang: `${prefix}${i}`, kategori: "", catatan: "", checked: false }));
    const save = async (before, after) => {
      await seed((db) => updateDoc(doc(db, "pre_orders/b1"), { items: before }));
      return updateDoc(doc(guest(), "pre_orders/b1"), { items: after, updatedAt: Date.now() });
    };
    await assertSucceeds(save([], list("b", 100)));
    await assertSucceeds(save(list("a", 1), list("b", 99)));
    await assertSucceeds(save(list("a", 20), list("b", 80)));
    await assertSucceeds(save(list("a", 40), list("b", 40)));
    await assertSucceeds(save(list("a", 40), list("b", 60)));
    await assertFails(save(list("a", 40), list("b", 61)));
    await assertSucceeds(save(list("a", 100), [...list("a", 60), ...list("b", 40)]));
    await assertFails(save(list("a", 41), list("b", 41)));
    await assertFails(save([], list("b", 101)));
    // Barang tercentang di posisi mana pun tetap terdeteksi, termasuk di ujung tiap kelompok 10.
    for (const at of [0, 9, 10, 39]) {
      const before = list("a", 40);
      before[at].checked = true;
      await assertFails(save(before, list("b", 40)), `barang ke-${at + 1} dihapus`);
    }
    for (const at of [9, 10, 55, 99]) {
      const after = list("b", 100);
      after[at].checked = true;
      await assertFails(save([], after), `barang ke-${at + 1} dicentang`);
    }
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
