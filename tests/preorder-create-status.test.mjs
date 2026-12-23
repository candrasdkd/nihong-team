import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const preOrderModalFile = await readFile(
  new URL("../src/components/PreOrder/PreOrderFormModal.tsx", import.meta.url),
  "utf8",
);
const preOrderServiceFile = await readFile(
  new URL("../src/services/preOrdersFirebase.ts", import.meta.url),
  "utf8",
);

test("addPreOrder always forces status to Pending on creation", () => {
  assert.match(
    preOrderServiceFile,
    /status:\s*"Pending"\s*as\s*PreOrderStatus/,
    "addPreOrder must always enforce 'Pending' status",
  );
  assert.doesNotMatch(
    preOrderServiceFile,
    /status:\s*data\.status\s*\|\|\s*"Pending"/,
    "addPreOrder must not accept arbitrary status from payload",
  );
});

test("form booking hanya menampilkan status; Selesai hanya lewat Pindahkan", () => {
  assert.match(preOrderModalFile, /const status: PreOrderStatus = initial\?\.status \|\| "Pending";/);
  assert.doesNotMatch(preOrderModalFile, /setStatus|statusOptions/, "status tidak bisa dipilih manual");
  const submit = preOrderModalFile.slice(preOrderModalFile.indexOf("await onSubmit({"));
  assert.doesNotMatch(submit.slice(0, submit.indexOf("});")), /status/, "status tidak ikut disimpan dari form");
  assert.match(preOrderServiceFile, /PreOrderFormValues = Omit<PreOrder, [^>]*"status">/);
});

test("convertPreOrderToOrder automatically marks all items as checked", () => {
  assert.match(
    preOrderServiceFile,
    /checked:\s*true/,
    "convertPreOrderToOrder must set checked: true on items",
  );
  assert.match(
    preOrderServiceFile,
    /items:\s*updatedItems/,
    "convertPreOrderToOrder must update items with updatedItems in transaction",
  );
});

