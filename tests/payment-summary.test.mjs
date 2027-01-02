import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { dpBillAmount, getPaymentSummary, settlementBillLine } from "../src/utils/payment.ts";

const rp = (amount) => `Rp ${amount}`;

test("status menentukan lunas atau belum tanpa nominal pembayaran", () => {
  assert.deepEqual(getPaymentSummary({ status: "Belum Membayar" }, 1000000), { paid: 0, remaining: 1000000, percent: 0, partial: false });
  assert.deepEqual(getPaymentSummary({ status: "DP Terbayar" }, 1000000), { paid: 0, remaining: 1000000, percent: 0, partial: false });
  assert.deepEqual(getPaymentSummary({ status: "Selesai" }, 1000000), { paid: 1000000, remaining: 0, percent: 100, partial: false });
  assert.deepEqual(getPaymentSummary({ status: "Selesai" }, 0), { paid: 0, remaining: 0, percent: 0, partial: false });
});

test("nominal di pesanan lama tetap mengurangi tagihan selama statusnya DP Terbayar", () => {
  const lama = { dpNominal: 300000, pelunasanNominal: 200000 };
  assert.deepEqual(getPaymentSummary({ ...lama, status: "DP Terbayar" }, 1000000), { paid: 500000, remaining: 500000, percent: 50, partial: true });
  assert.equal(getPaymentSummary({ ...lama, status: "Menunggu Pelunasan" }, 1000000).remaining, 500000);
  assert.equal(getPaymentSummary({ ...lama, status: "Belum Membayar" }, 1000000).remaining, 1000000);
  assert.equal(getPaymentSummary({ ...lama, status: "Selesai" }, 1000000).remaining, 0);
});

test("pembayaran berlebih tidak membuat sisa minus, dan sisa kecil tidak dibulatkan jadi 100%", () => {
  assert.deepEqual(getPaymentSummary({ status: "DP Terbayar", dpNominal: 1200000 }, 1000000), { paid: 1000000, remaining: 0, percent: 100, partial: false });
  const hampir = getPaymentSummary({ status: "DP Terbayar", dpNominal: 999999 }, 1000000);
  assert.equal(hampir.percent, 99);
  assert.equal(hampir.remaining, 1);
});

test("pesan tagihan DP selalu 50% dari total", () => {
  assert.equal(dpBillAmount(1000000), 500000);
  assert.equal(dpBillAmount(1000001), 500001);
});

test("pesan barang tiba menyebut tagihan sesuai status", () => {
  assert.equal(settlementBillLine({ status: "Belum Membayar" }, 1000, rp), "Total Tagihan: *Rp 1000*");
  assert.equal(settlementBillLine({ status: "DP Terbayar" }, 1000, rp), "Total Tagihan: *Rp 1000* (belum dikurangi DP yang sudah dibayar)");
  assert.equal(settlementBillLine({ status: "DP Terbayar", dpNominal: 400, pelunasanNominal: 100 }, 1000, rp), "Sisa Tagihan: *Rp 500*");
  assert.equal(settlementBillLine({ status: "Selesai", dpNominal: 400 }, 1000, rp), "Tagihan: *Sudah lunas*");
});

test("tidak ada lagi kode yang mencatat nominal DP atau pelunasan", async () => {
  const src = new URL("../src/", import.meta.url);
  const files = (await readdir(src, { recursive: true })).filter((name) => /\.tsx?$/.test(name));
  for (const name of files) {
    const code = await readFile(new URL(name, src), "utf8");
    assert.doesNotMatch(code, /(dp|pelunasan)(Tanggal|Metode|Catatan)|updateOrderPayment|(dp|pelunasan)Nominal:/, name);
  }
});
