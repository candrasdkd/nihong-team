// Kontrak antara kode aplikasi dan firestore/firestore.rules. Tes perilaku aturan ada di tests/rules/ (yarn test:rules).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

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
  const store = await read("src/services/nihongStoreFirebase.ts");
  assert.doesNotMatch(store, /collection\(db, "customers"\)/);
});
