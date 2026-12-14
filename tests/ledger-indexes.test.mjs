import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("setiap kombinasi filter kas punya composite index", async () => {
  const { indexes } = JSON.parse(await read("firestore/ledger.indexes.json"));
  const service = await read("src/services/ledgerFirebase.ts");

  // Query kas: filter sama-dengan opsional pada tipe/kategori, lalu urut tanggal menurun.
  assert.match(service, /where\("tipe", "==", p\.type\)/);
  assert.match(service, /where\("kategori", "==", p\.category\)/);
  assert.match(service, /orderBy\("tanggal", "desc"\)/);

  const shapes = indexes
    .filter((ix) => ix.collectionGroup === "ledger" && ix.queryScope === "COLLECTION")
    .map((ix) => ix.fields.map((f) => `${f.fieldPath}:${f.order}`).join(","));
  for (const equality of [["tipe"], ["kategori"], ["tipe", "kategori"]]) {
    const expected = [...equality.map((f) => `${f}:ASCENDING`), "tanggal:DESCENDING"].join(",");
    assert.ok(shapes.includes(expected), `index ${expected} belum ada`);
  }
});

test("error index Firestore di kas diberi pesan yang menyebut index", async () => {
  const hook = await read("src/hooks/useLedger.ts");
  assert.match(hook, /errorCode\(err\) === "failed-precondition"/);
  assert.doesNotMatch(hook, /setError\("Data kas gagal dimuat/);
});
