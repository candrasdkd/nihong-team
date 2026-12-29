// src/components/Order/OrderPriceCalculator.tsx
/**
 * Kalkulator harga pesanan: barang → bagasi → kurs, lalu rincian tagihan. Profit ditutup dulu karena hanya untuk admin.
 * Komponen ini terkontrol: state disimpan oleh OrderFormModal.
 */
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeftRight, ChevronDown, Plane, Receipt, ShoppingBag, Trash2, TrendingUp } from "lucide-react";
import { RupiahInput } from "../ui/RupiahInput";
import { formatCurrency } from "../../utils/format";
import {
  countMissingItemCosts,
  standardTariff,
  type PricingInput,
  type PricingItem,
  type PricingResult,
  type PricingStandards,
  type RateMode,
  type WeightRounding,
} from "../../utils/orderPricing";
import { AddItemButton, CurrencyToggle, FORM_FIELD, FORM_LABEL, FormSection, MISSING_COST_FIELD, MissingItemCostNote, RouteField, Segmented, type SegmentOption } from "./OrderFormFields";

const idr = (n: number) => formatCurrency(Math.round(n), "IDR");
const yen = (n: number) => `¥${Math.round(n).toLocaleString("id-ID")}`;
const kgText = (n: number) => `${(Math.round(n * 100) / 100).toLocaleString("id-ID")} kg`;
const rateText = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const signedIdr = (n: number) => `${n < 0 ? "−" : ""}${idr(Math.abs(n))}`;

/** Input angka desimal yang menerima koma maupun titik (berat, kurs). */
export function DecimalInput({
  value,
  onChange,
  placeholder,
  className,
  ariaLabel,
}: {
  value: number;
  onChange: (n: number) => void;
  placeholder?: string;
  className?: string;
  ariaLabel: string;
}) {
  const [text, setText] = useState(() => (value ? String(value).replace(".", ",") : ""));
  useEffect(() => {
    const parsed = parseFloat(text.replace(",", "."));
    if ((Number.isFinite(parsed) ? parsed : 0) !== value) setText(value ? String(value).replace(".", ",") : "");
    // Sinkron hanya bila nilai dari luar berubah (mis. ganti pelanggan).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      type="text"
      inputMode="decimal"
      data-keyboard-type="numeric"
      aria-label={ariaLabel}
      value={text}
      placeholder={placeholder}
      onChange={(e) => {
        let raw = e.target.value.replace(/[^0-9.,]/g, "");
        const sep = raw.search(/[.,]/);
        if (sep >= 0) raw = raw.slice(0, sep + 1) + raw.slice(sep + 1).replace(/[.,]/g, "");
        setText(raw);
        const n = parseFloat(raw.replace(",", "."));
        onChange(Number.isFinite(n) ? n : 0);
      }}
      className={`h-11 rounded-input border border-surface-border bg-white px-3 text-base sm:text-sm font-semibold text-slate-800 focus:border-brand-navyLight focus:outline-none focus:ring-2 focus:ring-brand-navy/10 ${className || ""}`}
    />
  );
}

const LINK = "min-h-[44px] text-sm font-medium text-brand-navyLight underline-offset-4 hover:underline";

const ROUNDING_OPTIONS: SegmentOption<WeightRounding>[] = [
  { value: 0, label: "Tidak" },
  { value: 0.5, label: "½ kg" },
  { value: 1, label: "1 kg" },
];

function SummaryRow({ label, value, strong = false, negative = false }: { label: string; value: string; strong?: boolean; negative?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? "border-t border-emerald-200/70 pt-2 font-semibold" : ""}`}>
      <dt className={`min-w-0 break-words ${strong ? "text-slate-900" : "text-slate-600"}`}>{label}</dt>
      <dd className={`shrink-0 ${negative ? "text-rose-700" : strong ? "text-emerald-700" : "text-slate-800"}`}>{value}</dd>
    </div>
  );
}

function BillRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="min-w-0 break-words text-slate-300">{label}</dt>
      <dd className="shrink-0">{value}</dd>
    </div>
  );
}

function RemoveItemButton({ index, onClick, className }: { index: number; onClick: () => void; className: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Hapus barang ${index + 1}`}
      className={`h-11 w-10 shrink-0 items-center justify-center rounded-input text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 ${className}`}
    >
      <Trash2 className="h-4 w-4" aria-hidden />
    </button>
  );
}

