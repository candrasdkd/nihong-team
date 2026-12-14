import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { departureDateParts } from "../src/utils/format.ts";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("grup tanpa jadwal hanya membaca booking idJadwal kosong, bukan seluruh pre_orders", async () => {
  const hook = await read("src/hooks/usePreOrderDetail.ts");
  assert.match(hook, /schedule\.id === UNSCHEDULED_SCHEDULE_ID \? "" : schedule\.id/);
  assert.match(hook, /\}, \[schedule\.id\]\);/, "listener tidak berlangganan ulang saat daftar jadwal berubah");
  const service = await read("src/services/preOrdersFirebase.ts");
  assert.doesNotMatch(service, /export function listenPreOrders\(/, "listener seluruh koleksi pre_orders sudah dihapus");
});

test("hapus jadwal memindahkan booking-nya ke Belum ada jastiper", async () => {
  const service = await read("src/services/schedulesFirebase.ts");
  const fn = service.slice(service.indexOf("export async function deleteSchedule"));
  assert.match(fn, /where\("idJadwal", "==", id\)/);
  assert.match(fn, /idJadwal: "", namaJastiper: "", tanggalBerangkat: ""/);
  assert.doesNotMatch(fn.slice(0, fn.indexOf("\n}\n")), /rute:/, "rute booking dipertahankan");
});

test("daftar berpaginasi memakai 15 dokumen per halaman", async () => {
  assert.match(await read("src/pages/ShoppingNotesPage.tsx"), /const PAGE_SIZE = 15;/);
  assert.match(await read("src/hooks/usePreOrders.ts"), /PREORDER_PAGE_SIZE = 15;/);
  assert.match(await read("src/services/ledgerFirebase.ts"), /pageSize = 15,/);
});

test("departureDateParts membaca YYYY-MM-DD sebagai tanggal lokal", () => {
  assert.deepEqual({ ...departureDateParts("2026-12-17") }, { day: "17", month: "DES", year: "2026", dayName: "Kamis" });
  assert.deepEqual({ ...departureDateParts("2027-01-07") }, { day: "07", month: "JAN", year: "2027", dayName: "Kamis" });
  assert.equal(departureDateParts(undefined).month, "TANPA");
  assert.equal(departureDateParts("bukan tanggal").month, "TGL");
});
