import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Halaman template dipecah: data template dan preview balon ada di components/WhatsAppTemplate.
// Kalkulator ongkir sudah menjadi halaman sendiri (ShippingCalculatorPage).
const templatesPageSource = (
  await Promise.all(
    [
      "../src/pages/WhatsAppTemplatesPage.tsx",
      "../src/components/WhatsAppTemplate/templates.ts",
      "../src/components/WhatsAppTemplate/WhatsAppBubblePreview.tsx",
    ].map((path) => readFile(new URL(path, import.meta.url), "utf8")),
  )
).join("\n");

const orderModalSource = await readFile(
  new URL("../src/components/Order/OrderWhatsAppModal.tsx", import.meta.url),
  "utf8",
);

// Halaman pesanan dipecah ke beberapa komponen; gabungkan source-nya untuk cek wiring.
const ordersPageSource = (
  await Promise.all(
    [
      "../src/pages/OrdersPage.tsx",
      "../src/components/Order/MobileOrderCard.tsx",
      "../src/components/Order/ExpandableOrderRow.tsx",
    ].map((path) => readFile(new URL(path, import.meta.url), "utf8")),
  )
).join("\n");

test("WhatsApp templates page defines all categories and required templates", () => {
  // Categories
  assert.match(templatesPageSource, /type TemplateCategory = "all" \| "ongkir" \| "pembayaran" \| "alamat" \| "aturan"/);
  assert.match(templatesPageSource, /id: "all", label: "Semua"/);
  assert.match(templatesPageSource, /id: "pembayaran", label: "Rekening & DP"/);
  assert.match(templatesPageSource, /id: "ongkir", label: "Ongkir & Tarif"/);
  assert.match(templatesPageSource, /id: "alamat", label: "Alamat & Resi"/);
  assert.match(templatesPageSource, /id: "aturan", label: "Aturan & Jadwal"/);

  // New templates
  assert.match(templatesPageSource, /id: "dp-confirmed"/);
  assert.match(templatesPageSource, /title: "Konfirmasi Penerimaan DP"/);
  assert.match(templatesPageSource, /id: "settlement-reminder"/);
  assert.match(templatesPageSource, /title: "Pengingat Pelunasan Barang Tiba"/);
  assert.match(templatesPageSource, /id: "tracking-number"/);
  assert.match(templatesPageSource, /title: "Pemberitahuan Resi Pengiriman"/);
  assert.match(templatesPageSource, /id: "last-drop-reminder"/);
  assert.match(templatesPageSource, /title: "Pengingat Batas Titip \(Last Drop\)"/);
});

test("WhatsApp templates page includes customer picker and WhatsApp bubble preview", () => {
  // Customer integration
  assert.match(templatesPageSource, /listenCustomers/);
  assert.match(templatesPageSource, /Pilih dari Data Pelanggan/);
  assert.match(templatesPageSource, /handlePickCustomer/);
  assert.match(templatesPageSource, /selectedCustomerName/);

  // Simulated WhatsApp chat bubble
  assert.match(templatesPageSource, /function WhatsAppBubblePreview/);
  assert.match(templatesPageSource, /Preview Balon WA/);
  assert.match(templatesPageSource, /bg-\[\#DCF8C6\]/); // WhatsApp light green bubble
  assert.match(templatesPageSource, /CheckCheck/); // WhatsApp double checkmark
});

test("OrderWhatsAppModal exists and is wired into MobileOrderCard and OrdersPage", () => {
  // OrderWhatsAppModal features
  assert.match(orderModalSource, /export function OrderWhatsAppModal/);
  assert.match(orderModalSource, /normalizeWhatsAppPhone/);
  assert.match(orderModalSource, /Tagihan DP 50%/);
  assert.match(orderModalSource, /Barang Tiba & Pelunasan/);
  assert.match(orderModalSource, /Resi Pengiriman/);
  assert.match(orderModalSource, /https:\/\/wa\.me/);

  // OrdersPage wiring
  assert.match(ordersPageSource, /<OrderWhatsAppModal/);
  assert.match(ordersPageSource, /onWhatsApp=\{\(\) => setWhatsAppModalOrder\(o\)\}/);
  assert.match(ordersPageSource, /onWhatsApp: \(\) => void/);
  assert.match(ordersPageSource, /title="Kirim Pesan WhatsApp"/);
});

test("kalkulator ongkir adalah halaman sendiri, bukan bagian dari template chat", async () => {
  assert.doesNotMatch(templatesPageSource, /yamato-estimate|letterpack-estimate|YamatoCalculator|LetterPackCalculator/);
  assert.match(templatesPageSource, /to="\/shipping-calculator"/);
  const app = await readFile(new URL("../src/AdminApp.tsx", import.meta.url), "utf8");
  assert.match(app, /path: "shipping-calculator", element: <ShippingCalculatorPage \/>/);
  for (const nav of ["components/layout/Sidebar.tsx", "components/layout/BottomTabBar.tsx", "pages/MenuPage.tsx"]) {
    assert.match(await readFile(new URL(`../src/${nav}`, import.meta.url), "utf8"), /id: "shipping-calculator"/, nav);
  }
});
