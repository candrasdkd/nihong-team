import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { ledgerHarness } from "./helpers/ledger-harness.mjs";

async function load(path, replace = (s) => s) {
  const source = replace(await readFile(new URL(path, import.meta.url), "utf8"));
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import(`data:text/javascript,${encodeURIComponent(js)}`);
}

// bookingWarnings mengimpor ./date (dan ./format); harness memuat import relatif itu.
// Objek dari vm punya prototype berbeda; samakan agar deepEqual bisa membandingkan.
const toPlain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const w = Object.fromEntries(
  Object.entries(ledgerHarness().load("src/utils/bookingWarnings.ts"))
    .map(([name, fn]) => [name, typeof fn === "function" ? (...args) => toPlain(fn(...args)) : fn]),
);
const pricingJs = ts.transpileModule(await readFile(new URL("../src/utils/orderPricing.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const paymentJs = ts.transpileModule(await readFile(new URL("../src/utils/payment.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const toUrl = (js) => `data:text/javascript,${encodeURIComponent(js)}`;
const summary = await load("../src/utils/scheduleSummary.ts", (s) => s
  .replace(/from "\.\/payment"/, `from "${toUrl(paymentJs.replace(/import[^;]+;/g, ""))}"`)
  .replace(/from "\.\/orderPricing"/, `from "${toUrl(pricingJs)}"`));

const schedule = { status: "Open", slotBeratKg: 50, beratTerpakai: 45, tanggalLastDrop: "2026-12-20" };

test("tanggal panjang bahasa Indonesia tanpa geser zona waktu", () => {
  assert.equal(w.getBookingWarnings({ schedule, totalKg: 0, isNewOnSchedule: true, today: "2026-12-21" })
    .some((x) => x.includes("20 Desember 2026")), true, "last drop memakai nama bulan penuh");
});

test("label kapasitas menampilkan kelebihan, bukan Sisa 0", () => {
  assert.deepEqual(w.capacityBalanceLabel(50, 81), { label: "Lebih 31.0 Kg", tone: "over" });
  assert.deepEqual(w.capacityBalanceLabel(50, 50), { label: "Penuh · Sisa 0.0 Kg", tone: "full" });
  assert.deepEqual(w.capacityBalanceLabel(50, 46), { label: "Sisa 4.0 Kg", tone: "low" });
  assert.deepEqual(w.capacityBalanceLabel(46, 5.8), { label: "Sisa 40.2 Kg", tone: "ok" });
});

test("edit berat di tabel menghitung kelebihan kapasitas jadwal", () => {
  const rows = [{ id: "a", totalKg: 30 }, { id: "b", totalKg: 15 }];
  assert.equal(w.capacityOverflowKg({ id: "s1", slotBeratKg: 50 }, rows, "b", 20), 0);
  assert.equal(w.capacityOverflowKg({ id: "s1", slotBeratKg: 50 }, rows, "b", 21.5), 1.5);
  assert.equal(w.capacityOverflowKg({ id: "__unscheduled__", slotBeratKg: 0 }, rows, "b", 99), 0);
});

test("form booking punya pilihan belum ada jastiper yang menyimpan idJadwal kosong", async () => {
  const form = await readFile(new URL("../src/components/PreOrder/PreOrderFormModal.tsx", import.meta.url), "utf8");
  assert.match(form, /Belum ada jastiper/);
  assert.match(form, /const savedScheduleId = isNoSchedule \? "" : idJadwal/);
  assert.match(form, /rute: isNoSchedule \? ruteTanpaJadwal/);
});

test("booking melebihi sisa kapasitas memberi peringatan", () => {
  const out = w.getBookingWarnings({ schedule, totalKg: 8, isNewOnSchedule: true, today: "2026-12-13" });
  assert.equal(out.length, 1);
  assert.match(out[0], /melebihi sisa kapasitas 5 kg/);
  assert.deepEqual(w.getBookingWarnings({ schedule, totalKg: 5, isNewOnSchedule: true, today: "2026-12-13" }), []);
});

test("edit booking di jadwal yang sama tidak menghitung beratnya dua kali", () => {
  const out = w.getBookingWarnings({ schedule, totalKg: 10, existingKgOnSchedule: 6, isNewOnSchedule: false, today: "2026-12-13" });
  assert.deepEqual(out, []);
});

test("jadwal tutup, penuh, dan lewat last drop", () => {
  const out = w.getBookingWarnings({
    schedule: { status: "Closed", slotBeratKg: 50, beratTerpakai: 73, tanggalLastDrop: "2026-12-10" },
    totalKg: 2, isNewOnSchedule: true, today: "2026-12-13",
  });
  assert.equal(out.length, 3);
  assert.match(out[0], /ditutup/);
  assert.match(out[1], /10 Desember 2026/);
  assert.match(out[2], /sudah penuh/);
});

test("ringkasan trip menjumlahkan tagihan, pembayaran, dan profit", () => {
  const s = summary.summarizeScheduleOrders([
    { tipeNominal: "IDR", totalPembayaran: 1000, totalKeuntungan: 200, dpNominal: 1000, pelunasanNominal: 0, hargaJastipMarkup: 0, hargaOngkirMarkup: 1000, jumlahKg: 2 },
    { tipeNominal: "IDR", totalPembayaran: 500, totalKeuntungan: 100, dpNominal: 200, pelunasanNominal: 0, hargaJastipMarkup: 500, hargaOngkirMarkup: 0, jumlahKg: 1.5 },
    { tipeNominal: "IDR", totalPembayaran: 0, totalKeuntungan: 0, hargaJastipMarkup: 0, hargaOngkirMarkup: 0, jumlahKg: 3 },
    { tipeNominal: "JPY", totalPembayaran: 9000, totalKeuntungan: 1000, hargaJastipMarkup: 0, hargaOngkirMarkup: 9000, jumlahKg: 1 },
  ]);
  assert.deepEqual(s, { count: 4, jpyCount: 1, needsPrice: 1, lunas: 1, total: 1500, paid: 1200, remaining: 300, profit: 300, totalKg: 7.5 });
});

test("form booking, pindah booking, dan halaman jadwal terhubung", async () => {
  const read = (p) => readFile(new URL(p, import.meta.url), "utf8");
  const [form, preorders, orders, detail] = await Promise.all([
    read("../src/components/PreOrder/PreOrderFormModal.tsx"),
    read("../src/services/preOrdersFirebase.ts"),
    read("../src/services/ordersFirebase.ts"),
    read("../src/pages/PreOrderDetailPage.tsx"),
  ]);
  assert.match(form, /bookingWarnings\.length > 0 && !confirmedWarnings/);
  assert.match(preorders, /idJadwal: preOrderData\.idJadwal \|\| ""/);
  assert.match(orders, /idJadwal: String\(raw\.idJadwal \?\? ""\)/);
  assert.match(orders, /ui\.idJadwal !== undefined/, "edit pesanan tidak boleh menghapus jadwal asal");
  assert.match(detail, /!isRotated && schedule\.id !== "__unscheduled__"/, "ringkasan keuangan tidak tampil untuk booking tanpa jadwal");
});

test("booking Pending di jadwal Closed tetap tampil di daftar", async () => {
  const hook = await readFile(new URL("../src/hooks/usePreOrders.ts", import.meta.url), "utf8");
  assert.doesNotMatch(hook, /sch\.status === "Closed"\) return/);
});

test("form jadwal menolak last drop setelah keberangkatan dan slot kosong", async () => {
  const form = await readFile(new URL("../src/components/Schedule/ScheduleFormModal.tsx", import.meta.url), "utf8");
  assert.match(form, /if \(tanggalLastDrop > tanggalBerangkat\)/);
  assert.match(form, /slotKg === null \|\| slotKg <= 0/);
});
