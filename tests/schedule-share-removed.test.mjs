import { test } from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("link jadwal ?share= sudah dihapus: tidak ada route, halaman, atau tombol", async () => {
  const app = await read("src/App.tsx");
  assert.doesNotMatch(app, /get\("share"\)/, "?share= tidak boleh membuka halaman tanpa login");
  assert.doesNotMatch(app, /SharedPreOrderPage/);
  await assert.rejects(access(new URL("../src/pages/SharedPreOrderPage.tsx", import.meta.url)));

  const detail = await read("src/pages/PreOrderDetailPage.tsx");
  const hook = await read("src/hooks/usePreOrderDetail.ts");
  for (const src of [detail, hook]) {
    assert.doesNotMatch(src, /isShareMode|handleShareLink|\?share=/);
  }
});
