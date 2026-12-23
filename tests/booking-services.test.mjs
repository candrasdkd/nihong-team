// Tes perilaku service yang menulis ke Firestore (booking, pindah ke pesanan,
// tutup jadwal otomatis, pesanan) memakai Firestore tiruan di memori.
// Tidak ada koneksi ke Firebase.
import assert from "node:assert/strict";
import test from "node:test";
import { ledgerHarness } from "./helpers/ledger-harness.mjs";

function setup({ rate = 110 } = {}) {
  const h = ledgerHarness({
    mocks: {
      "/hooks/useExchangeRate": { getJpyIdrRate: async () => rate },
    },
  });
  return { ...h, po: h.load("src/services/preOrdersFirebase.ts"), orders: h.load("src/services/ordersFirebase.ts") };
}

const schedule = (extra = {}) => ({
  idJastiper: "j1", namaJastiper: "NAJMI", rute: "Jepang → Indonesia",
  tanggalBerangkat: "2999-01-01", tanggalLastDrop: "2998-12-30",
  slotBeratKg: 50, beratTerpakai: 0, status: "Open", hargaFeeJastiper: 0, ...extra,
});

const booking = (extra = {}) => ({
  idJadwal: "s1", namaJastiper: "NAJMI", rute: "Jepang → Indonesia", tanggalBerangkat: "2999-01-01",
  idPelanggan: "c1", namaPelanggan: "BUDI", noTelponPelanggan: "",
  items: [{ namaBarang: "Sepatu", checked: false }], totalKg: 2, status: "Pending", catatan: "", ...extra,
});

const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const rec = (h, path) => h.records.get(path);
// Nilai dari modul yang dijalankan di vm punya prototype berbeda; samakan dulu.
const plain = (v) => JSON.parse(JSON.stringify(v));

test("booking baru, edit berat, pindah jadwal, dan hapus menjaga berat terpakai jadwal", async () => {
  const h = setup();
  h.seed("departure_schedules/s1", schedule());
  h.seed("departure_schedules/s2", schedule());

  const id = await h.po.addPreOrder(booking({ totalKg: 5, status: "Selesai" }));
  assert.equal(rec(h, `pre_orders/${id}`).status, "Pending", "booking baru selalu Pending");
  assert.equal(rec(h, "departure_schedules/s1").beratTerpakai, 5);

  await h.po.updatePreOrder(id, { totalKg: 8 });
  assert.equal(rec(h, "departure_schedules/s1").beratTerpakai, 8);

  await h.po.updatePreOrder(id, { idJadwal: "s2" });
  assert.equal(rec(h, "departure_schedules/s1").beratTerpakai, 0);
  assert.equal(rec(h, "departure_schedules/s2").beratTerpakai, 8);

  await h.po.updatePreOrder(id, { status: "Selesai" });
  assert.equal(rec(h, "departure_schedules/s2").beratTerpakai, 8, "ganti status tidak melepas kapasitas");

  await h.po.deletePreOrder(id);
  assert.equal(rec(h, "departure_schedules/s2").beratTerpakai, 0);
  assert.equal(h.records.has(`pre_orders/${id}`), false);
});

test("booking tanpa jastiper tidak memakai kapasitas jadwal dan bisa dipindah ke jadwal", async () => {
  const h = setup();
  h.seed("departure_schedules/s1", schedule({ beratTerpakai: 10 }));

  const id = await h.po.addPreOrder(booking({ idJadwal: "", namaJastiper: "", tanggalBerangkat: "", totalKg: 39.9 }));
  assert.equal(rec(h, `pre_orders/${id}`).idJadwal, "");
  assert.equal(rec(h, "departure_schedules/s1").beratTerpakai, 10, "parkir tanpa jadwal tidak menambah berat jadwal");

  await h.po.updatePreOrder(id, { totalKg: 40 });
  assert.equal(rec(h, "departure_schedules/s1").beratTerpakai, 10);

  await h.po.updatePreOrder(id, { idJadwal: "s1", namaJastiper: "NAJMI" });
  assert.equal(rec(h, "departure_schedules/s1").beratTerpakai, 50, "pindah ke jadwal menambah beratnya");

  await h.po.updatePreOrder(id, { idJadwal: "", namaJastiper: "" });
  assert.equal(rec(h, `pre_orders/${id}`).idJadwal, "", "kembali ke belum ada jastiper");
  assert.equal(rec(h, "departure_schedules/s1").beratTerpakai, 10);

  await h.po.deletePreOrder(id);
  assert.equal(h.records.has(`pre_orders/${id}`), false);
  assert.equal(rec(h, "departure_schedules/s1").beratTerpakai, 10);
});

