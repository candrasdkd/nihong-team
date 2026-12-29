import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/utils/orderPricing.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const mod = await import(`data:text/javascript,${encodeURIComponent(js)}`);
const S = mod.DEFAULT_PRICING_STANDARDS;

/** Source daftar pesanan: halaman + komponen baris/kartu yang dipecah darinya. */
const readOrdersListUi = async () =>
  (
    await Promise.all(
      [
        "../src/pages/OrdersPage.tsx",
        "../src/components/Order/MobileOrderCard.tsx",
        "../src/components/Order/ExpandableOrderRow.tsx",
      ].map((path) => readFile(new URL(path, import.meta.url), "utf8")),
    )
  ).join("\n");

const base = {
  arah: "JEPANG - INDO",
  tarifMode: "standar",
  tarifCustomYen: 0,
  beratTimbang: 6.3,
  pembulatan: 0.5,
  barang: [],
  kursMode: "tetap",
  kursTagih: 115,
  kursModal: 114,
  tarifModal: 0,
  tarifModalMataUang: "IDR",
};

test("pembulatan berat: asli, per setengah kg, per satu kg", () => {
  assert.equal(mod.roundWeight(6.3, 0), 6.3);
  assert.equal(mod.roundWeight(6.3, 0.5), 6.5);
  assert.equal(mod.roundWeight(6.5, 0.5), 6.5);
  assert.equal(mod.roundWeight(6.3, 1), 7);
  assert.equal(mod.roundWeight(7, 1), 7);
  assert.equal(mod.roundWeight(-2, 1), 0);
});

test("tarif standar mengikuti arah, custom menimpa, rute lain wajib custom", () => {
  assert.equal(mod.resolveTariff({ arah: "JEPANG - INDO", tarifMode: "standar", tarifCustomYen: 999 }, S), 1400);
  assert.equal(mod.resolveTariff({ arah: "INDO - JEPANG", tarifMode: "standar", tarifCustomYen: 999 }, S), 1200);
  assert.equal(mod.resolveTariff({ arah: "JEPANG - INDO", tarifMode: "custom", tarifCustomYen: 1300 }, S), 1300);
  assert.equal(mod.resolveTariff({ arah: "Lainnya", tarifMode: "standar", tarifCustomYen: 1100 }, S), 1100);
});

test("titip bagasi saja: berat ditagih × tarif yen × kurs tagihan", () => {
  const r = mod.computePricing(base, S);
  assert.equal(r.beratDitagih, 6.5);
  assert.equal(r.bagasiYen, 9100);
  assert.equal(r.hargaOngkirMarkup, 1046500);
  assert.equal(r.total, 1046500);
  assert.equal(r.hargaJastipMarkup, 0);
});

test("barang yen dan rupiah digabung; modal pakai kurs modal; untung dipisah", () => {
  const r = mod.computePricing({
    ...base,
    barang: [
      { nama: "Sepatu", harga: 3000, mataUang: "JPY" },
      { nama: "Vitamin", harga: 250000, mataUang: "IDR" },
      { nama: "Tanpa harga", harga: 0, mataUang: "JPY" },
    ],
    tarifModal: 1000,
    tarifModalMataUang: "JPY",
  }, S);
  assert.equal(r.barangYen, 3000);
  assert.equal(r.barangRupiah, 250000);
  assert.equal(r.totalYen, 12100);
  assert.equal(r.hargaJastipMarkup, 3000 * 115 + 250000);
  assert.equal(r.hargaJastip, 3000 * 114 + 250000);
  assert.equal(r.hargaOngkir, 6.5 * 1000 * 114);
  assert.equal(r.total, r.hargaJastipMarkup + r.hargaOngkirMarkup);
  assert.equal(r.untung, r.total - r.modal);
  assert.equal(r.untungKurs, 12100);
  assert.equal(r.untungBagasi + r.untungKurs, r.untung);
});

