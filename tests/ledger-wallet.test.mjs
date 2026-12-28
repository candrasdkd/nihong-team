import assert from "node:assert/strict";
import test from "node:test";
import { ledgerHarness, entry } from "./helpers/ledger-harness.mjs";

const TANGGAL = "2026-12-28";
const summary = h => h.records.get("metadata/ledger_summary");
const yenEntry = (tipe, jumlahYen, kurs) => ({ ...entry(1, tipe), dompet: "JPY", jumlahYen, kurs });
/** Kas 54 juta dari transaksi lama, tanpa field yen sama sekali. */
function legacyCash() {
  const h = ledgerHarness();
  h.seed("ledger/lama", entry(54000000, "Masuk"));
  h.seed("metadata/ledger_summary", { totalMasuk: 54000000, totalKeluar: 0, totalSaldo: 54000000, lastUpdated: 1, revision: 7 });
  return { h, w: h.load("src/utils/ledgerWallet.ts") };
}
async function openedCash() {
  const { h, w } = legacyCash();
  await h.ledger.setYenOpening({ saldoRupiah: 39000000, jumlahYen: 130000, kurs: 113.8, tanggal: TANGGAL, expectedTotalSaldo: 54000000 });
  return { h, w };
}
const wallets = (h, w) => { const { rupiah, yen, yenNilai } = w.walletBalances(summary(h)); return { rupiah, yen, yenNilai, total: summary(h).totalSaldo }; };

test("saldo awal menyamakan bank dan yen, lalu mencatat selisihnya", async () => {
  const { h, w } = await openedCash();
  assert.deepEqual(wallets(h, w), { rupiah: 39000000, yen: 130000, yenNilai: 14794000, total: 53794000 });
  const row = h.entries("ledger").find(item => item.jenis === "saldo_awal");
  assert.equal(row.tipe, "Keluar");
  assert.equal(row.jumlah, 206000);
  assert.equal(h.records.get("ledger/lama").jumlah, 54000000, "transaksi lama tidak diubah");
  assert.equal(h.entries("ledger_audit").length, 1);
});

test("saldo awal hanya sekali dan ditolak bila total kas berubah sejak disetujui", async () => {
  const { h } = await openedCash();
  const input = { saldoRupiah: 1, jumlahYen: 1, kurs: 113.8, tanggal: TANGGAL, expectedTotalSaldo: 53794000 };
  await assert.rejects(h.ledger.setYenOpening(input), /sudah terisi/);
  const { h: fresh } = legacyCash();
  await assert.rejects(fresh.ledger.setYenOpening({ ...input, expectedTotalSaldo: 53000000 }), /baru saja berubah/);
  assert.equal(summary(fresh).totalSaldo, 54000000);
});

test("tukar rupiah ke yen tidak mengubah total, pemasukan, atau pengeluaran", async () => {
  const { h, w } = await openedCash();
  const before = summary(h);
  await h.ledger.createYenExchange({ arah: "beli", jumlahYen: 10000, jumlahRupiah: 1138000, tanggal: TANGGAL });
  assert.deepEqual(wallets(h, w), { rupiah: 37862000, yen: 140000, yenNilai: 15932000, total: 53794000 });
  assert.equal(summary(h).totalMasuk, before.totalMasuk);
  assert.equal(summary(h).totalKeluar, before.totalKeluar);
});

test("tukar yen ke rupiah hanya mencatat rugi atau untung kurs", async () => {
  const { h, w } = await openedCash();
  const id = await h.ledger.createYenExchange({ arah: "jual", jumlahYen: 50000, jumlahRupiah: 5600000, tanggal: TANGGAL });
  const row = h.records.get(`ledger/${id}`);
  assert.deepEqual([row.tipe, row.jumlah, row.nilaiYen], ["Keluar", 90000, 5690000]);
  assert.deepEqual(wallets(h, w), { rupiah: 44600000, yen: 80000, yenNilai: 9104000, total: 53704000 });
  const text = w.describeYenAmount(row, n => `Rp${n}`);
  assert.deepEqual({ ...text }, { main: "-¥50.000", sub: "+Rp5600000 · rugi kurs Rp90000", netral: true });
});

test("pesanan dibayar yen: untung lalu pindah dompet menyisakan modal keluar di bank", async () => {
  const { h, w } = await openedCash();
  await h.ledger.createLedgerEntry({ ...entry(238000, "Masuk"), kategori: "Keuntungan Bulanan" });
  await h.ledger.createYenExchange({ arah: "beli", jumlahYen: 10000, jumlahRupiah: 1138000, tanggal: TANGGAL });
  const after = wallets(h, w);
  assert.equal(after.rupiah - 39000000, -900000);
  assert.equal(after.yen - 130000, 10000);
  assert.equal(after.total - 53794000, 238000);
});