test("booking yang jadwalnya sudah dihapus tetap bisa dipindah dan dihapus", async () => {
  const h = setup();
  h.seed("departure_schedules/s1", schedule());
  h.seed("departure_schedules/s2", schedule());
  const id = await h.po.addPreOrder(booking({ totalKg: 3 }));
  h.records.delete("departure_schedules/s1");

  await h.po.updatePreOrder(id, { idJadwal: "s2" });
  assert.equal(rec(h, "departure_schedules/s2").beratTerpakai, 3);

  const orphan = await h.po.addPreOrder(booking({ idJadwal: "s2", idPelanggan: "c2", totalKg: 1 }));
  h.records.delete("departure_schedules/s2");
  await h.po.deletePreOrder(orphan);
  assert.equal(h.records.has(`pre_orders/${orphan}`), false);
});

test("booking ditolak jika jadwal tidak ada atau beratnya negatif", async () => {
  const h = setup();
  h.seed("departure_schedules/s1", schedule());
  await assert.rejects(h.po.addPreOrder(booking({ idJadwal: "tidak-ada" })), /tidak ditemukan/);
  await assert.rejects(h.po.addPreOrder(booking({ totalKg: -1 })), /nol atau lebih/);
  assert.equal(rec(h, "departure_schedules/s1").beratTerpakai, 0);
});

test("pindah booking ke pesanan menulis pesanan, ringkasan, dan pelanggan sekali saja", async () => {
  const h = setup();
  h.seed("departure_schedules/s1", schedule());
  const poId = await h.po.addPreOrder(booking());
  const payload = {
    tanggal: "2026-12-13", idPelanggan: "c1", namaPelanggan: "BUDI", namaBarang: "Sepatu", jumlahKg: 2,
    hargaJastip: 0, hargaJastipMarkup: 0, hargaOngkir: 100000, hargaOngkirMarkup: 300000, tipeNominal: "IDR",
  };

  const orderId = await h.po.convertPreOrderToOrder(poId, payload);
  const order = rec(h, `orders/${orderId}`);
  assert.equal(order.totalPembayaran, 300000);
  assert.equal(order.totalKeuntungan, 200000);
  assert.equal(order.idJadwal, "s1", "pesanan terhubung ke jadwal asal");

  const po = rec(h, `pre_orders/${poId}`);
  assert.equal(po.status, "Selesai");
  assert.equal(po.convertedOrderId, orderId);
  assert.ok(po.items.every((i) => i.checked), "semua barang ditandai sudah dibeli");
  assert.equal(rec(h, "departure_schedules/s1").beratTerpakai, 2, "kapasitas tidak dilepas");

  const month = rec(h, "orders_monthly_summaries/2026-12");
  assert.deepEqual([month.revenueIdr, month.profitIdr, month.orderCount], [300000, 200000, 1]);
  const customer = rec(h, "customer/c1");
  assert.deepEqual([customer.totalSpendIdr, customer.orderCount], [300000, 1]);

  // Diulang (mis. dua perangkat bersamaan): tidak membuat pesanan atau hitungan ganda.
  assert.equal(await h.po.convertPreOrderToOrder(poId, payload), orderId);
  assert.equal(h.entries("orders").length, 1);
  assert.equal(rec(h, "orders_monthly_summaries/2026-12").orderCount, 1);
  assert.equal(rec(h, "customer/c1").totalSpendIdr, 300000);
});