test("tarif modal rupiah tidak dikali kurs", () => {
  const r = mod.computePricing({ ...base, tarifModal: 95000, tarifModalMataUang: "IDR" }, S);
  assert.equal(r.hargaOngkir, 6.5 * 95000);
});

test("rincian tersimpan dan kebiasaan pelanggan", () => {
  const input = { ...base, tarifMode: "custom", tarifCustomYen: 1300, kursMode: "custom", kursTagih: 113, barang: [{ nama: "  ", harga: 5, mataUang: "JPY" }, { nama: " Tas ", harga: 100, mataUang: "JPY" }] };
  const r = mod.computePricing(input, S);
  const p = mod.buildOrderPricing(input, r);
  assert.equal(p.versi, 1);
  assert.equal(p.tarifJualYen, 1300);
  assert.equal(p.beratDitagih, 6.5);
  assert.deepEqual(p.barang, [{ nama: "Tas", harga: 100, mataUang: "JPY" }]);
  assert.deepEqual(mod.pricingDefaultsFrom(input), {
    pembulatan: 0.5, kursMode: "custom", kursCustom: 113, tarifMode: "custom", tarifCustomYen: 1300, tarifModal: 0, tarifModalMataUang: "IDR",
  });
});

test("standar harga dari settings memakai fallback yang aman", () => {
  assert.deepEqual(mod.readPricingStandards(null), S);
  assert.deepEqual(mod.readPricingStandards({ tarifJepangIndo: 1500, kursTetap: "x" }), { ...S, tarifJepangIndo: 1500 });
});

test("rute dinormalisasi dari teks jadwal", () => {
  assert.equal(mod.normalizeRoute("JEPANG - INDO"), "JEPANG - INDO");
  assert.equal(mod.normalizeRoute("Jepang - Indonesia"), "JEPANG - INDO");
  assert.equal(mod.normalizeRoute("indonesia - jepang"), "INDO - JEPANG");
  assert.equal(mod.normalizeRoute("SINGAPURA - INDO"), "Lainnya");
});

test("form pesanan, pindah booking, penyimpanan, dan invoice memakai rincian kalkulator", async () => {
  const read = (p) => readFile(new URL(p, import.meta.url), "utf8");
  const [form, convert, orders, invoice] = await Promise.all([
    read("../src/components/Order/OrderFormModal.tsx"),
    read("../src/components/PreOrder/ConvertPreOrderModal.tsx"),
    read("../src/services/ordersFirebase.ts"),
    read("../src/components/Order/InvoiceModal.tsx"),
  ]);
  assert.match(form, /<OrderPriceCalculator/);
  assert.match(form, /pricing: buildOrderPricing\(pricingInput, pricingResult\)/);
  assert.match(form, /pricing: null/, "mode manual harus menghapus rincian lama");
  assert.match(form, /initial\?\.id && !savedPricing && !needsPriceCheck\(initial\) \? "manual" : "kalkulator"/, "pesanan lama tetap manual, pesanan Rp 0 dibuka di kalkulator");
  assert.match(form, /pricingDefaults: pricingDefaultsFrom\(pricingInput\)/);
  assert.match(convert, /<OrderFormModal/);
  assert.doesNotMatch(convert, /hargaJastipMarkup: 0/, "pindah booking tidak boleh membuat pesanan Rp 0");
  assert.match(orders, /pricing: raw\.pricing \?\? null/);
  assert.match(invoice, /<PricingBreakdown pricing=\{item\.pricing\} \/>/);
});

test("pesanan tanpa harga ditandai cek harga", async () => {
  assert.equal(mod.needsPriceCheck({ hargaJastipMarkup: 0, hargaOngkirMarkup: 0, totalPembayaran: 0 }), true);
  assert.equal(mod.needsPriceCheck({}), true);
  assert.equal(mod.needsPriceCheck({ hargaJastipMarkup: 0, hargaOngkirMarkup: 1000, totalPembayaran: 1000 }), false);
  const page = await readFile(new URL("../src/pages/OrdersPage.tsx", import.meta.url), "utf8");
  const listUi = await readOrdersListUi();
  assert.match(page, /countOrdersNeedingPrice\(\)/);
  assert.match(listUi, /<NeedsPriceBadge \/>/);
});

