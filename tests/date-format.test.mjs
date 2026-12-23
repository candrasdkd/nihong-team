// Format tanggal pelanggan wajib nama bulan penuh dan tidak boleh bergeser
// satu hari karena zona waktu (lihat AGENTS.md §2).
import assert from "node:assert/strict";
import test from "node:test";
import { ledgerHarness } from "./helpers/ledger-harness.mjs";

const { load } = ledgerHarness();
const date = load("src/utils/date.ts");
const format = load("src/utils/format.ts");

function inTimeZone(tz, fn) {
  const previous = process.env.TZ;
  process.env.TZ = tz;
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

test("formatLongDateId memakai nama bulan penuh bahasa Indonesia", () => {
  assert.equal(date.formatLongDateId("2025-11-05"), "5 November 2025");
  assert.equal(date.formatLongDateId("2026-09-25"), "25 September 2026");
});

test("formatLongDateId tidak bergeser di zona waktu negatif", () => {
  inTimeZone("America/New_York", () => {
    assert.equal(date.formatLongDateId("2026-01-01"), "1 Januari 2026");
    assert.equal(format.parseSafeDate("2026-01-01").getDate(), 1);
  });
});

test("formatLongDateId tidak melempar error untuk input kosong atau tidak valid", () => {
  assert.equal(date.formatLongDateId(""), "-");
  assert.equal(date.formatLongDateId(undefined), "-");
  assert.equal(date.formatLongDateId("bukan tanggal"), "bukan tanggal");
});

test("tombol pindah ke pesanan butuh jastiper dan tombol cetak di bawah modal", async () => {
  const { readFile } = await import("node:fs/promises");
  const page = await readFile(new URL("../src/pages/PreOrderDetailPage.tsx", import.meta.url), "utf8");
  assert.match(page, /if \(!hasJastiper\(po\)\)/);
  assert.match(page, /Pilih jastiper dulu/);
  // Bottom nav z-50 < tombol cetak z-[60] < modal (z-[80] ke atas).
  assert.match(page, /right-6 z-\[60\]/);
});

test("parseDecimal menerima koma dan titik, dan menolak isian yang tidak valid", async () => {
  const { parseDecimal } = await import("../src/utils/format.ts");
  assert.equal(parseDecimal("5,5"), 5.5);
  assert.equal(parseDecimal(" 5.5 "), 5.5);
  assert.equal(parseDecimal("0"), 0);
  for (const bad of ["", "  ", "abc", "5.5.5", null, undefined]) assert.equal(parseDecimal(bad), null, String(bad));
});
