import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/services/preOrdersFirebase.ts", import.meta.url), "utf8");
const fnSource = source.match(/export function canRunExpiredSchedules[\s\S]*?\n}\n/)[0];
const js = ts.transpileModule(fnSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { canRunExpiredSchedules } = await import(`data:text/javascript,${encodeURIComponent(js)}`);
const NOW = 1_800_000_000_000;

test("proses tutup jadwal tidak diulang setelah selesai hari ini", () => {
  assert.equal(canRunExpiredSchedules({ lastCronRunDate: "2026-12-13" }, "2026-12-13", NOW), false);
  assert.equal(canRunExpiredSchedules({ lastCronRunDate: "2026-12-12" }, "2026-12-13", NOW), true);
  assert.equal(canRunExpiredSchedules({}, "2026-12-13", NOW), true);
});

test("kunci perangkat lain dihormati, tapi kunci kedaluwarsa bisa diambil alih", () => {
  assert.equal(canRunExpiredSchedules({ cronLock: { id: "a", until: NOW + 60_000 } }, "2026-12-13", NOW), false);
  assert.equal(canRunExpiredSchedules({ cronLock: { id: "a", until: NOW - 1 } }, "2026-12-13", NOW), true);
  assert.equal(canRunExpiredSchedules({ cronLock: null }, "2026-12-13", NOW), true);
});

test("booking dipindah dulu, jadwal baru ditutup jika semuanya berhasil", () => {
  const body = source.slice(source.indexOf("export async function checkAndProcessExpiredSchedules"));
  const convertAt = body.indexOf("await convertPreOrderToOrder(");
  const closeAt = body.indexOf('status: "Closed"');
  assert.ok(convertAt > 0 && closeAt > convertAt, "jadwal harus ditutup setelah booking dipindah");
  assert.match(body, /if \(!scheduleFailed\) \{\s*await updateDoc/);
  // Tanda selesai hari ini hanya disimpan setelah proses berhasil semua.
  assert.match(body, /await finish\(failedCount === 0\)/);
  assert.match(body, /\.\.\.\(completed \? \{ lastCronRunDate: todayYmd \} : \{\}\)/);
  assert.doesNotMatch(body.slice(0, body.indexOf("const finish")), /lastCronRunDate: todayYmd/);
  // Kunci hanya dilepas oleh pemiliknya.
  assert.match(body, /if \(data\.cronLock\?\.id !== lockId\) return;/);
});
