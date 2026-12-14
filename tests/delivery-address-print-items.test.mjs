import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test, { after } from "node:test";

const testDir = dirname(fileURLToPath(import.meta.url));
const projectDir = dirname(testDir);
const outputDir = await mkdtemp(join(tmpdir(), "nihong-delivery-print-"));

execFileSync(
  join(projectDir, "node_modules/.bin/tsc"),
  [
    "src/utils/deliveryAddress.ts",
    "src/vite-env.d.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--moduleResolution", "node",
    "--outDir", outputDir,
    "--skipLibCheck",
    "--esModuleInterop",
  ],
  { cwd: projectDir, stdio: "pipe" },
);

const require = createRequire(import.meta.url);
const { buildDeliveryAddressPrintItems, fitLabelCard, LABEL_FIT_MIN } = require(
  join(outputDir, "utils/deliveryAddress.js"),
);

after(async () => {
  await rm(outputDir, { recursive: true, force: true });
});

const plain = (value) => JSON.parse(JSON.stringify(value));

const customers = [
  {
    id: "c-jp",
    nama: "Ayu",
    alamatPengirimanJepang: {
      namaPenerima: "Ayu",
      alamatPenerimaRomaji: "1-2-3 Shinjuku, Tokyo",
      alamatPenerimaKanji: "",
      kodePos: "1600023",
      noHpAktif: "090-1234-5678",
      jamPenerimaPaket: "No preference",
    },
  },
  {
    id: "c-id-half",
    nama: "Budi",
    alamatPengirimanIndonesia: { namaPenerima: "Budi", alamatPenerima: "Jl. Mawar 1", kodePos: "", noHp: "0812" },
  },
];

const bookings = [
  { id: "b1", idPelanggan: "c-jp", namaPelanggan: "Ayu", rute: "Indonesia - Jepang" },
  { id: "b2", idPelanggan: "c-id-half", namaPelanggan: "Budi", rute: "Jepang - Indonesia" },
  { id: "b3", idPelanggan: "missing", namaPelanggan: "Cici", rute: "Jepang - Indonesia" },
];

test("marks bookings whose delivery address is empty or incomplete", () => {
  const items = plain(buildDeliveryAddressPrintItems(bookings, customers));
  assert.deepEqual(
    items.map((item) => [item.bookingLabel, item.country, item.incomplete]),
    [
      ["#1 · Ayu", "japan", false],
      ["#2 · Budi", "indonesia", true],
      ["#3 · Cici", "indonesia", true],
    ],
  );
});

test("prints only checked bookings but keeps their table numbers", () => {
  const items = buildDeliveryAddressPrintItems(bookings, customers, ["b3", "b1"]);
  assert.deepEqual(items.map((item) => item.bookingLabel), ["#1 · Ayu", "#3 · Cici"]);
});

function fakeCard(contentAtFullSize, height) {
  const card = {
    fit: 1,
    clientHeight: height,
    get scrollHeight() {
      return Math.max(height, contentAtFullSize * card.fit);
    },
    style: {
      setProperty(name, value) {
        assert.equal(name, "--fit");
        card.fit = Number(value);
      },
    },
  };
  return card;
}

test("shrinks an overflowing label until every field fits", () => {
  const card = fakeCard(288, 258);
  const fit = fitLabelCard(card);
  assert.ok(card.scrollHeight <= card.clientHeight + 1);
  assert.equal(fit, 0.85);
});

test("leaves labels that already fit untouched and never shrinks below the minimum", () => {
  const fits = fakeCard(200, 258);
  assert.equal(fitLabelCard(fits), 1);
  assert.equal(fits.fit, 1);

  const huge = fakeCard(2000, 258);
  assert.equal(fitLabelCard(huge), LABEL_FIT_MIN);
});

test("print view scales label text and flags incomplete addresses", async () => {
  const source = await readFile(join(projectDir, "src/utils/deliveryAddress.ts"), "utf8");
  assert.match(source, /calc\(7\.7pt \* var\(--fit, 1\)\)/);
  assert.match(source, /card\.classList\.add\("fitting"\);\s*fitLabelCard\(card\);\s*card\.classList\.remove\("fitting"\);/);
  assert.match(source, /\.label-card\.fitting \{ padding-bottom: 7mm; \}/);
  assert.match(source, /-webkit-text-size-adjust: 100%/);
  assert.match(source, /ALAMAT BELUM LENGKAP/);
  assert.match(source, /Alamat belum diisi pelanggan\./);

  const page = await readFile(join(projectDir, "src/pages/PreOrderDetailPage.tsx"), "utf8");
  const hook = await readFile(join(projectDir, "src/hooks/useBookingDeliveryAddress.ts"), "utf8");
  assert.match(hook, /buildDeliveryAddressPrintItems\(pos, customers, selectedIds\)/);
  assert.match(hook, /setPrintReview\(printItems\)/);
  assert.match(page, /confirmText="Tetap cetak"/);
});
