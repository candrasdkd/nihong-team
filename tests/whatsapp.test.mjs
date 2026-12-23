import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test, { after } from "node:test";

const testDir = dirname(fileURLToPath(import.meta.url));
const projectDir = dirname(testDir);
const outputDir = await mkdtemp(join(tmpdir(), "nihong-whatsapp-"));

execFileSync(
  join(projectDir, "node_modules/.bin/tsc"),
  [
    "src/utils/whatsapp.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--moduleResolution", "node",
    "--outDir", outputDir,
    "--skipLibCheck",
  ],
  { cwd: projectDir, stdio: "pipe" },
);

const require = createRequire(import.meta.url);
const { normalizeWhatsAppPhone } = require(join(outputDir, "whatsapp.js"));
const { formatPhoneDisplay } = require(join(outputDir, "phone.js"));

after(async () => {
  await rm(outputDir, { recursive: true, force: true });
});

test("normalizes Indonesian customer phone numbers for wa.me", () => {
  assert.equal(normalizeWhatsAppPhone("0812-3456-7890"), "6281234567890");
  assert.equal(normalizeWhatsAppPhone("+62 812 3456 7890"), "6281234567890");
  assert.equal(normalizeWhatsAppPhone("0062 812 3456 7890"), "6281234567890");
  assert.equal(normalizeWhatsAppPhone("+81 90-1234-5678"), "819012345678");
});

test("nomor ponsel Jepang yang ditulis tanpa kode negara memakai +81", () => {
  for (const raw of ["090-1234-5678", "09012345678", "819012345678"]) {
    assert.equal(normalizeWhatsAppPhone(raw), "819012345678", raw);
  }
  assert.equal(normalizeWhatsAppPhone("080 1234 5678"), "818012345678");
  assert.equal(normalizeWhatsAppPhone("070-1234-5678"), "817012345678");
});

test("nomor Indonesia yang ditulis tanpa 0 memakai +62", () => {
  assert.equal(normalizeWhatsAppPhone("812-3456-7890"), "6281234567890");
  assert.equal(normalizeWhatsAppPhone("81234567890"), "6281234567890", "awalan 812 bukan kode negara Jepang");
  assert.equal(normalizeWhatsAppPhone("628157162517"), "628157162517");
  assert.equal(normalizeWhatsAppPhone(""), "");
  assert.equal(normalizeWhatsAppPhone(undefined), "");
});

test("tampilan nomor memakai kode negara yang sama dengan tautan WhatsApp", () => {
  assert.equal(formatPhoneDisplay("81234567890").slice(0, 3), "+62");
  assert.equal(formatPhoneDisplay("09012345678").slice(0, 3), "+81");
  assert.equal(formatPhoneDisplay("0812-3456-7890").replace(/\D/g, ""), "6281234567890");
  assert.equal(formatPhoneDisplay(""), "");
});
