// Perilaku link publik (produk dan alamat) dengan Firestore tiruan di memori.
import assert from "node:assert/strict";
import test from "node:test";
import { ledgerHarness } from "./helpers/ledger-harness.mjs";

const TOKEN = "a".repeat(48), OLD = "b".repeat(48);
const plain = (v) => JSON.parse(JSON.stringify(v));
const saved = { namaPenerima: "Sarah", alamatPenerimaRomaji: "Kyoto", alamatPenerimaKanji: "", kodePos: "6000000", noHpAktif: "09012345678", jamPenerimaPaket: "No preference" };

function setup() {
  const h = ledgerHarness();
  h.seed("customer/c1", { nama: "SARAH", telpon: "0812", catatan: "rahasia", alamatPengirimanJepang: saved });
  h.seed("pre_orders/b1", { idPelanggan: "c1", namaPelanggan: "SARAH", rute: "Indonesia → Jepang", status: "Pending", items: [] });
  return { ...h, links: h.load("src/services/deliveryAddressFirebase.ts"), products: h.load("src/utils/bookingProducts.ts") };
}
const booking = { id: "b1", idPelanggan: "c1", rute: "Indonesia → Jepang" };

test("link alamat menyalin nama dan alamat tersimpan, tanpa data pelanggan lain", async () => {
  const h = setup();
  await h.links.createDeliveryAddressLink(booking, "japan", TOKEN);
  const link = h.records.get(`delivery_address_links/${TOKEN}`);
  assert.equal(link.customerName, "SARAH");
  assert.deepEqual(plain(link.savedAddress), saved);
  assert.equal(JSON.stringify(link).includes("rahasia"), false);
  assert.equal(h.records.get("pre_orders/b1").deliveryAddressShareToken, TOKEN);

  h.reads.length = 0;
  const result = await h.links.getPublicDeliveryAddressLink(TOKEN);
  assert.equal(result.status, "active");
  assert.equal(result.customerName, "SARAH");
  assert.equal(h.reads.some((path) => path.startsWith("customer/")), false, "halaman publik tidak membaca pelanggan");
});

test("link alamat baru menghapus link lama yang belum dipakai saja", async () => {
  const h = setup();
  await h.links.createDeliveryAddressLink(booking, "japan", OLD);
  await h.links.createDeliveryAddressLink(booking, "japan", TOKEN);
  assert.equal(h.records.has(`delivery_address_links/${OLD}`), false);
  assert.deepEqual(plain(await h.links.getPublicDeliveryAddressLink(OLD)), { status: "invalid" });

  await h.links.submitPublicDeliveryAddress(TOKEN, "japan", saved);
  await h.links.createDeliveryAddressLink(booking, "japan", "c".repeat(48));
  assert.equal(h.records.has(`delivery_address_links/${TOKEN}`), true, "kiriman pelanggan tidak ikut terhapus");
});

test("link lama tanpa salinan nama tetap terbuka memakai nama di booking", async () => {
  const h = setup();
  h.seed("pre_orders/b1", { deliveryAddressShareToken: OLD }, true);
  h.seed(`delivery_address_links/${OLD}`, { bookingId: "b1", customerId: "c1", route: "Indonesia → Jepang", country: "japan", createdAt: 1, usedAt: null });
  const result = await h.links.getPublicDeliveryAddressLink(OLD);
  assert.equal(result.status, "active");
  assert.equal(result.customerName, "SARAH");
});

test("alamat yang sudah dikirim tetap bisa dilihat setelah bookingnya dihapus", async () => {
  const h = setup();
  await h.links.createDeliveryAddressLink(booking, "japan", TOKEN);
  await h.links.submitPublicDeliveryAddress(TOKEN, "japan", { ...saved, alamatPenerimaRomaji: "Osaka" });
  assert.equal(h.records.get("customer/c1").alamatPengirimanJepang.alamatPenerimaRomaji, "Osaka");
  h.records.delete("pre_orders/b1");
  const result = await h.links.getPublicDeliveryAddressLink(TOKEN);
  assert.equal(result.status, "used");
  assert.equal(result.link.submittedAddress.alamatPenerimaRomaji, "Osaka");
  await assert.rejects(h.links.submitPublicDeliveryAddress(TOKEN, "japan", saved), /pernah digunakan/);
});

test("alamat Jepang dibatasi panjangnya seperti alamat Indonesia", () => {
  const { validateJapanDeliveryAddress: validate } = setup().load("src/utils/deliveryAddress.ts");
  assert.deepEqual(plain(validate(saved)), {});
  assert.match(validate({ ...saved, namaPenerima: "x".repeat(101) }).namaPenerima, /100/);
  assert.match(validate({ ...saved, alamatPenerimaRomaji: "x".repeat(501) }).alamatPenerimaRomaji, /500/);
  assert.match(validate({ ...saved, alamatPenerimaKanji: "x".repeat(501) }).alamatPenerimaKanji, /500/);
});

test("form produk: barang tak diubah disimpan apa adanya dan barang selesai terkunci", () => {
  const { products } = setup();
  const { applyCustomerProducts: apply, productRevision, productDrafts } = products;
  const current = [{ namaBarang: "Teh" }, { namaBarang: "Coklat", checked: true }, { namaBarang: "Kopi", checked: false }];
  const revision = productRevision(current);
  const drafts = productDrafts(current);
  assert.deepEqual(plain(apply(current, revision, [...drafts, { originalIndex: null, namaBarang: " Susu " }])), [
    ...current, { namaBarang: "Susu", kategori: "", catatan: "", checked: false },
  ]);
  assert.deepEqual(plain(apply(current, revision, [{ ...drafts[1], namaBarang: "Diganti" }]))[0], current[1]);
  assert.throws(() => apply(current, revision, [drafts[0]]), /sudah selesai tidak dapat dihapus/);
  assert.throws(() => apply(current, "basi", drafts), /telah diperbarui/);
});

test("form produk: maksimal 40 barang lama diubah sekali simpan, menambah boleh sampai 100", () => {
  const { products } = setup();
  const { applyCustomerProducts: apply, productRevision, productDrafts } = products;
  const current = Array.from({ length: 41 }, (_, i) => ({ namaBarang: `Barang ${i}`, checked: false }));
  const renamed = productDrafts(current).map((d) => ({ ...d, namaBarang: `Baru ${d.originalIndex}` }));
  assert.throws(() => apply(current, productRevision(current), renamed), /maksimal 40 produk/);
  renamed[0].namaBarang = "Barang 0";
  assert.equal(apply(current, productRevision(current), renamed).length, 41);
  const added = Array.from({ length: 59 }, (_, i) => ({ originalIndex: null, namaBarang: `Tambah ${i}` }));
  assert.equal(apply(current, productRevision(current), [...productDrafts(current), ...added]).length, 100);
});
