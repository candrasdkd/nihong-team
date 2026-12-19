// Logika kalkulator ongkir domestik Jepang (Yamato dan Letter Pack).
import assert from "node:assert/strict";
import test from "node:test";
import { ledgerHarness } from "./helpers/ledger-harness.mjs";

const h = ledgerHarness();
const yamato = h.load("src/utils/yamato.ts");
const letterPack = h.load("src/utils/letterPack.ts");
const estimate = h.load("src/utils/shippingEstimate.ts");
const plain = (value) => JSON.parse(JSON.stringify(value));

test("tanpa dimensi, ukuran Yamato diperkirakan dari berat saja", () => {
  const sizing = plain(yamato.yamatoSizeForParcel({ weightKg: 1.5 }));
  assert.equal(sizing.size, 60);
  assert.equal(sizing.decidedBy, "weight");
  assert.equal(sizing.sizeByDimensions, null);
  assert.equal(yamato.yamatoSizeForParcel({ weightKg: 2.1 }).size, 80);
});

test("ukuran Yamato memakai yang lebih besar antara berat dan P+L+T", () => {
  // Ringan tapi besar: dimensi yang menentukan.
  const bulky = plain(yamato.yamatoSizeForParcel({ weightKg: 1, lengthCm: 40, widthCm: 30, heightCm: 25 }));
  assert.equal(bulky.size, 100);
  assert.equal(bulky.totalCm, 95);
  assert.equal(bulky.decidedBy, "dimensions");
  // Kecil tapi berat: berat yang menentukan.
  const dense = plain(yamato.yamatoSizeForParcel({ weightKg: 12, lengthCm: 20, widthCm: 20, heightCm: 15 }));
  assert.equal(dense.size, 120);
  assert.equal(dense.decidedBy, "weight");
  // Dimensi yang tidak lengkap diabaikan.
  assert.equal(yamato.yamatoSizeForParcel({ weightKg: 1, lengthCm: 90, widthCm: 0 }).size, 60);
});

test("paket di luar batas Takkyubin ditolak dengan alasannya", () => {
  assert.deepEqual(plain(yamato.yamatoSizeForParcel({ weightKg: 31 })), { ok: false, reason: "weight-over" });
  assert.deepEqual(plain(yamato.yamatoSizeForParcel({ weightKg: 0 })), { ok: false, reason: "weight-invalid" });
  assert.deepEqual(
    plain(yamato.yamatoSizeForParcel({ weightKg: 5, lengthCm: 100, widthCm: 60, heightCm: 50 })),
    { ok: false, reason: "dimensions-over" },
  );
  // Ukuran 200 masih diterima (maksimal 30 kg).
  assert.equal(yamato.yamatoSizeForParcel({ weightKg: 5, lengthCm: 100, widthCm: 50, heightCm: 50 }).size, 200);
});

test("tarif per ukuran sama dengan perhitungan lama berbasis berat", () => {
  const old = yamato.estimateYamatoByRouteAndWeight("Osaka", "Tokyo", 3);
  assert.equal(yamato.yamatoRateForSize("Osaka", "Tokyo", old.size), old.amountYen);
  const table = plain(yamato.yamatoRateTable("Osaka", "Tokyo"));
  assert.deepEqual(table.map((row) => row.size), [60, 80, 100, 120, 140, 160, 180, 200]);
  assert.ok(table.every((row, index) => index === 0 || row.amountYen > table[index - 1].amountYen), "tarif naik mengikuti ukuran");
  // Dalam prefektur yang sama memakai tarif khusus yang tidak lebih mahal.
  assert.ok(yamato.yamatoRateForSize("Osaka", "Osaka", 60) <= yamato.yamatoRateForSize("Osaka", "Kyoto", 60));
});

test("kelayakan Letter Pack mengikuti berat, ukuran amplop, dan tebal", () => {
  const flat = { weightKg: 0.5, lengthCm: 30, widthCm: 20, heightCm: 2 };
  assert.equal(letterPack.checkLetterPack("light", flat).status, "ok");
  assert.equal(letterPack.checkLetterPack("plus", flat).status, "ok");
  // Urutan sisi tidak penting: sisi terpendek dianggap tebal.
  assert.equal(letterPack.checkLetterPack("light", { weightKg: 0.5, lengthCm: 2, widthCm: 30, heightCm: 20 }).status, "ok");
  const thick = { ...flat, heightCm: 5 };
  assert.equal(letterPack.checkLetterPack("light", thick).status, "no");
  assert.equal(letterPack.checkLetterPack("plus", thick).status, "ok");
  assert.equal(letterPack.checkLetterPack("plus", { ...flat, lengthCm: 40 }).status, "no");
  assert.equal(letterPack.checkLetterPack("plus", { weightKg: 4.5 }).status, "no");
  // Tanpa dimensi kelayakan belum bisa dipastikan.
  assert.equal(letterPack.checkLetterPack("light", { weightKg: 1 }).status, "unknown");
});

test("pesan estimasi menyebut dimensi hanya bila diukur", () => {
  const measured = yamato.yamatoSizeForParcel({ weightKg: 1, lengthCm: 40, widthCm: 30, heightCm: 25 });
  const text = estimate.buildYamatoEstimateMessage({ origin: "Osaka", destination: "Tokyo", weightKg: 1, sizing: measured, amountYen: 1650 });
  assert.match(text, /Rute: Osaka → Tokyo/);
  assert.match(text, /Ukuran paket: 100 \(P\+L\+T 95 cm/);
  assert.match(text, /\*¥1\.650\*/);
  const byWeight = yamato.yamatoSizeForParcel({ weightKg: 1 });
  assert.match(
    estimate.buildYamatoEstimateMessage({ origin: "Osaka", destination: "Tokyo", weightKg: 1, sizing: byWeight, amountYen: 940 }),
    /Ukuran minimum berdasarkan berat: 60/,
  );
  assert.match(estimate.buildLetterPackEstimateMessage({ type: "plus", weightKg: 0.5 }), /Letter Pack Plus[^]*\*¥600\*/);
});