test("pengeluaran yen memakai kurs rata-rata dan mengosongkan dompet tanpa sisa nilai", async () => {
  const h = ledgerHarness(), w = h.load("src/utils/ledgerWallet.ts");
  await h.ledger.createLedgerEntry(yenEntry("Masuk", 100, 100));
  await h.ledger.createLedgerEntry(yenEntry("Masuk", 200, 115));
  const id = await h.ledger.createLedgerEntry(yenEntry("Keluar", 100));
  assert.equal(h.records.get(`ledger/${id}`).jumlah, 11000);
  assert.equal(h.records.get(`ledger/${id}`).kurs, 110);
  await h.ledger.createLedgerEntry(yenEntry("Keluar", 200));
  assert.deepEqual(wallets(h, w), { rupiah: 0, yen: 0, yenNilai: 0, total: 0 });
  await assert.rejects(h.ledger.createLedgerEntry(yenEntry("Keluar", 1)), /tidak cukup/);
});

test("edit keterangan tidak menggeser nilai yen, edit jumlah menghitung ulang", async () => {
  const { h, w } = await openedCash();
  const id = await h.ledger.createLedgerEntry(yenEntry("Keluar", 1000));
  await h.ledger.createYenExchange({ arah: "beli", jumlahYen: 50000, jumlahRupiah: 6000000, tanggal: TANGGAL });
  const before = wallets(h, w);
  await h.ledger.updateLedgerEntry(id, { keterangan: "Ongkir" });
  assert.deepEqual(wallets(h, w), before);
  await h.ledger.updateLedgerEntry(id, { jumlahYen: 2000 });
  assert.equal(wallets(h, w).yen, before.yen - 1000);
  // Memindahkan transaksi ke dompet rupiah mengembalikan yen-nya.
  await h.ledger.updateLedgerEntry(id, { dompet: "IDR", jumlah: 250000 });
  const row = h.records.get(`ledger/${id}`);
  assert.deepEqual([row.jumlah, row.jumlahYen, row.nilaiYen], [250000, null, null]);
  assert.equal(wallets(h, w).yen, before.yen + 1000);
  assert.equal(wallets(h, w).rupiah, before.rupiah - 250000);
});

test("tukar yen dan saldo awal tidak bisa diedit", async () => {
  const { h } = await openedCash();
  const opening = h.entries("ledger").find(row => row.jenis === "saldo_awal");
  await assert.rejects(h.ledger.updateLedgerEntry(opening.id, { jumlah: 5 }), /tidak bisa diedit/);
});

test("yen masuk yang sudah dipakai tidak bisa dibatalkan sendirian", async () => {
  const { h, w } = await openedCash();
  const opening = h.entries("ledger").find(row => row.jenis === "saldo_awal");
  const spent = await h.ledger.createLedgerEntry(yenEntry("Keluar", 5000));
  const before = wallets(h, w);
  await assert.rejects(h.ledger.deleteLedgerEntry(opening.id), /sudah dipakai/);
  assert.deepEqual(wallets(h, w), before);
  await h.ledger.voidLedgerEntries([opening.id, spent]);
  assert.deepEqual(wallets(h, w), { rupiah: 54000000, yen: 0, yenNilai: 0, total: 54000000 });
  await h.ledger.restoreLedgerEntry(opening.id);
  await h.ledger.restoreLedgerEntry(spent);
  assert.deepEqual(wallets(h, w), before);
});

test("ringkasan dari aplikasi versi lama dilengkapi tanpa mengubah total kas", async () => {
  const { h, w } = await openedCash();
  const { yenSaldo, yenNilai, yenTransaksi, ...old } = summary(h);
  // Versi lama menulis ulang ringkasan tanpa field yen saat "Sinkronisasi Saldo".
  h.seed("metadata/ledger_summary", old);
  assert.equal(w.hasYenSummary(summary(h)), false);
  h.queries.length = 0;
  await h.ledger.ensureYenSummary();
  assert.deepEqual(wallets(h, w), { rupiah: 39000000, yen: 130000, yenNilai: 14794000, total: 53794000 });
  assert.equal(h.queries.length, 1);
  assert.equal(h.queries[0].constraints[0].field, "jumlahYen", "hanya membaca transaksi yen");
});

