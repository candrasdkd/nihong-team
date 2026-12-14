// Tombol tambah di ponsel hanya ada di menu + oranye (BottomTabBar). Halaman tidak boleh punya tombol + melayang sendiri.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("menu + oranye menyediakan keempat aksi tambah", async () => {
  const bar = await read("src/components/layout/BottomTabBar.tsx");
  for (const handler of ["onAddBooking", "onAddSchedule", "onAddOrder", "onAddTransaction"]) {
    assert.match(bar, new RegExp(`${handler}\\?\\.\\(\\)`), handler);
  }
});

test("halaman Pesanan, Booking, Jadwal, dan Kas tidak menduplikasi tombol + di ponsel", async () => {
  for (const page of ["OrdersPage", "PreOrdersPage", "SchedulesPage", "LedgerPage"]) {
    const source = await read(`src/pages/${page}.tsx`);
    assert.doesNotMatch(source, /sm:hidden fixed bottom-\[76px\] right-4/, page);
  }
  assert.doesNotMatch(await read("src/utils/constants.ts"), /FAB_COLOR_CLASS/);
});