export interface OrderPriceCalculatorProps {
  value: PricingInput;
  onChange: (patch: Partial<PricingInput>) => void;
  result: PricingResult;
  standards: PricingStandards;
  /** Kurs hari ini dari Pantau Yen; null jika belum termuat. */
  todayRate: number | null;
  kursCustom: number;
  onKursCustomChange: (n: number) => void;
  /** Kurs hari ini untuk jastiper (pesanan tersimpan: kurs saat disimpan). */
  jastiperTodayRate: number | null;
  kursJastiperCustom: number;
  onKursJastiperCustomChange: (n: number) => void;
  /** Teks rute bebas untuk "Rute lain". */
  customRouteText: string;
  onCustomRouteTextChange: (s: string) => void;
}

export function OrderPriceCalculator({
  value,
  onChange,
  result,
  standards,
  todayRate,
  kursCustom,
  onKursCustomChange,
  jastiperTodayRate,
  kursJastiperCustom,
  onKursJastiperCustomChange,
  customRouteText,
  onCustomRouteTextChange,
}: OrderPriceCalculatorProps) {
  const [showProfit, setShowProfit] = useState(false);
  const std = standardTariff(value.arah, standards);
  const isCustomTariff = value.tarifMode === "custom" || std === null;
  // Tarif custom boleh dalam rupiah; standar selalu yen.
  const rupiahTariff = isCustomTariff && value.tarifCustomMataUang === "IDR";
  const customTariff = rupiahTariff ? value.tarifCustomRupiah ?? 0 : value.tarifCustomYen;
  // Kurs tagihan hanya perlu dipilih jika ada yang ditagih dalam yen (bagasi yen atau barang berharga yen).
  const needsBillingRate = !rupiahTariff || value.barang.some((b) => b.mataUang === "JPY" && b.harga > 0);
  const kg = value.beratTimbang;

  const setItem = (idx: number, patch: Partial<PricingItem>) =>
    onChange({ barang: value.barang.map((b, i) => (i === idx ? { ...b, ...patch } : b)) });
  const removeItem = (idx: number) => onChange({ barang: value.barang.filter((_, i) => i !== idx) });
  const addItem = () => onChange({ barang: [...value.barang, { nama: "", harga: 0, mataUang: "JPY" }] });

  const pricedItems = value.barang.filter((b) => b.harga > 0);
  const tariffDiff = std !== null && !rupiahTariff ? value.tarifCustomYen - std : 0;
  const tariffHint = rupiahTariff
    ? "Tarif rupiah tidak dikali kurs."
    : value.tarifCustomYen > 0 && tariffDiff !== 0
      ? `${yen(Math.abs(tariffDiff))} ${tariffDiff < 0 ? "di bawah" : "di atas"} standar`
      : "";
  // Kurs jastiper hanya berpengaruh jika ada yang dibayar ke jastiper dalam yen.
  const hasYenCost = result.barangYen > 0 || (value.tarifModalMataUang === "JPY" && value.tarifModal > 0);
  const jastiperCustom = value.kursJastiperMode === "custom";
  // Tanpa tarif jastiper, profit bagasi terlihat lebih besar dari sebenarnya.
  const missingJastiperFee = value.tarifModal === 0 && result.beratDitagih > 0;
  const missingItemCosts = countMissingItemCosts(value.barang);
  const manyItems = value.barang.length > 1;
  const profitStyle = missingJastiperFee
    ? { box: "border-amber-200 bg-amber-50", text: "text-amber-700" }
    : result.untung < 0
      ? { box: "border-rose-200 bg-rose-50", text: "text-rose-700" }
      : missingItemCosts > 0
        ? { box: "border-amber-200 bg-amber-50", text: "text-amber-700" }
        : { box: "border-emerald-200 bg-emerald-50", text: "text-emerald-700" };

  return (
    <div className="space-y-5">
      <FormSection title="Barang" icon={ShoppingBag} tone="orange" hint="Harga boleh kosong">
        <div className="space-y-4 sm:space-y-2">
          <AnimatePresence initial={false}>
            {value.barang.map((item, idx) => {
              const markup = item.harga - (item.hargaModal ?? 0);
              const hasMarkup = (item.hargaModal ?? 0) > 0 && item.harga > 0;
              // Di layar lebar judul kolom cukup sekali; di HP setiap barang punya judulnya sendiri.
              const columnLabel = `mb-1 block text-xs text-slate-500 ${idx > 0 ? "sm:hidden" : ""}`;
              return (
                <motion.div
                  key={idx}
                  layout
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  className={idx > 0 ? "border-t border-slate-100 pt-4 sm:border-0 sm:pt-0" : ""}
                >
                  {/* HP: nama + mata uang, lalu dua harga. Layar lebar: semuanya satu baris. */}
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="order-1 min-w-0 flex-1 basis-40">
                      <span className={columnLabel}>Nama barang</span>
                      <input
                        value={item.nama}
                        onChange={(e) => setItem(idx, { nama: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter") return;
                          // Enter menambah barang berikutnya, bukan menyimpan pesanan.
                          e.preventDefault();
                          if (item.nama.trim() && idx === value.barang.length - 1) addItem();
                        }}
                        placeholder={manyItems ? `Barang ${idx + 1}` : undefined}
                        aria-label={`Nama barang ${idx + 1}`}
                        autoFocus={idx > 0 && !item.nama && idx === value.barang.length - 1}
                        className={FORM_FIELD}
                      />
                    </label>
                    <CurrencyToggle
                      label={`Mata uang barang ${idx + 1}`}
                      value={item.mataUang}
                      onChange={(mataUang) => setItem(idx, { mataUang })}
                      className="order-2 sm:order-4"
                    />
                    <div className="order-3 flex w-full items-end gap-2 sm:w-[264px]">
                      <div className="min-w-0 flex-1">
                        <span className={columnLabel}>Modal</span>
                        <RupiahInput
                          aria-label={`Modal barang ${idx + 1}`}
                          currency={item.mataUang}
                          value={item.hargaModal ?? 0}
                          onChange={(n) => setItem(idx, { hargaModal: n > 0 ? n : undefined })}
                          className={item.harga > 0 && !item.hargaModal ? MISSING_COST_FIELD : FORM_FIELD}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className={columnLabel}>Harga tagih</span>
                        <RupiahInput
                          aria-label={`Harga tagih barang ${idx + 1}`}
                          currency={item.mataUang}
                          value={item.harga}
                          onChange={(n) => setItem(idx, { harga: n })}
                          className={FORM_FIELD}
                        />
                      </div>
                      {manyItems && <RemoveItemButton index={idx} onClick={() => removeItem(idx)} className="flex sm:hidden" />}
                    </div>
                    {manyItems && <RemoveItemButton index={idx} onClick={() => removeItem(idx)} className="order-5 hidden sm:flex" />}
                  </div>
                  {hasMarkup && (
                    <p className={`mt-1.5 text-xs ${markup < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                      {markup < 0 ? "Di bawah modal" : "Untung"} {item.mataUang === "JPY" ? yen(Math.abs(markup)) : idr(Math.abs(markup))}
                    </p>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
        {missingItemCosts > 0 && <MissingItemCostNote count={manyItems ? missingItemCosts : undefined} className="mt-2" />}
        <AddItemButton onClick={addItem} />
      </FormSection>

      <FormSection title="Bagasi" icon={Plane} tone="sky">
        <div className="space-y-4">
          <RouteField value={value.arah} onChange={(arah) => onChange({ arah })} customText={customRouteText} onCustomTextChange={onCustomRouteTextChange} />

          <div>
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
              <div>
                <span className={FORM_LABEL}>Berat timbang (kg)</span>
                <DecimalInput ariaLabel="Berat hasil timbang" value={kg} onChange={(n) => onChange({ beratTimbang: n })} placeholder="0,0" className="w-full" />
              </div>
              <div>
                <span className={FORM_LABEL}>Pembulatan</span>
                <Segmented<WeightRounding>
                  aria-label="Pembulatan berat"
                  value={value.pembulatan}
                  onChange={(pembulatan) => onChange({ pembulatan })}
                  options={ROUNDING_OPTIONS}
                />
              </div>
            </div>
            {kg > 0 && <p className="mt-1.5 text-xs text-slate-500">Ditagih {kgText(result.beratDitagih)}</p>}
          </div>

          {/* Satu tempat untuk tarif: standar mengikuti arah, atau diubah manual. */}
          {isCustomTariff ? (
            <div>
              <span className={FORM_LABEL}>Tarif per kg</span>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1 sm:max-w-[200px]">
                  <RupiahInput
                    aria-label="Tarif per kg"
                    currency={rupiahTariff ? "IDR" : "JPY"}
                    value={customTariff}
                    onChange={(n) => onChange(rupiahTariff ? { tarifCustomRupiah: n } : { tarifCustomYen: n })}
                    className={FORM_FIELD}
                  />
                </div>
                <CurrencyToggle label="Mata uang tarif per kg" value={rupiahTariff ? "IDR" : "JPY"} onChange={(c) => onChange({ tarifCustomMataUang: c })} />
              </div>
              <div className="flex flex-wrap items-center gap-x-3">
                {tariffHint && <span className="py-1.5 text-xs text-slate-500">{tariffHint}</span>}
                {std !== null && (
                  <button type="button" onClick={() => onChange({ tarifMode: "standar" })} className={LINK}>Pakai standar {yen(std)}</button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-700">Tarif standar <span className="tabular-nums">{yen(std ?? 0)}</span> per kg</span>
              <button
                type="button"
                onClick={() => onChange({ tarifMode: "custom", tarifCustomYen: value.tarifCustomYen || std || 0 })}
                className={LINK}
              >
                Ubah tarif
              </button>
            </div>
          )}
        </div>
      </FormSection>

      {needsBillingRate && (
        <FormSection title="Kurs untuk tagihan" icon={ArrowLeftRight} tone="amber">
          <Segmented<RateMode>
            aria-label="Kurs untuk tagihan"
            value={value.kursMode}
            onChange={(kursMode) => onChange({ kursMode })}
            options={[
              { value: "hariIni", label: "Hari ini", sub: todayRate ? `Rp ${rateText(todayRate)}` : "Belum termuat" },
              { value: "tetap", label: "Tetap", sub: `Rp ${rateText(standards.kursTetap)}` },
              { value: "custom", label: "Lainnya", sub: kursCustom ? `Rp ${rateText(kursCustom)}` : "Isi sendiri" },
            ]}
          />
          {value.kursMode === "custom" && (
            <div className="mt-3">
              <span className={FORM_LABEL}>Rupiah per 1 yen</span>
              <DecimalInput ariaLabel="Kurs custom" value={kursCustom} onChange={onKursCustomChange} placeholder="113" className="w-full sm:max-w-[200px]" />
            </div>
          )}
          {value.kursMode === "hariIni" && !todayRate && (
            <p className="mt-2 text-sm text-amber-800">Kurs hari ini belum termuat. Pilih kurs tetap atau isi sendiri.</p>
          )}
        </FormSection>
      )}

      <section aria-label="Tagihan" className="rounded-card bg-brand-navy p-4 text-white">
        <h4 className="flex items-center gap-2.5 text-sm font-semibold">
          <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-orangeLight"><Receipt className="h-[18px] w-[18px]" /></span>
          Tagihan
        </h4>
        <dl className="mt-3.5 space-y-2 text-sm tabular-nums">
          <BillRow
            label={`Bagasi ${kgText(result.beratDitagih)} × ${rupiahTariff ? idr(result.tarifJualRupiah) : yen(result.tarifJualYen)}`}
            value={rupiahTariff ? idr(result.bagasiRupiah) : yen(result.bagasiYen)}
          />
          {pricedItems.map((b, i) => (
            <BillRow key={i} label={b.nama.trim() || "Barang"} value={b.mataUang === "JPY" ? yen(b.harga) : idr(b.harga)} />
          ))}
          {(!rupiahTariff || result.totalYen > 0) && (
            <BillRow label={`${yen(result.totalYen)} × kurs ${rateText(value.kursTagih)}`} value={idr(result.totalYen * value.kursTagih)} />
          )}
          {result.barangRupiah > 0 && <BillRow label="Barang dalam rupiah" value={idr(result.barangRupiah)} />}
          <div className="flex items-baseline justify-between gap-4 border-t border-white/15 pt-3">
            <dt className="font-semibold">Total tagihan</dt>
            <dd className="shrink-0 text-xl font-bold tracking-tight">{idr(result.total)}</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-slate-300">Rincian ini ikut muncul di invoice.</p>
      </section>

      <section className={`rounded-card border px-4 ${profitStyle.box}`}>
        <button
          type="button"
          onClick={() => setShowProfit((v) => !v)}
          aria-expanded={showProfit}
          className="flex min-h-14 w-full items-center gap-2.5 text-left text-sm"
        >
          <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white ${profitStyle.text}`}><TrendingUp className="h-[18px] w-[18px]" /></span>
          <span className="flex-1 font-semibold text-brand-navy">Profit</span>
          {missingJastiperFee ? (
            <span className={profitStyle.text}>Tarif jastiper belum diisi</span>
          ) : (
            <span className={`text-base font-bold tabular-nums ${profitStyle.text}`}>{signedIdr(result.untung)}</span>
          )}
          <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${showProfit ? "rotate-180" : ""}`} />
        </button>
        <AnimatePresence initial={false}>
          {showProfit && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="-mx-0.5 overflow-hidden"
            >
              {/* Bantalan 2px supaya garis fokus kolom tidak terpotong oleh overflow-hidden. */}
              <div className="space-y-4 px-0.5 pb-4 pt-0.5">
                <div>
                  <span className={FORM_LABEL}>Bayar ke jastiper per kg</span>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1 sm:max-w-[200px]">
                      <RupiahInput
                        aria-label="Bayar ke jastiper per kg"
                        currency={value.tarifModalMataUang}
                        value={value.tarifModal}
                        onChange={(n) => onChange({ tarifModal: n })}
                        className={FORM_FIELD}
                      />
                    </div>
                    <CurrencyToggle label="Mata uang tarif jastiper" value={value.tarifModalMataUang} onChange={(c) => onChange({ tarifModalMataUang: c })} />
                  </div>
                </div>
                {(hasYenCost || jastiperCustom) && (
                  <div>
                    <span className={FORM_LABEL}>Kurs jastiper</span>
                    <div className="flex items-center gap-2">
                      <Segmented
                        aria-label="Kurs jastiper"
                        value={value.kursJastiperMode ?? "hariIni"}
                        onChange={(kursJastiperMode) => onChange({ kursJastiperMode })}
                        options={[
                          { value: "hariIni", label: "Hari ini" },
                          { value: "custom", label: "Lainnya" },
                        ]}
                        className="w-48 shrink-0"
                      />
                      {jastiperCustom ? (
                        <DecimalInput
                          ariaLabel="Kurs jastiper per ¥1"
                          value={kursJastiperCustom}
                          onChange={onKursJastiperCustomChange}
                          placeholder="112"
                          className="w-full min-w-0 sm:max-w-[120px]"
                        />
                      ) : (
                        <span className="text-sm tabular-nums text-slate-600">
                          {jastiperTodayRate ? `Rp ${rateText(jastiperTodayRate)}` : "Belum termuat"}
                        </span>
                      )}
                    </div>
                  </div>
                )}
                <dl className="space-y-2 text-sm tabular-nums">
                  <SummaryRow label={`Modal${hasYenCost && value.kursModal > 0 ? ` (kurs ${rateText(value.kursModal)})` : ""}`} value={idr(result.modal)} />
                  {result.untungBarang !== 0 && <SummaryRow label="Profit barang" value={signedIdr(result.untungBarang)} />}
                  <SummaryRow label="Profit bagasi" value={signedIdr(result.untungBagasi)} />
                  <SummaryRow label="Profit kurs" value={signedIdr(result.untungKurs)} />
                  <SummaryRow strong label="Total profit" value={signedIdr(result.untung)} negative={result.untung < 0} />
                </dl>
                {missingJastiperFee && <p className="text-xs text-slate-500">Isi tarif jastiper supaya profit terhitung benar.</p>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
