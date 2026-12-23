import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ADMIN_PHONE } from "../src/utils/constants.ts";
import { ledgerHarness } from "./helpers/ledger-harness.mjs";

const { normalizeWhatsAppPhone } = ledgerHarness().load("src/utils/whatsapp.ts");

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("tombol Hubungi Admin di link produk memakai nomor admin asli", async () => {
  assert.equal(normalizeWhatsAppPhone(ADMIN_PHONE), "628157162517");
  const page = await read("src/pages/SharedBookingProductsPage.tsx");
  assert.doesNotMatch(page, /6281234567890/, "nomor contoh tidak boleh dipakai");
  assert.match(page, /normalizeWhatsAppPhone\(ADMIN_PHONE\)/);
  const invoice = await read("src/components/Order/InvoiceModal.tsx");
  assert.match(invoice, /text: ADMIN_PHONE/, "invoice dan halaman publik memakai nomor yang sama");
});
