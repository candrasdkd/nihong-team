import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { ledgerHarness } from "./helpers/ledger-harness.mjs";

const source = await readFile(new URL("../src/utils/yenWatch.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const date = ledgerHarness().load("src/utils/date.ts");
const mod = await import(`data:text/javascript,${encodeURIComponent(js)}`);

test("yen dianggap murah pada Rp 112 ke bawah", () => {
  assert.equal(mod.YEN_CHEAP_THRESHOLD, 112);
  assert.deepEqual(mod.evaluateYenRate(112), { isCheap: true, gap: 0 });
  assert.equal(mod.evaluateYenRate(111.4).isCheap, true);
  assert.equal(mod.evaluateYenRate(112.004).isCheap, true);
});

test("yen di atas Rp 112 belum murah dan menampilkan selisihnya", () => {
  assert.deepEqual(mod.evaluateYenRate(114.09), { isCheap: false, gap: 2.09 });
  assert.equal(mod.evaluateYenRate(112.01).isCheap, false);
});

test("kunci notifikasi memakai tanggal lokal", () => {
  assert.equal(date.todayStr(new Date(2026, 11, 3, 23, 59)), "2026-12-03");
});

test("dashboard menampilkan pantau yen dan tidak memvonis murah dari kurs default", async () => {
  const card = await readFile(new URL("../src/components/Dashboard/YenWatchCard.tsx", import.meta.url), "utf8");
  const dashboard = await readFile(new URL("../src/pages/DashboardPage.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /<YenWatchCard \/>/);
  assert.match(card, /const hasRealRate = rate !== null && updatedAt !== null;/);
  assert.match(card, /hasRealRate \? evaluateYenRate\(rate\) : null/);
});