test("tutup jadwal otomatis: booking jadi pesanan berharga, jadwal ditutup, dan tidak diulang hari yang sama", async () => {
  const h = setup({ rate: 110 });
  h.seed("settings/global", {});
  h.seed("departure_schedules/lama", schedule({ tanggalBerangkat: "2020-01-01", hargaFeeJastiper: 50000 }));
  h.seed("departure_schedules/nanti", schedule());
  await h.po.addPreOrder(booking({ idJadwal: "lama", totalKg: 6.3 }));
  await h.po.addPreOrder(booking({ idJadwal: "nanti", totalKg: 1 }));

  assert.deepEqual(plain(await h.po.checkAndProcessExpiredSchedules()), { closed: 1, converted: 1, failed: 0 });
  assert.equal(rec(h, "departure_schedules/lama").status, "Closed");
  assert.equal(rec(h, "departure_schedules/nanti").status, "Open");

  const [order] = h.entries("orders");
  // 6,3 kg → 6,5 kg × ¥1.400 × 110; modal 6,5 × Rp 50.000
  assert.equal(order.totalPembayaran, 1001000);
  assert.equal(order.totalKeuntungan, 676000);
  assert.equal(order.pricing.otomatis, true);
  assert.equal(order.idJadwal, "lama");

  const settings = rec(h, "settings/global");
  assert.equal(settings.lastCronRunDate, todayYmd());
  assert.equal(settings.cronLock, null);

  assert.deepEqual(plain(await h.po.checkAndProcessExpiredSchedules()), { closed: 0, converted: 0, failed: 0 });
  assert.equal(h.entries("orders").length, 1);
});

test("tutup jadwal otomatis memakai kurs jastiper dari jadwal", async () => {
  const h = setup({ rate: 114 });
  h.seed("settings/global", {});
  h.seed("departure_schedules/lama", schedule({ tanggalBerangkat: "2020-01-01", kursJastiper: 108 }));
  await h.po.addPreOrder(booking({ idJadwal: "lama", totalKg: 1 }));
  await h.po.checkAndProcessExpiredSchedules();
  const [order] = h.entries("orders");
  assert.equal(order.pricing.kursModal, 108);
  assert.equal(order.pricing.kursJastiperMode, "custom");
  assert.equal(order.totalPembayaran, 159600, "tagihan tetap pakai kurs hari ini: 1 × ¥1.400 × 114");
});

test("jika satu booking gagal dipindah, jadwal tetap Open dan proses diulang berikutnya", async () => {
  const h = setup();
  h.seed("settings/global", {});
  h.seed("departure_schedules/lama", schedule({ tanggalBerangkat: "2020-01-01" }));
  await h.po.addPreOrder(booking({ idJadwal: "lama", idPelanggan: "c1" }));
  const failingId = await h.po.addPreOrder(booking({ idJadwal: "lama", idPelanggan: "c2" }));

  // Booking ini hilang setelah daftar diambil, sehingga pemindahannya gagal.
  const arm = () => h.afterNextQuery(async (ref) => {
    if (ref.path === "pre_orders") h.records.delete(`pre_orders/${failingId}`);
    else arm();
  });
  arm();

  assert.deepEqual(plain(await h.po.checkAndProcessExpiredSchedules()), { closed: 0, converted: 1, failed: 1 });
  assert.equal(rec(h, "departure_schedules/lama").status, "Open");
  assert.equal(rec(h, "settings/global").lastCronRunDate, undefined, "belum ditandai selesai");
  assert.equal(rec(h, "settings/global").cronLock, null, "kunci dilepas supaya bisa diulang");

  // Dibuka lagi: sisa booking sudah beres, jadwal ditutup dan hari ini ditandai selesai.
  assert.deepEqual(plain(await h.po.checkAndProcessExpiredSchedules()), { closed: 1, converted: 0, failed: 0 });
  assert.equal(rec(h, "departure_schedules/lama").status, "Closed");
  assert.equal(rec(h, "settings/global").lastCronRunDate, todayYmd());
});

