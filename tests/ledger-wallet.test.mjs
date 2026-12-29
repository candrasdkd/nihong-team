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
  const { yenSaldo, yenNilai, yenTransaksi, yenMasuk, yenKeluar, ...old } = summary(h);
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

const progress = (h, w, id) => { const advance = h.records.get(`capitalAdvances/${id}`); return { ...w.capitalProgress(advance, advance.returnedAmount), status: advance.status }; };

test("modal yen tercatat dan kembali dalam yen tanpa menggeser total kas", async () => {
  const { h, w } = await openedCash();
  const before = wallets(h, w);
  const id = await h.ledger.createLedgerEntry(yenEntry("Keluar", 10000), { trackAsCapital: true });
  assert.deepEqual(progress(h, w, id), { mataUang: "JPY", total: 10000, kembali: 0, sisa: 10000, status: "belum_kembali" });
  assert.equal(h.records.get(`capitalAdvances/${id}`).jumlah, 1138000);
  // Kurs rata-rata dompet berubah di tengah jalan; nilai modal tetap memakai kurs saat keluar.
  await h.ledger.createYenExchange({ arah: "beli", jumlahYen: 50000, jumlahRupiah: 6000000, tanggal: TANGGAL });
  await h.capital.returnCapitalAdvance(id, { jumlah: 3333, tanggal: TANGGAL, metode: "Cash" });
  assert.deepEqual(progress(h, w, id), { mataUang: "JPY", total: 10000, kembali: 3333, sisa: 6667, status: "belum_kembali" });
  await assert.rejects(h.capital.returnCapitalAdvance(id, { jumlah: 6668, tanggal: TANGGAL, metode: "Cash" }), /melebihi sisa/);
  await h.capital.returnCapitalAdvance(id);
  assert.equal(progress(h, w, id).status, "sudah_kembali");
  assert.deepEqual(wallets(h, w), { rupiah: before.rupiah - 6000000, yen: before.yen + 50000, yenNilai: before.yenNilai + 6000000, total: before.total });
});

test("modal yen yang kembali dalam rupiah mencatat uang yang diterima dan melunasi yennya", async () => {
  const { h, w } = await openedCash();
  const id = await h.ledger.createLedgerEntry(yenEntry("Keluar", 10000), { trackAsCapital: true });
  const spent = wallets(h, w);
  const input = { jumlah: 4000, dompet: "IDR", tanggal: TANGGAL, metode: "Transfer" };
  await assert.rejects(h.capital.returnCapitalAdvance(id, input), /rupiah yang diterima/);
  await assert.rejects(h.capital.returnCapitalAdvance(id, { ...input, diterima: 4600 }), /Kurs/);
  await h.capital.returnCapitalAdvance(id, { ...input, diterima: 460000, requestId: "terima" });
  const row = h.records.get("ledger/terima");
  assert.deepEqual([row.jumlah, row.modalKembali, row.jumlahYen, row.keterangan], [460000, 455200, undefined, "Pengembalian modal: Modal belanja (¥4.000)"]);
  assert.deepEqual(wallets(h, w), { ...spent, rupiah: spent.rupiah + 460000, total: spent.total + 460000 });
  assert.equal(progress(h, w, id).sisa, 6000);
  // Batal dan pulihkan memakai nilai modalnya, bukan uang yang diterima.
  await h.ledger.deleteLedgerEntry("terima");
  assert.equal(progress(h, w, id).kembali, 0);
  assert.deepEqual(wallets(h, w), spent);
  await h.ledger.restoreLedgerEntry("terima");
  assert.equal(progress(h, w, id).sisa, 6000);
});

test("modal rupiah yang kembali dalam yen masuk dompet yen senilai modalnya", async () => {
  const { h, w } = await openedCash();
  const before = wallets(h, w);
  const id = await h.ledger.createLedgerEntry(entry(1138000), { trackAsCapital: true });
  assert.equal(h.records.get(`capitalAdvances/${id}`).jumlahYen, null);
  await h.capital.returnCapitalAdvance(id, { jumlah: 1138000, dompet: "JPY", diterima: 10000, tanggal: TANGGAL, metode: "Cash" });
  assert.equal(progress(h, w, id).status, "sudah_kembali");
  assert.deepEqual(wallets(h, w), { rupiah: before.rupiah - 1138000, yen: before.yen + 10000, yenNilai: before.yenNilai + 1138000, total: before.total });
});

