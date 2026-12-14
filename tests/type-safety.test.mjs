// Kode aplikasi (seluruh src) tidak boleh memakai `any`;
// error yang tertangkap dibaca lewat utils/errors.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const ANY = /:\s*any\b|as any\b|<any>|any\[\]|, any>/;

test("seluruh src bebas any", async () => {
  for (const dir of ["services", "utils", "lib", "hooks", "components", "pages", "context"]) {
    for (const file of await readdir(new URL(`../src/${dir}/`, import.meta.url), { recursive: true })) {
      if (!/\.tsx?$/.test(file)) continue;
      const src = await readFile(new URL(`../src/${dir}/${file}`, import.meta.url), "utf8");
      const hit = src.split("\n").findIndex((line) => !line.trim().startsWith("//") && ANY.test(line));
      assert.equal(hit, -1, `src/${dir}/${file}:${hit + 1} memakai any`);
    }
  }  // File di akar src (App.tsx, AdminApp.tsx, types.ts, main.tsx).
  for (const file of await readdir(new URL("../src/", import.meta.url))) {
    if (!/\.tsx?$/.test(file)) continue;
    const src = await readFile(new URL(`../src/${file}`, import.meta.url), "utf8");
    const hit = src.split("\n").findIndex((line) => !line.trim().startsWith("//") && ANY.test(line));
    assert.equal(hit, -1, `src/${file}:${hit + 1} memakai any`);
  }
});

test("errorMessage dan errorCode membaca error apa pun tanpa melempar", async () => {
  const src = await readFile(new URL("../src/utils/errors.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const { errorMessage, errorCode } = await import(`data:text/javascript,${encodeURIComponent(js)}`);
  assert.equal(errorMessage(new Error("gagal")), "gagal");
  assert.equal(errorMessage("teks"), "teks");
  assert.equal(errorMessage({ message: "objek" }), "objek");
  assert.equal(errorMessage(null), undefined);
  assert.equal(errorMessage(new Error("")) || "cadangan", "cadangan");
  const firebaseLike = Object.assign(new Error("x"), { code: "permission-denied" });
  assert.equal(errorCode(firebaseLike), "permission-denied");
  assert.equal(errorCode({ code: 42 }), undefined);
  assert.equal(errorCode(undefined), undefined);
});

test("pesanan punya satu tipe ExtendedOrder dan form pesanan bebas any", async () => {
  const service = await readFile(new URL("../src/services/ordersFirebase.ts", import.meta.url), "utf8");
  assert.doesNotMatch(service, /export type ExtendedOrder/, "ExtendedOrder hanya didefinisikan di types.ts");
  const form = await readFile(new URL("../src/components/Order/OrderFormModal.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(form, ANY);
  assert.match(form, /onSubmit: \(order: ExtendedOrder\)/);
});