test("tutup jadwal otomatis menunggu kunci perangkat lain, tapi mengambil alih kunci kedaluwarsa", async () => {
  const h = setup();
  h.seed("departure_schedules/lama", schedule({ tanggalBerangkat: "2020-01-01" }));
  h.seed("settings/global", { cronLock: { id: "hp-lain", until: Date.now() + 60_000 } });

  assert.deepEqual(plain(await h.po.checkAndProcessExpiredSchedules()), { closed: 0, converted: 0, failed: 0 });
  assert.equal(rec(h, "departure_schedules/lama").status, "Open");
  assert.equal(rec(h, "settings/global").cronLock.id, "hp-lain");

  h.seed("settings/global", { cronLock: { id: "hp-lain", until: Date.now() - 1 } });
  assert.deepEqual(plain(await h.po.checkAndProcessExpiredSchedules()), { closed: 1, converted: 0, failed: 0 });
});

test("pesanan dari kalkulator menyimpan rincian harga dan jadwal asal, termasuk setelah diedit", async () => {
  const h = setup();
  const pricing = { versi: 1, arah: "JEPANG - INDO", tarifJualYen: 1400, beratDitagih: 1, kursTagih: 115, kursModal: 110, totalYen: 1400 };
  const id = await h.orders.createOrder({
    no: "ORD-1", tanggal: "2026-12-13", idPelanggan: "c1", namaPelanggan: "budi", namaBarang: "Sepatu", jumlahKg: 1,
    hargaJastip: 0, hargaJastipMarkup: 0, hargaOngkir: 0, hargaOngkirMarkup: 161000, tipeNominal: "IDR",
    pricing, idJadwal: "s1",
  }, 0);
  assert.deepEqual(rec(h, `orders/${id}`).pricing, pricing);
  assert.equal(rec(h, `orders/${id}`).idJadwal, "s1");

  // Edit tanpa menyebut idJadwal (form lama) tidak menghapus jadwal asal.
  const { idJadwal: _omit, ...withoutSchedule } = rec(h, `orders/${id}`);
  await h.orders.updateOrder(id, { ...withoutSchedule, namaBarang: "Sepatu kets" }, 0);
  assert.equal(rec(h, `orders/${id}`).idJadwal, "s1");
  assert.equal(rec(h, `orders/${id}`).namaBarang, "Sepatu kets");

  // Ganti ke harga manual menghapus rincian kalkulator.
  await h.orders.updateOrder(id, { pricing: null }, 0);
  assert.equal(rec(h, `orders/${id}`).pricing, null);
});

test("hapus pesanan mengembalikan ringkasan bulanan dan total belanja pelanggan", async () => {
  const h = setup();
  const id = await h.orders.createOrder({
    no: "ORD-2", tanggal: "2026-12-13", idPelanggan: "c1", namaPelanggan: "BUDI", namaBarang: "Tas", jumlahKg: 1,
    hargaJastip: 100000, hargaJastipMarkup: 150000, hargaOngkir: 0, hargaOngkirMarkup: 50000, tipeNominal: "IDR",
  }, 0);
  assert.equal(rec(h, "orders_monthly_summaries/2026-12").revenueIdr, 200000);

  await h.orders.deleteOrder(id);
  const month = rec(h, "orders_monthly_summaries/2026-12");
  assert.deepEqual([month.revenueIdr, month.profitIdr, month.orderCount], [0, 0, 0]);
  const customer = rec(h, "customer/c1");
  assert.deepEqual([customer.totalSpendIdr, customer.orderCount], [0, 0]);
  assert.equal(h.records.has(`orders/${id}`), false);

  await h.orders.deleteOrder(id); // menghapus dua kali tidak mengurangi lagi
  assert.equal(rec(h, "orders_monthly_summaries/2026-12").orderCount, 0);
});