test("modal yen dari rilis sebelumnya tetap terbaca dan kembali sebagai yen", async () => {
  const { h, w } = await openedCash();
  const id = await h.ledger.createLedgerEntry(yenEntry("Keluar", 10000), { trackAsCapital: true });
  const { jumlahYen, ...old } = h.records.get(`capitalAdvances/${id}`);
  assert.equal(jumlahYen, 10000);
  h.seed(`capitalAdvances/${id}`, { ...old, createdAt: Date.UTC(2026, 11, 28, 12) });
  h.seed("capitalAdvances/lama", { ledgerEntryIdKeluar: "tidak-dibaca", tanggalKeluar: "2026-01-01", jumlah: 500000, returnedAmount: 0, status: "belum_kembali", createdAt: Date.UTC(2026, 0, 1) });
  h.reads.length = 0;
  const rows = await new Promise((resolve, reject) => h.capital.subscribeCapitalAdvances("belum_kembali", resolve, reject));
  assert.equal(rows.find(row => row.id === id).jumlahYen, 10000);
  assert.equal(rows.find(row => row.id === "lama").jumlahYen, undefined);
  assert.equal(h.reads.includes("ledger/tidak-dibaca"), false, "modal lama tidak menambah pembacaan");
  await h.capital.returnCapitalAdvance(id, { jumlah: 2500, tanggal: TANGGAL, metode: "Cash" });
  assert.deepEqual(progress(h, w, id), { mataUang: "JPY", total: 10000, kembali: 2500, sisa: 7500, status: "belum_kembali" });
});

test("jumlah modal yen tidak bisa diubah setelah ada pengembalian", async () => {
  const { h, w } = await openedCash();
  const id = await h.ledger.createLedgerEntry(yenEntry("Keluar", 10000), { trackAsCapital: true });
  await h.ledger.updateLedgerEntry(id, { jumlahYen: 12000 });
  assert.equal(progress(h, w, id).total, 12000);
  await h.capital.returnCapitalAdvance(id, { jumlah: 2000, tanggal: TANGGAL, metode: "Cash", requestId: "kembali" });
  await assert.rejects(h.ledger.updateLedgerEntry(id, { jumlahYen: 15000 }), /sudah ada pengembaliannya/);
  await assert.rejects(h.ledger.updateLedgerEntry(id, { dompet: "IDR", jumlah: 2000000 }), /sudah ada pengembaliannya/);
  await h.ledger.updateLedgerEntry(id, { keterangan: "Belanja Tokyo" });
  assert.equal(progress(h, w, id).kembali, 2000);
  await h.ledger.deleteLedgerEntry("kembali");
  await h.ledger.updateLedgerEntry(id, { dompet: "IDR", jumlah: 2000000 });
  assert.deepEqual(progress(h, w, id), { mataUang: "IDR", total: 2000000, kembali: 0, sisa: 2000000, status: "belum_kembali" });
});

test("untung bulanan rupiah dan yen tersimpan bersama ke dompetnya masing-masing", async () => {
  const { h, w } = await openedCash();
  const before = wallets(h, w);
  const details = { ...entry(0, "Masuk"), kategori: "Keuntungan Bulanan", keterangan: "Laba bersih periode Desember" };
  const both = w.profitEntries(details, { idr: 2500000, jpy: 30000, kurs: 113.8 }, true);
  assert.deepEqual(Array.from(both, row => [row.dompet, row.jumlah, row.keterangan]), [
    ["IDR", 2500000, "Laba bersih periode Desember (pesanan Rupiah)"], ["JPY", 3414000, "Laba bersih periode Desember (pesanan Yen)"],
  ]);
  await h.ledger.createLedgerEntries(both);
  assert.deepEqual(wallets(h, w), { rupiah: before.rupiah + 2500000, yen: before.yen + 30000, yenNilai: before.yenNilai + 3414000, total: before.total + 5914000 });
  assert.equal(summary(h).yenMasuk, 30000);
  // Hanya yen (rupiahnya sudah pernah dicatat), dan bulan tanpa pesanan yen.
  assert.equal(w.profitEntries(details, { idr: 0, jpy: 30000, kurs: 113.8 }, true).length, 1);
  assert.equal(w.profitEntries(details, { idr: 5, jpy: 0, kurs: 0 }, false)[0].keterangan, "Laba bersih periode Desember");
  // Kurs salah pada baris yen membatalkan baris rupiahnya juga.
  const count = h.entries("ledger").length;
  await assert.rejects(h.ledger.createLedgerEntries(w.profitEntries(details, { idr: 2500000, jpy: 30000, kurs: 1.138 }, true)), /Kurs/);
  assert.equal(h.entries("ledger").length, count);
});

