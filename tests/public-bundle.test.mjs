// Halaman publik (link WhatsApp) tidak boleh ikut memuat Firebase Auth & aplikasi admin.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("App.tsx memuat aplikasi admin secara lazy dan tidak mengimpor Auth", async () => {
  const app = await read("src/App.tsx");
  assert.match(app, /React\.lazy\(\(\) => import\("\.\/AdminApp"\)\)/);
  assert.doesNotMatch(app, /authContext|AuthProvider|services\//);
});

test("Firestore dan Auth ada di modul terpisah", async () => {
  assert.doesNotMatch(await read("src/lib/firebase.ts"), /firebase\/auth/);
  // Service yang juga dipakai halaman publik membaca user tanpa SDK Auth.
  for (const file of ["ledgerFirebase", "ledgerReportsFirebase", "shoppingNotesFirebase"]) {
    const src = await read(`src/services/${file}.ts`);
    assert.doesNotMatch(src, /lib\/auth"/, file);
    assert.match(src, /lib\/currentUser"/, file);
  }
  assert.match(await read("src/lib/auth.ts"), /registerAuthInstance\(auth\)/);
});

test("vite memisahkan chunk Auth dan mengganti re2js dengan shim", async () => {
  const config = await read("vite.config.ts");
  assert.match(config, /vendor-firebase-auth/);
  assert.match(config, /find: \/\^re2js\$\//);
});

test("shim re2js berperilaku seperti compile().matches / .test", async () => {
  const js = ts.transpileModule(await read("src/lib/shims/re2js.ts"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const { RE2JS } = await import(`data:text/javascript,${encodeURIComponent(js)}`);
  assert.equal(RE2JS.compile("ab+").test("xxabbb"), true);
  assert.equal(RE2JS.compile("ab+").matches("xxabbb"), false);
  assert.equal(RE2JS.compile("a|b").matches("b"), true, "alternasi dibungkus grup sebelum dijangkar");
  assert.equal(RE2JS.compile("ジャ.*").matches("ジャスティプ"), true);
  assert.throws(() => RE2JS.compile("("));
});

test("halaman admin memakai outlet context bertipe, bukan any", async () => {
  const { readdir } = await import("node:fs/promises");
  const admin = await read("src/AdminApp.tsx");
  assert.doesNotMatch(admin, /useOutletContext<any>/);
  assert.match(admin, /satisfies AdminOutletContext/);
  for (const file of await readdir(new URL("../src/pages/", import.meta.url))) {
    const src = await read(`src/pages/${file}`);
    assert.doesNotMatch(src, /useOutletContext/, `${file} harus memakai useAdminOutlet()`);
  }
  // Hanya AdminApp yang membuat pengelola toast; halaman lain memakai toast global.
  for (const file of ["src/hooks/useOrders.ts", "src/pages/OrdersPage.tsx"]) {
    assert.doesNotMatch(await read(file), /useToastManager/, file);
  }
});