test("menghitung pesanan tanpa harga dan memuat pesanan milik satu jadwal", async () => {
  const h = setup();
  h.seed("orders/a", { totalPembayaran: 0, idJadwal: "s1" });
  h.seed("orders/b", { totalPembayaran: 5000, idJadwal: "s2" });
  h.seed("orders/lama", { totalPembayaran: 7000 }); // pesanan lama tanpa idJadwal
  assert.equal(await h.orders.countOrdersNeedingPrice(), 1);
  const rows = await h.orders.fetchOrdersForSchedule("s1", ["lama", "a"]);
  assert.deepEqual(plain(rows.map((r) => r.id).sort()), ["a", "lama"]);
});

test("simpan daftar barang oleh admin ditolak bila pelanggan sudah mengubahnya", async () => {
  const h = setup();
  h.seed("departure_schedules/s1", schedule());
  const id = await h.po.addPreOrder(booking());
  const seen = [{ namaBarang: "Sepatu", checked: false }];

  // Pelanggan mengganti nama barang lewat link publik setelah admin memuat halaman.
  h.seed(`pre_orders/${id}`, { ...rec(h, `pre_orders/${id}`), items: [{ namaBarang: "Sepatu merah", checked: false }] });

  await assert.rejects(
    h.po.updatePreOrder(id, { items: [{ namaBarang: "Sepatu", checked: true }] }, { expectedItems: seen }),
    /baru saja berubah/,
  );
  assert.equal(rec(h, `pre_orders/${id}`).items[0].namaBarang, "Sepatu merah", "perubahan pelanggan tidak tertimpa");

  // Dengan daftar terbaru, centang tersimpan.
  const latest = plain(rec(h, `pre_orders/${id}`).items);
  await h.po.updatePreOrder(id, { items: [{ ...latest[0], checked: true }] }, { expectedItems: latest });
  assert.equal(rec(h, `pre_orders/${id}`).items[0].checked, true);
});

test("hapus booking ikut menghapus link produk dan link alamat yang belum dipakai", async () => {
  const h = setup();
  h.seed("departure_schedules/s1", schedule());
  const product = "a".repeat(48), unused = "b".repeat(48), used = "c".repeat(48);

  const first = await h.po.addPreOrder(booking({ productShareToken: product, deliveryAddressShareToken: unused }));
  h.seed(`booking_product_links/${product}`, { bookingId: first, customerId: "c1" });
  h.seed(`delivery_address_links/${unused}`, { bookingId: first, customerId: "c1", usedAt: null });
  await h.po.deletePreOrder(first);
  assert.equal(h.records.has(`booking_product_links/${product}`), false);
  assert.equal(h.records.has(`delivery_address_links/${unused}`), false);

  const second = await h.po.addPreOrder(booking({ deliveryAddressShareToken: used }));
  h.seed(`delivery_address_links/${used}`, { bookingId: second, customerId: "c1", usedAt: 1 });
  await h.po.deletePreOrder(second);
  assert.equal(h.records.has(`delivery_address_links/${used}`), true, "link alamat yang sudah dipakai dibiarkan");
});

test("salinan jadwal di booking hanya diperbarui untuk field yang berubah", () => {
  const h = setup();
  const schedules = h.load("src/services/schedulesFirebase.ts");
  const stored = { tanggalBerangkat: "2999-01-01", rute: "Jepang → Indonesia", namaJastiper: "NAJMI", items: [] };

  assert.equal(schedules.scheduleCopyPatch({ ...stored }, stored), null, "tidak ada perubahan, tidak ada tulis");
  assert.deepEqual(
    plain(schedules.scheduleCopyPatch({ tanggalBerangkat: "2999-01-05", rute: stored.rute, namaJastiper: stored.namaJastiper }, stored)),
    { tanggalBerangkat: "2999-01-05" },
  );
  // Field jadwal lain (mis. status) tidak pernah disalin ke booking.
  assert.equal(schedules.scheduleCopyPatch({ status: "Closed", slotBeratKg: 10 }, stored), null);
});