test("total pemasukan dan pengeluaran yen tidak menghitung tukar dan saldo awal", async () => {
  const { h } = await openedCash();
  await h.ledger.createYenExchange({ arah: "beli", jumlahYen: 10000, jumlahRupiah: 1138000, tanggal: TANGGAL });
  const spent = await h.ledger.createLedgerEntry(yenEntry("Keluar", 700));
  await h.ledger.createLedgerEntry(yenEntry("Masuk", 2000, 114));
  assert.deepEqual([summary(h).yenMasuk, summary(h).yenKeluar], [2000, 700]);
  await h.ledger.deleteLedgerEntry(spent);
  assert.equal(summary(h).yenKeluar, 0);
  // Ringkasan dari rilis pertama dompet yen belum punya kedua angka ini.
  const { yenMasuk, yenKeluar, ...old } = summary(h);
  h.seed("metadata/ledger_summary", old);
  await h.ledger.ensureYenSummary();
  assert.deepEqual([summary(h).yenMasuk, summary(h).yenKeluar, summary(h).yenSaldo], [yenMasuk, yenKeluar, old.yenSaldo]);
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
    const modalKembali = new Map(); // id pengembalian → bagian modal yang diminta, dalam mata uang modalnya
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
        () => h.ledger.createLedgerEntry(random(2) ? yenEntry("Keluar", yen) : entry(1 + random(900000)), { trackAsCapital: true }),
        async () => {
          const pending = h.entries("capitalAdvances").filter(row => row.status === "belum_kembali");
          const advance = pending[random(pending.length)];
          if (!advance) return;
          const { mataUang, sisa } = w.capitalProgress(advance, advance.returnedAmount);
          const modal = random(3) ? 1 + random(sisa) : sisa, dompet = random(2) ? "JPY" : "IDR", requestId = `kembali-${round}-${step}`;
          await h.capital.returnCapitalAdvance(advance.id, { jumlah: modal, dompet, diterima: Math.round(mataUang === "JPY" ? modal * kurs : modal / kurs), tanggal: TANGGAL, metode: "Cash", requestId });
          modalKembali.set(requestId, modal);
        },
        () => h.ledger.updateLedgerEntry(pick.id, { dompet: random(2) ? "JPY" : "IDR", jumlah: 1 + random(500000), jumlahYen: yen, kurs }),
      ];
      // Penolakan (saldo kurang, sudah dibatalkan) sah; yang diuji adalah angka sesudahnya.
      try { await actions[random(actions.length)](); } catch (error) { assert.ok(error instanceof Error || error?.message, String(error)); }
      const current = summary(h);
      const recount = h.load("src/utils/ledger.ts").summarizeLedger(h.entries("ledger"));
      for (const key of ["totalMasuk", "totalKeluar", "totalSaldo", "yenSaldo", "yenNilai", "yenTransaksi", "yenMasuk", "yenKeluar"]) assert.equal(current[key], recount[key], `${key} ronde ${round} langkah ${step}`);
      const rupiah = h.entries("ledger").reduce((sum, row) => sum + w.rupiahChange(row), 0);
      assert.equal(rupiah + current.yenNilai, current.totalSaldo);
      for (const advance of h.entries("capitalAdvances")) {
        const returns = h.entries("ledger").filter(row => row.capitalRole === "return" && row.capitalAdvanceId === advance.id && !row.voidedAt);
        const { kembali, sisa } = w.capitalProgress(advance, advance.returnedAmount);
        assert.equal(kembali, returns.reduce((sum, row) => sum + modalKembali.get(row.id), 0), `modal ${advance.id} ronde ${round} langkah ${step}`);
        assert.equal(advance.returnedAmount, returns.reduce((sum, row) => sum + row.modalKembali, 0));
        if (advance.status !== "dibatalkan") assert.equal(advance.status, sisa === 0 ? "sudah_kembali" : "belum_kembali");
      }
      assert.ok(current.yenSaldo >= 0 && current.yenNilai >= 0 && (current.yenSaldo > 0) === (current.yenNilai > 0));
    }
  }
});