test("menu membuka pengaturan tarif dan kurs standar", async () => {
  const menu = await readFile(new URL("../src/pages/MenuPage.tsx", import.meta.url), "utf8");
  const modal = await readFile(new URL("../src/components/Order/PricingSettingsModal.tsx", import.meta.url), "utf8");
  assert.match(menu, /<PricingSettingsModal/);
  assert.match(modal, /updateSettings\(\{ tarifJepangIndo, tarifIndoJepang, kursTetap \}\)/);
});

test("booking pindah otomatis: bagasi dihitung dari tarif standar dan kurs hari ini", () => {
  const out = mod.autoBookingPricing({
    rute: "Jepang → Indonesia", totalKg: 6.3, itemNames: ["Sepatu", ""],
    standards: S, liveRate: 110, feeJastiperIdr: 50000,
  });
  // 6,3 kg → 6,5 kg × ¥1.400 × 110 = Rp 1.001.000; modal 6,5 × Rp 50.000
  assert.equal(out.result.total, 1001000);
  assert.equal(out.result.hargaOngkir, 325000);
  assert.equal(out.result.untung, 676000);
  assert.equal(out.pricing.otomatis, true);
  assert.equal(out.pricing.arah, "JEPANG - INDO");
  assert.deepEqual(out.pricing.barang, [{ nama: "Sepatu", harga: 0, mataUang: "JPY" }]);
});

test("booking pindah otomatis mengikuti kebiasaan pelanggan", () => {
  const out = mod.autoBookingPricing({
    rute: "Indonesia → Jepang", totalKg: 2.2, itemNames: [],
    defaults: { pembulatan: 1, kursMode: "custom", kursCustom: 115, tarifMode: "custom", tarifCustomYen: 1000, tarifModal: 300, tarifModalMataUang: "JPY" },
    standards: S, liveRate: 110,
  });
  // 2,2 → 3 kg × ¥1.000 × 115; modal 3 × ¥300 × 110
  assert.equal(out.result.total, 345000);
  assert.equal(out.result.hargaOngkir, 99000);
  assert.equal(out.pricing.kursModal, 110);
});

test("booking pindah otomatis tetap Rp 0 jika tarif atau kurs tidak diketahui", () => {
  assert.equal(mod.autoBookingPricing({ rute: "Jepang → Indonesia", totalKg: 3, itemNames: [], standards: S, liveRate: null }), null);
  assert.equal(mod.autoBookingPricing({ rute: "Korea", totalKg: 3, itemNames: [], standards: S, liveRate: 110 }), null);
  assert.equal(mod.autoBookingPricing({ rute: "Jepang → Indonesia", totalKg: 0, itemNames: [], standards: S, liveRate: 110 }), null);
  const tetap = mod.autoBookingPricing({
    rute: "Jepang → Indonesia", totalKg: 1, itemNames: [],
    defaults: { pembulatan: 0, kursMode: "tetap", tarifMode: "standar" }, standards: S, liveRate: null,
  });
  assert.equal(tetap.result.total, 161000);
});