test("ganti nama pelanggan ikut memperbarui salinan di pesanan dan bookingnya", async () => {
  const h = setup();
  const customers = h.load("src/services/customersFirebase.ts");
  h.seed("customer/c1", { nama: "BUDI", telpon: "0811" });
  h.seed("orders/o1", { idPelanggan: "c1", namaPelanggan: "BUDI", revision: 3 });
  h.seed("orders/o2", { idPelanggan: "c2", namaPelanggan: "BUDI", revision: 1 });
  h.seed("pre_orders/b1", { idPelanggan: "c1", namaPelanggan: "BUDI", noTelponPelanggan: "0811" });
  h.seed("shopping_notes/n1", { pelanggan: { id: "c1", nama: "BUDI" }, namaBarang: "Kitkat" });
  h.seed("shopping_notes/n2", { pelanggan: { id: "c2", nama: "BUDI" }, namaBarang: "Pocky" });

  const result = await customers.updateCustomer("c1", { nama: "budi santoso", telpon: "0822" }, { syncCopies: true });
  assert.deepEqual(plain(result), { syncedOrders: 1, syncedBookings: 1, syncedNotes: 1 });
  assert.deepEqual(plain(rec(h, "shopping_notes/n1").pelanggan), { id: "c1", nama: "BUDI SANTOSO" });
  assert.equal(rec(h, "shopping_notes/n2").pelanggan.nama, "BUDI", "catatan pelanggan lain tidak tersentuh");
  assert.equal(rec(h, "customer/c1").nama, "BUDI SANTOSO");
  assert.equal(rec(h, "orders/o1").namaPelanggan, "BUDI SANTOSO");
  assert.equal(rec(h, "orders/o1").revision, 4, "revisi pesanan naik agar form lama ditolak");
  assert.equal(rec(h, "orders/o2").namaPelanggan, "BUDI", "pelanggan lain bernama sama tidak tersentuh");
  assert.equal(rec(h, "pre_orders/b1").namaPelanggan, "BUDI SANTOSO");
  assert.equal(rec(h, "pre_orders/b1").noTelponPelanggan, "0822");
});

test("pelanggan yang masih punya pesanan atau booking tidak bisa dihapus", async () => {
  const h = setup();
  const customers = h.load("src/services/customersFirebase.ts");
  h.seed("customer/c1", { nama: "BUDI" });
  h.seed("customer/c2", { nama: "SARI" });
  h.seed("orders/o1", { idPelanggan: "c1" });
  h.seed("pre_orders/b1", { idPelanggan: "c1" });

  await assert.rejects(customers.deleteCustomer("c1"), /1 pesanan dan 1 booking/);
  assert.equal(h.records.has("customer/c1"), true);
  await customers.deleteCustomer("c2");
  assert.equal(h.records.has("customer/c2"), false);
});

test("alamat Indonesia dari link publik wajib lengkap dan wajar", () => {
  const h = setup();
  const { validateIndonesiaDeliveryAddress: validate } = h.load("src/utils/deliveryAddress.ts");
  const ok = { namaPenerima: "Budi", alamatPenerima: "Jl. Mawar 1", kodePos: "40123", noHp: "0812 3456 7890" };
  assert.equal(validate(ok), null);
  assert.match(validate({ ...ok, namaPenerima: "   " }), /Nama penerima/);
  assert.match(validate({ ...ok, alamatPenerima: "" }), /Alamat penerima/);
  assert.match(validate({ ...ok, kodePos: "4012" }), /5 angka/);
  assert.match(validate({ ...ok, noHp: "abc" }), /nomor HP/i);
});

