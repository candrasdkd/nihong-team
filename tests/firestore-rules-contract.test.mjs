// Kontrak antara kode aplikasi dan firestore/firestore.rules. Tes perilaku aturan ada di tests/rules/ (yarn test:rules).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("firebase.json memasang aturan lengkap, dan aturan tidak membuka database", async () => {
  const config = JSON.parse(await read("firebase.json"));
  assert.equal(config.firestore.rules, "firestore/firestore.rules");
  const rules = (await read("firestore/firestore.rules")).replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(rules, /match \/\{document=\*\*\}/, "tidak boleh ada wildcard seluruh database");
  assert.doesNotMatch(rules, /allow read, write: if true/);
  assert.match(rules, /function isAdmin\(\)[\s\S]*?\/admins\/\$\(request\.auth\.uid\)/);
});

test("form alamat publik mengirim token link yang diperiksa aturan", async () => {
  const service = await read("src/services/deliveryAddressFirebase.ts");
  assert.match(service, /deliveryAddressLinkToken: token,/);
  assert.match(service, /usedAt: serverTimestamp\(\),\s*submittedAddress: storedAddress/);
});

test("form produk publik hanya mengubah items dan updatedAt", async () => {
  const service = await read("src/services/bookingProductsFirebase.ts");
  assert.match(service, /transaction\.update\(ref, \{ items, updatedAt: Date\.now\(\) \}\)/);
});

test("koleksi pelanggan selalu bernama customer", async () => {
  for (const file of await readdir(new URL("../src/services/", import.meta.url))) {
    assert.doesNotMatch(await read(`src/services/${file}`), /(?:collection|doc)\(db, "customers"/, file);
  }
});

test("batas daftar barang publik di aplikasi sama dengan aturan", async () => {
  const rules = await read("firestore/firestore.rules");
  const products = await read("src/utils/bookingProducts.ts");
  const max = products.match(/MAX_PRODUCTS = (\d+)/)[1];
  const changed = products.match(/MAX_CHANGED_PRODUCTS = (\d+)/)[1];
  assert.match(rules, new RegExp(`after\\.size\\(\\) <= ${max}\\b`));
  assert.match(rules, new RegExp(`gone\\.size\\(\\) <= ${changed}\\b`));
  const total = products.match(/MAX_PRODUCT_CHANGES = (\d+)/)[1];
  assert.match(rules, new RegExp(`gone\\.size\\(\\) \\+ added\\.size\\(\\) <= ${total}\\b`));
});

test("halaman alamat publik tidak membaca data pelanggan", async () => {
  const rules = (await read("firestore/firestore.rules")).replace(/\/\/.*$/gm, "");
  const customer = rules.slice(rules.indexOf("match /customer/"), rules.indexOf("function deliveryLinkPath"));
  assert.doesNotMatch(customer, /allow get/);
  const service = await read("src/services/deliveryAddressFirebase.ts");
  const publicPart = service.slice(service.indexOf("export async function getPublicDeliveryAddressLink"));
  assert.doesNotMatch(publicPart, /get(?:Doc)?\((?:doc\(db, CUSTOMER_COLLECTION|customerRef)/);
});
