// Ponsel: tombol oranye di bar bawah hanya membuka menu halaman; tombol tambah ada di tiap halaman.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("menu oranye hanya berisi halaman, tanpa bagian Buat Baru", async () => {
  const bar = await read("src/components/layout/BottomTabBar.tsx");
  assert.doesNotMatch(bar, /Buat Baru|onAddOrder|onAddBooking|onAddSchedule|onAddTransaction/);
  assert.match(bar, /bg-brand-orange/);
  for (const page of ["inbox", "shopping-notes", "schedules", "customers", "jastipers", "whatsapp-templates", "pricing-settings"]) {
    assert.match(bar, new RegExp(`id: "${page}"`), page);
  }
});

test("Pesanan, Booking, Jadwal, dan Kas punya tombol tambah sendiri di ponsel", async () => {
  for (const page of ["OrdersPage", "PreOrdersPage", "SchedulesPage", "LedgerPage"]) {
    const source = await read(`src/pages/${page}.tsx`);
    assert.match(source, /sm:hidden fixed bottom-\[76px\] right-4[^`]*\$\{FAB_COLOR_CLASS\}/, page);
  }
});