test("ganti nama jastiper ikut memperbarui jadwal dan bookingnya; hapus ditolak bila masih punya jadwal", async () => {
  const h = setup();
  const jastipers = h.load("src/services/jastipersFirebase.ts");
  h.seed("jastipers/j1", { nama: "NAJMI" });
  h.seed("jastipers/j2", { nama: "RINA" });
  h.seed("departure_schedules/s1", { idJastiper: "j1", namaJastiper: "NAJMI" });
  h.seed("departure_schedules/s2", { idJastiper: "j9", namaJastiper: "NAJMI" });
  h.seed("pre_orders/b1", { idJadwal: "s1", namaJastiper: "NAJMI" });
  h.seed("pre_orders/b2", { idJadwal: "s2", namaJastiper: "NAJMI" });

  assert.equal(await jastipers.jastiperNameExists("rina", "j1"), true);
  assert.equal(await jastipers.jastiperNameExists("najmi", "j1"), false);

  const result = await jastipers.updateJastiper("j1", { nama: "najmi a" }, { syncCopies: true });
  assert.deepEqual(plain(result), { syncedSchedules: 1, syncedBookings: 1 });
  assert.equal(rec(h, "jastipers/j1").nama, "NAJMI A");
  assert.equal(rec(h, "departure_schedules/s1").namaJastiper, "NAJMI A");
  assert.equal(rec(h, "pre_orders/b1").namaJastiper, "NAJMI A");
  assert.equal(rec(h, "departure_schedules/s2").namaJastiper, "NAJMI", "jadwal jastiper lain tidak tersentuh");
  assert.equal(rec(h, "pre_orders/b2").namaJastiper, "NAJMI");

  await assert.rejects(jastipers.deleteJastiper("j1"), /1 jadwal/);
  assert.equal(h.records.has("jastipers/j1"), true);
  await jastipers.deleteJastiper("j2");
  assert.equal(h.records.has("jastipers/j2"), false);
});

test("harga catatan belanja: titik dan koma adalah pemisah ribuan", () => {
  const h = setup();
  const { parseShoppingNotePrice: parse } = h.load("src/utils/shoppingNotes.ts");
  assert.equal(parse("15.000"), 15000);
  assert.equal(parse("Rp 1.250.000"), 1250000);
  assert.equal(parse("15,000"), 15000);
  assert.equal(parse("15000"), 15000);
  assert.equal(parse("  "), 0);
  assert.equal(parse("abc"), null);
  assert.equal(parse("-500"), null);
});

test("booking ganda dicek ke server: hanya booking Pending pelanggan yang sama di jadwal yang sama", async () => {
  const h = setup();
  h.seed("departure_schedules/s1", schedule());
  const id = await h.po.addPreOrder(booking());
  assert.equal(await h.po.hasPendingBooking("c1", "s1"), true);
  assert.equal(await h.po.hasPendingBooking("c1", "s1", id), false, "booking yang sedang diedit tidak dihitung");
  assert.equal(await h.po.hasPendingBooking("c2", "s1"), false);
  assert.equal(await h.po.hasPendingBooking("c1", ""), false);
  await h.po.updatePreOrder(id, { status: "Selesai" });
  assert.equal(await h.po.hasPendingBooking("c1", "s1"), false, "titipan baru setelah booking lama selesai diperbolehkan");
});

test("tutup jadwal otomatis tetap jalan untuk booking tanpa daftar barang dan membulatkan per 0,5 kg", async () => {
  const h = setup();
  h.seed("settings/global", {});
  h.seed("departure_schedules/lama", schedule({ tanggalBerangkat: "2020-01-01" }));
  const { items, ...tanpaBarang } = booking({ idJadwal: "lama", totalKg: 2.3 });
  h.seed("pre_orders/legacy", tanpaBarang);
  await h.po.addPreOrder(booking({ idJadwal: "lama", idPelanggan: "c2" }));
  assert.deepEqual(plain(await h.po.checkAndProcessExpiredSchedules()), { closed: 1, converted: 2, failed: 0 });
  const legacy = h.entries("orders").find((o) => o.idPelanggan === "c1");
  assert.equal(legacy.kgCeil, 2.5);
  assert.equal(legacy.namaBarang, "");
});