test("pindah otomatis memakai harga otomatis dan menandainya di daftar", async () => {
  const [svc, page] = await Promise.all([
    readFile(new URL("../src/services/preOrdersFirebase.ts", import.meta.url), "utf8"),
    readOrdersListUi(),
  ]);
  assert.match(svc, /auto = autoBookingPricing\(/);
  assert.match(svc, /totalPembayaran: auto\?\.result\.total \?\? 0/);
  assert.match(svc, /pricing: auto\?\.pricing \?\? null/);
  assert.match(page, /order\.pricing\?\.otomatis && <AutoPriceBadge \/>/);
});

test("pesanan lama memakai kurs tetap dan tarif standar saat disimpan", () => {
  const now = { tarifJepangIndo: 1500, tarifIndoJepang: 1300, kursTetap: 116 };
  const saved = { ...base, kursMode: "tetap", kursTagih: 115, tarifMode: "standar", tarifJualYen: 1400, arah: "JEPANG - INDO" };
  const s = mod.standardsForSavedOrder(now, saved);
  assert.deepEqual(s, { tarifJepangIndo: 1400, tarifIndoJepang: 1300, kursTetap: 115 });
  // Total pesanan lama tidak bergeser walau pengaturan berubah.
  const input = { ...saved, beratTimbang: 1, pembulatan: 0, kursTagih: s.kursTetap };
  assert.equal(mod.computePricing(input, s).total, 161000);
  // Pesanan dengan kurs hari ini / tarif custom, dan pesanan baru, tidak diubah.
  assert.deepEqual(mod.standardsForSavedOrder(now, { ...saved, kursMode: "hariIni", tarifMode: "custom" }), now);
  assert.equal(mod.standardsForSavedOrder(now, null), now);
});

test("form pesanan memakai standar pesanan tersimpan", async () => {
  const form = await readFile(new URL("../src/components/Order/OrderFormModal.tsx", import.meta.url), "utf8");
  assert.match(form, /standardsForSavedOrder\(currentStandards, savedPricing\)/);
});

test("kurs jastiper dari jadwal dipakai untuk modal pindah otomatis", () => {
  const out = mod.autoBookingPricing({
    rute: "Jepang → Indonesia", totalKg: 1, itemNames: [],
    defaults: { pembulatan: 0, kursMode: "tetap", tarifMode: "standar", tarifModal: 500, tarifModalMataUang: "JPY" },
    standards: S, liveRate: 114, kursJastiper: 110,
  });
  // Tagihan 1 × ¥1.400 × 115; modal 1 × ¥500 × 110 (bukan kurs hari ini 114)
  assert.equal(out.result.total, 161000);
  assert.equal(out.result.hargaOngkir, 55000);
  assert.equal(out.pricing.kursModal, 110);
  assert.equal(out.pricing.kursJastiperMode, "custom");
  const today = mod.autoBookingPricing({ rute: "Jepang → Indonesia", totalKg: 1, itemNames: [], standards: S, liveRate: 114 });
  assert.equal(today.pricing.kursJastiperMode, "hariIni");
  assert.equal(today.pricing.kursModal, 114);
});

test("kurs jastiper tersambung dari jadwal ke kalkulator", async () => {
  const read = (p) => readFile(new URL(p, import.meta.url), "utf8");
  const [form, convert, schedForm, svc, calc] = await Promise.all([
    read("../src/components/Order/OrderFormModal.tsx"),
    read("../src/components/PreOrder/ConvertPreOrderModal.tsx"),
    read("../src/components/Schedule/ScheduleFormModal.tsx"),
    read("../src/services/preOrdersFirebase.ts"),
    read("../src/components/Order/OrderPriceCalculator.tsx"),
  ]);
  assert.match(schedForm, /kursJastiper: kursJastiper > 0 \? kursJastiper : 0/);
  assert.match(convert, /kursJastiper: Number\(schedule\?\.kursJastiper \|\| 0\)/);
  assert.match(svc, /const kursJastiper = Number\(schDoc\.data\(\)\.kursJastiper\) \|\| 0/);
  assert.match(form, /calc\.kursJastiperMode === "custom" \? kursJastiperCustom : jastiperTodayRate \|\| kursTagih/);
  assert.match(calc, /aria-label="Kurs jastiper"/);
});

test("compute dan computeDerived memakai rumus yang sama", () => {
  const order = { jumlahKg: 2.3, hargaJastip: 10, hargaJastipMarkup: 50, hargaOngkirMarkup: 100, tipeNominal: "JPY" };
  const derived = mod.computeDerived(order, 1000);
  assert.deepEqual(mod.compute(order, 1000), {
    kg: 2.5,
    baseOngkir: 2500,
    baseJastip: 10,
    jastipMarkup: 50,
    ongkirMarkup: 100,
    totalPembayaran: 150,
    totalKeuntungan: 150 - 2510,
    currency: "JPY",
  });
  assert.equal(derived.kgCeil, 2.5);
  assert.equal(mod.compute({ ...order, tipeNominal: undefined, hargaOngkir: 0 }, 1000).baseOngkir, 0);
  assert.equal(mod.compute({}, 1000).currency, "IDR");
});

test("invoice pelanggan hanya menghitung tagihan, tanpa keuntungan", async () => {
  const { readFile } = await import("node:fs/promises");
  const invoice = await readFile(new URL("../src/components/Order/InvoiceModal.tsx", import.meta.url), "utf8");
  assert.match(invoice, /function invoiceLine\(o: ExtendedOrder\)/);
  // Modal/keuntungan tidak boleh ikut dihitung untuk tagihan pelanggan.
  assert.doesNotMatch(invoice, /const keuntungan|totalKeuntungan|baseJastip/);
});

test("toast halaman Pesanan memakai container global dari App", async () => {
  const { readFile } = await import("node:fs/promises");
  const hook = await readFile(new URL("../src/hooks/useOrders.ts", import.meta.url), "utf8");
  const page = await readFile(new URL("../src/pages/OrdersPage.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(hook, /useToastManager/);
  assert.match(page, /useAdminOutlet\(\)/);
});

test("tarif custom rupiah: bagasi tidak dikali kurs dan tidak masuk untung kurs", () => {
  const input = {
    ...base,
    tarifMode: "custom",
    tarifCustomYen: 1300,
    tarifCustomMataUang: "IDR",
    tarifCustomRupiah: 150000,
    beratTimbang: 2.2, // dibulatkan ke 2,5 kg
    barang: [{ nama: "Coklat", harga: 1000, mataUang: "JPY" }],
    tarifModal: 100000,
    tarifModalMataUang: "IDR",
  };
  const r = mod.computePricing(input, S);
  assert.equal(r.tarifJualYen, 0);
  assert.equal(r.tarifJualRupiah, 150000);
  assert.equal(r.bagasiYen, 0);
  assert.equal(r.bagasiRupiah, 375000);
  assert.equal(r.hargaOngkirMarkup, 375000);
  assert.equal(r.totalYen, 1000, "hanya barang yang dalam yen");
  assert.equal(r.total, 375000 + 115000);
  assert.equal(r.untungKurs, 1000 * (115 - 114));
  assert.equal(r.modal, 250000 + 114000);
  // Kurs naik tidak mengubah ongkos bagasi rupiah.
  assert.equal(mod.computePricing({ ...input, kursTagih: 130 }, S).hargaOngkirMarkup, 375000);
});

test("tarif rupiah hanya berlaku untuk tarif custom; pesanan lama tanpa mata uang tetap yen", () => {
  const standar = mod.computePricing({ ...base, tarifMode: "standar", tarifCustomMataUang: "IDR", tarifCustomRupiah: 150000 }, S);
  assert.equal(standar.tarifJualYen, S.tarifJepangIndo);
  assert.equal(standar.tarifJualRupiah, 0);
  const lama = mod.computePricing({ ...base, tarifMode: "custom", tarifCustomYen: 1300 }, S);
  assert.equal(lama.tarifJualYen, 1300);
  assert.equal(lama.bagasiRupiah, 0);
  assert.equal(lama.hargaOngkirMarkup, Math.round(6.5 * 1300 * 115));
});

test("tarif rupiah tersimpan di pesanan dan jadi kebiasaan pelanggan", () => {
  const input = { ...base, tarifMode: "custom", tarifCustomMataUang: "IDR", tarifCustomRupiah: 150000 };
  const r = mod.computePricing(input, S);
  assert.equal(mod.buildOrderPricing(input, r).tarifJualRupiah, 150000);
  assert.equal(mod.buildOrderPricing(base, mod.computePricing(base, S)).tarifJualRupiah, undefined);
  const d = mod.pricingDefaultsFrom(input);
  assert.equal(d.tarifCustomMataUang, "IDR");
  assert.equal(d.tarifCustomRupiah, 150000);
});

test("booking otomatis memakai kebiasaan tarif rupiah, tanpa butuh kurs", () => {
  const out = mod.autoBookingPricing({
    rute: "JEPANG - INDO",
    totalKg: 3,
    itemNames: ["Coklat"],
    defaults: { pembulatan: 0.5, kursMode: "hariIni", tarifMode: "custom", tarifCustomMataUang: "IDR", tarifCustomRupiah: 150000 },
    standards: S,
    liveRate: null,
  });
  assert.ok(out, "tetap terhitung walau kurs hari ini tidak tersedia");
  assert.equal(out.result.total, 450000);
  assert.equal(out.pricing.tarifJualRupiah, 150000);
  // Tarif yen tetap butuh kurs.
  assert.equal(mod.autoBookingPricing({ rute: "JEPANG - INDO", totalKg: 3, itemNames: [], standards: S, liveRate: null }), null);
});

test("langkah kurs tagihan disembunyikan jika tarif rupiah dan tidak ada barang berharga yen", async () => {
  const ui = await readFile(new URL("../src/components/Order/OrderPriceCalculator.tsx", import.meta.url), "utf8");
  assert.match(ui, /const needsBillingRate = !rupiahTariff \|\| value\.barang\.some\(\(b\) => b\.mataUang === "JPY" && b\.harga > 0\);/);
  assert.match(ui, /\{needsBillingRate && \(\s*<FormSection title="Kurs untuk tagihan"/);
});

test("buildOrderPricing tidak menyisakan field bernilai undefined saat update pesanan lama", () => {
  const legacyInput = {
    ...base,
    tarifCustomMataUang: undefined,
    tarifCustomRupiah: undefined,
    kursJastiperMode: undefined,
  };
  const built = mod.buildOrderPricing(legacyInput, mod.computePricing(legacyInput, S));
  for (const [k, v] of Object.entries(built)) {
    assert.notEqual(v, undefined, `field pricing.${k} tidak boleh bernilai undefined`);
  }
});

test("harga modal dan harga markup barang menghitung untung barang dan modal dengan benar", () => {
  const input = {
    ...base,
    beratTimbang: 1,
    pembulatan: 0,
    tarifModal: 500,
    tarifModalMataUang: "JPY",
    kursTagih: 115,
    kursModal: 110,
    barang: [
      { nama: "Tas", harga: 1200, hargaModal: 1000, mataUang: "JPY" },
      { nama: "Snack", harga: 75000, hargaModal: 50000, mataUang: "IDR" },
    ],
  };
  const r = mod.computePricing(input, S);
  // Tagihan barang = 1200 * 115 + 75000 = 138000 + 75000 = 213000
  assert.equal(r.hargaJastipMarkup, 213000);
  // Modal barang = 1000 * 110 + 50000 = 110000 + 50000 = 160000
  assert.equal(r.hargaJastip, 160000);
  // Untung barang = (1200 - 1000) * 115 + (75000 - 50000) = 23000 + 25000 = 48000
  assert.equal(r.untungBarang, 48000);
  // Untung kurs = (1400 + 1000) * (115 - 110) = 12000
  assert.equal(r.untungKurs, 12000);
  // Untung bagasi = (1400 - 500) * 110 = 99000
  assert.equal(r.untungBagasi, 99000);
  assert.equal(r.untungBagasi + r.untungBarang + r.untungKurs, r.untung);

  const built = mod.buildOrderPricing(input, r);
  assert.equal(built.barang[0].hargaModal, 1000);
  assert.equal(built.barang[1].hargaModal, 50000);
});

test("pesanan bertarif rupiah bisa disimpan, tarif kosong tetap ditolak", () => {
  const custom = { ...base, tarifMode: "custom" };
  assert.equal(mod.pricingInputError(base, S), null);
  assert.equal(mod.pricingInputError({ ...custom, tarifCustomMataUang: "IDR", tarifCustomRupiah: 150000 }, S), null);
  assert.match(mod.pricingInputError({ ...custom, tarifCustomMataUang: "IDR", tarifCustomRupiah: 0 }, S), /tarif bagasi/);
  assert.match(mod.pricingInputError(custom, S), /tarif bagasi/);
  assert.equal(mod.pricingInputError({ ...custom, beratTimbang: 0 }, S), null, "tanpa berat tidak butuh tarif");
});

test("kurs kosong ditolak hanya bila dipakai", () => {
  assert.match(mod.pricingInputError({ ...base, kursTagih: 0 }, S), /kurs untuk tagihan/);
  assert.match(mod.pricingInputError({ ...base, kursJastiperMode: "custom", kursModal: 0 }, S), /kurs jastiper/);
});

test("barang berharga tanpa nama ditolak karena tidak ikut tersimpan", () => {
  const priced = { ...base, barang: [{ nama: " ", harga: 5000, mataUang: "JPY" }] };
  assert.match(mod.pricingInputError(priced, S), /nama untuk setiap barang/);
  assert.equal(mod.pricingInputError({ ...base, barang: [{ nama: "", harga: 0, mataUang: "JPY" }] }, S), null, "baris kosong boleh");
});

test("modal barang kosong dihitung sama di kalkulator dan manual: profit barang nol", () => {
  const kalkulator = mod.computePricing({ ...base, beratTimbang: 0, barang: [{ nama: "Tas", harga: 850000, mataUang: "IDR" }] }, S);
  const manual = mod.computeManualPricing({ modalBarang: 0, tagihBarang: 850000, modalBagasi: 0, tagihBagasi: 0 });
  assert.equal(kalkulator.untung, 0);
  assert.equal(manual.untung, 0);
  assert.equal(manual.hargaJastip, 850000);
  assert.equal(manual.hargaJastip, kalkulator.hargaJastip);
  assert.equal(manual.modalBarangKosong, true);
});

test("modal terisi: profit = harga tagih dikurangi modal di kedua mode", () => {
  const kalkulator = mod.computePricing({ ...base, beratTimbang: 0, barang: [{ nama: "Tas", harga: 850000, hargaModal: 720000, mataUang: "IDR" }] }, S);
  const manual = mod.computeManualPricing({ modalBarang: 720000, tagihBarang: 850000, modalBagasi: 230000, tagihBagasi: 320000 });
  assert.equal(kalkulator.untung, 130000);
  assert.equal(manual.untung, 220000);
  assert.equal(manual.total, 1170000);
  assert.equal(manual.modalBarangKosong || manual.modalBagasiKosong, false);
  assert.equal(mod.computeManualPricing({ modalBarang: 900000, tagihBarang: 700000, modalBagasi: 0, tagihBagasi: 0 }).untung, -200000);
});

test("modal bagasi kosong tidak mengubah hitungan, hanya ditandai", () => {
  const r = mod.computeManualPricing({ modalBarang: 0, tagihBarang: 0, modalBagasi: 0, tagihBagasi: 320000 });
  assert.equal(r.untung, 320000);
  assert.equal(r.hargaOngkir, 0);
  assert.equal(r.modalBagasiKosong, true);
  assert.equal(r.modalBarangKosong, false);
});

test("modal kosong yang tersimpan dibuka lagi sebagai kosong saat pesanan diedit", () => {
  const saved = mod.computeManualPricing({ modalBarang: 0, tagihBarang: 850000, modalBagasi: 0, tagihBagasi: 0 });
  assert.equal(mod.editableItemCost(saved.hargaJastip, saved.hargaJastipMarkup), 0);
  assert.equal(mod.editableItemCost(720000, 850000), 720000);
  assert.equal(mod.editableItemCost(undefined, undefined), 0);
  assert.equal(mod.countMissingItemCosts([{ harga: 100 }, { harga: 100, hargaModal: 80 }, { harga: 0 }]), 1);
});