test("dua pengeluaran yen bersamaan tidak bisa membuat dompet minus", async () => {
  const { h } = await openedCash();
  const results = await Promise.allSettled([h.ledger.createLedgerEntry(yenEntry("Keluar", 80000)), h.ledger.createLedgerEntry(yenEntry("Keluar", 80000))]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(summary(h).yenSaldo, 50000);
});

test("modal belanja dari dompet yen mengikuti nilai rupiahnya", async () => {
  const { h, w } = await openedCash();
  await h.ledger.createLedgerEntry(yenEntry("Keluar", 10000), { trackAsCapital: true });
  const advance = h.entries("capitalAdvances")[0];
  assert.equal(advance.jumlah, 1138000);
  await h.capital.returnCapitalAdvance(advance.id);
  assert.deepEqual(wallets(h, w), { rupiah: 40138000, yen: 120000, yenNilai: 13656000, total: 53794000 });
});

test("kurs dan jumlah yen yang salah ketik ditolak tanpa tulisan", async () => {
  const { h } = await openedCash();
  const count = h.entries("ledger").length;
  for (const kurs of [undefined, 0, 1.138, 1138, NaN]) await assert.rejects(h.ledger.createLedgerEntry(yenEntry("Masuk", 1000, kurs)), /Kurs/);
  for (const jumlahYen of [0, -5, 1.5, undefined]) await assert.rejects(h.ledger.createLedgerEntry(yenEntry("Masuk", jumlahYen, 113.8)), /yen/);
  await assert.rejects(h.ledger.createYenExchange({ arah: "beli", jumlahYen: 10000, jumlahRupiah: 113800, tanggal: TANGGAL }).then(() => h.ledger.createYenExchange({ arah: "beli", jumlahYen: 10000, jumlahRupiah: 11380, tanggal: TANGGAL })), /Kurs/);
  assert.equal(h.entries("ledger").length, count + 1);
});

test("tukar yen tanpa selisih tidak ikut filter pemasukan maupun laporan publik", async () => {
  const { h } = await openedCash();
  await h.ledger.createYenExchange({ arah: "beli", jumlahYen: 10000, jumlahRupiah: 1138000, tanggal: TANGGAL });
  const { filterLedger } = h.load("src/utils/ledger.ts");
  const rows = await h.ledger.fetchLedger();
  assert.equal(filterLedger(rows, {}).length, 3);
  assert.equal(filterLedger(rows, { type: "Masuk" }).length, 1);
  const shared = h.load("src/services/ledgerReportsFirebase.ts").publicLedgerRows(filterLedger(rows, {}));
  assert.equal(shared.length, 2);
  assert.equal(shared.some(row => "jumlahYen" in row || "nilaiYen" in row), false);
});

test("urutan acak: ringkasan selalu sama dengan hitung ulang dan dompet berjumlah total kas", async () => {
  // Pengacak tetap supaya kegagalan bisa diulang.
  let seed = 20261228;
  const random = max => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % max; };
  for (let round = 0; round < 25; round++) {
    const { h, w } = await openedCash();
    for (let step = 0; step < 40; step++) {
      const rows = h.entries("ledger").filter(row => row.id !== "lama");
      const pick = rows[random(rows.length)];
      const yen = 1 + random(60000), kurs = 100 + random(300) / 10;
      const actions = [
        () => h.ledger.createLedgerEntry(entry(1 + random(900000), random(2) ? "Masuk" : "Keluar")),
        () => h.ledger.createLedgerEntry(yenEntry("Masuk", yen, kurs)),
        () => h.ledger.createLedgerEntry(yenEntry("Keluar", yen)),
        () => h.ledger.createYenExchange({ arah: random(2) ? "beli" : "jual", jumlahYen: yen, jumlahRupiah: Math.round(yen * kurs), tanggal: TANGGAL }),
        () => h.ledger.deleteLedgerEntry(pick.id),
        () => h.ledger.restoreLedgerEntry(pick.id),
        () => h.ledger.updateLedgerEntry(pick.id, { dompet: random(2) ? "JPY" : "IDR", jumlah: 1 + random(500000), jumlahYen: yen, kurs }),
      ];
      // Penolakan (saldo kurang, sudah dibatalkan) sah; yang diuji adalah angka sesudahnya.
      try { await actions[random(actions.length)](); } catch (error) { assert.ok(error instanceof Error || error?.message, String(error)); }
      const current = summary(h);
      const recount = h.load("src/utils/ledger.ts").summarizeLedger(h.entries("ledger"));
      for (const key of ["totalMasuk", "totalKeluar", "totalSaldo", "yenSaldo", "yenNilai", "yenTransaksi"]) assert.equal(current[key], recount[key], `${key} ronde ${round} langkah ${step}`);
      const rupiah = h.entries("ledger").reduce((sum, row) => sum + w.rupiahChange(row), 0);
      assert.equal(rupiah + current.yenNilai, current.totalSaldo);
      assert.ok(current.yenSaldo >= 0 && current.yenNilai >= 0 && (current.yenSaldo > 0) === (current.yenNilai > 0));
    }
  }
});
