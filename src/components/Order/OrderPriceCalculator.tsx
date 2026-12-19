// src/components/Order/OrderPriceCalculator.tsx
/**
 * Kalkulator harga pesanan 3 langkah (bagasi → barang → kurs) dengan struk tagihan.
 * Komponen ini terkontrol: state disimpan oleh OrderFormModal.
 */
import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Plus, Receipt, Trash2 } from "lucide-react";
import { RupiahInput } from "../ui/RupiahInput";
import { formatCurrency } from "../../utils/format";
import {
  roundWeight,
  standardTariff,
  type PricingCurrency,
  type PricingInput,
  type PricingItem,
  type PricingResult,
  type PricingRoute,
  type PricingStandards,
  type RateMode,
  type WeightRounding,
} from "../../utils/orderPricing";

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

function Choice({
  active,
  onClick,
  title,
  sub,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  sub?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-[44px] min-w-0 rounded-input border px-2.5 py-2 transition-colors sm:px-3 ${sub ? "text-left" : "text-center"} ${
        active
          ? "border-brand-navy bg-brand-navy text-white"
          : "border-surface-border bg-white text-slate-700 hover:border-slate-300"
      }`}
    >
      <span className="block text-[13px] font-bold leading-tight sm:text-sm">{title}</span>
      {sub && <span className={`block truncate text-xs leading-tight mt-0.5 ${active ? "text-white/75" : "text-slate-500"}`}>{sub}</span>}
    </button>
  );
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-surface-border pt-4 first:border-t-0 first:pt-0 sm:rounded-card sm:border sm:bg-white sm:p-4 sm:first:border-t sm:first:pt-4">
      <div className="mb-3 flex items-start gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-orange text-xs font-bold text-white">{n}</span>
        <div className="min-w-0">
          <h5 className="text-sm font-bold leading-6 text-slate-800">{title}</h5>
          {hint && <p className="text-xs text-slate-500">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

const ROUTES: { value: PricingRoute; title: string }[] = [
  { value: "JEPANG - INDO", title: "Jepang → Indo" },
  { value: "INDO - JEPANG", title: "Indo → Jepang" },
  { value: "Lainnya", title: "Lainnya" },
];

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
  habitText?: string;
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
  habitText,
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

  const setRate = (mode: RateMode) => onChange({ kursMode: mode });
  const pricedItems = value.barang.filter((b) => b.nama.trim() || b.harga > 0);
  const tariffDiff = std !== null && !rupiahTariff ? value.tarifCustomYen - std : 0;
  // Kurs jastiper hanya berpengaruh jika ada yang dibayar ke jastiper dalam yen.
  const hasYenCost = result.barangYen > 0 || (value.tarifModalMataUang === "JPY" && value.tarifModal > 0);
  const jastiperCustom = value.kursJastiperMode === "custom";

  return (
    <div className="space-y-4 sm:space-y-3">
      {habitText && (
        <p className="rounded-input bg-brand-mist px-3 py-2 text-xs font-medium text-brand-navy">{habitText}</p>
      )}

      <Step n={1} title="Bagasi">
        <p className="mb-1.5 text-xs font-semibold text-slate-500">Arah</p>
        <div className="grid grid-cols-3 gap-2">
          {ROUTES.map((r) => (
            <Choice key={r.value} active={value.arah === r.value} onClick={() => onChange({ arah: r.value })} title={r.title} />
          ))}
        </div>
        {value.arah === "Lainnya" && (
          <input
            value={customRouteText}
            onChange={(e) => onCustomRouteTextChange(e.target.value)}
            placeholder="Nama rute, mis. SINGAPURA - INDO"
            aria-label="Nama rute"
            className="mt-2 h-11 w-full rounded-input border border-surface-border bg-white px-3 text-base sm:text-sm focus:border-brand-navyLight focus:outline-none"
          />
        )}

        {/* Satu tempat untuk tarif: standar mengikuti arah, atau diubah manual. */}
        <p className="mb-1.5 mt-3 text-xs font-semibold text-slate-500">Tarif per kg</p>
        {isCustomTariff ? (
          <div className="rounded-input border border-amber-200 bg-amber-50/60 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-36">
                <RupiahInput
                  currency={rupiahTariff ? "IDR" : "JPY"}
                  value={customTariff}
                  onChange={(n) => onChange(rupiahTariff ? { tarifCustomRupiah: n } : { tarifCustomYen: n })}
                  className="h-11 text-base sm:text-sm"
                />
              </div>
              <div className="flex h-11 overflow-hidden rounded-input border border-surface-border" role="group" aria-label="Mata uang tarif per kg">
                {(["JPY", "IDR"] as PricingCurrency[]).map((c) => {
                  const active = (rupiahTariff ? "IDR" : "JPY") === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onChange({ tarifCustomMataUang: c })}
                      aria-pressed={active}
                      className={`w-11 text-sm font-bold ${active ? "bg-brand-navy text-white" : "bg-white text-slate-600"}`}
                    >
                      {c === "JPY" ? "¥" : "Rp"}
                    </button>
                  );
                })}
              </div>
              <span className="text-sm text-slate-600">/ kg</span>
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">custom</span>
            </div>
            {rupiahTariff && (
              <p className="mt-1.5 text-xs text-slate-600">Tarif rupiah tidak dikali kurs, jadi ongkos bagasi tidak ikut naik-turun yen.</p>
            )}
            {std !== null && (
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-600">
                  {!rupiahTariff && value.tarifCustomYen > 0 && tariffDiff !== 0
                    ? `${tariffDiff < 0 ? "Lebih murah" : "Lebih mahal"} ${yen(Math.abs(tariffDiff))} dari standar`
                    : `Standar ${yen(std)} / kg`}
                </span>
                <button
                  type="button"
                  onClick={() => onChange({ tarifMode: "standar" })}
                  className="min-h-[44px] rounded-input px-2 text-xs font-bold text-brand-navy hover:bg-white"
                >
                  Pakai standar {yen(std)}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-input border border-surface-border bg-slate-50 py-1 pl-3 pr-1">
            <span className="text-sm text-slate-700">
              <span className="font-bold text-slate-900">{yen(std ?? 0)} / kg</span>
              <span className="ml-1.5 text-xs text-slate-500">standar</span>
            </span>
            <button
              type="button"
              onClick={() => onChange({ tarifMode: "custom", tarifCustomYen: value.tarifCustomYen || std || 0 })}
              className="min-h-[44px] rounded-input px-3 text-sm font-bold text-brand-navy hover:bg-white"
            >
              Ubah harga
            </button>
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[auto_1fr] sm:items-end">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-500">Berat hasil timbang</p>
            <div className="flex items-center gap-2">
              <DecimalInput
                ariaLabel="Berat hasil timbang"
                value={kg}
                onChange={(n) => onChange({ beratTimbang: n })}
                placeholder="0,0"
                className="w-28"
              />
              <span className="text-sm text-slate-600">kg</span>
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-500">Dibulatkan</p>
            <div className="grid grid-cols-3 gap-2">
              {([0, 0.5, 1] as WeightRounding[]).map((step) => (
                <Choice
                  key={step}
                  active={value.pembulatan === step}
                  onClick={() => onChange({ pembulatan: step })}
                  title={step === 0 ? "Tidak" : step === 0.5 ? "Ke ½ kg" : "Ke 1 kg"}
                  sub={kgText(roundWeight(kg, step))}
                />
              ))}
            </div>
          </div>
        </div>
      </Step>

      <Step n={2} title="Barang" hint="Harga boleh kosong kalau cuma titip bagasi">
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {value.barang.map((item, idx) => (
              <motion.div
                key={idx}
                layout
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className="rounded-input border border-surface-border bg-slate-50/70 p-2.5 sm:border-0 sm:bg-transparent sm:p-0"
              >
                {/* Mobile: kartu per barang (nomor + hapus di atas). Desktop: satu baris. */}
                <div className="mb-2 flex items-center justify-between sm:hidden">
                  <span className="text-xs font-bold text-slate-500">Barang {idx + 1}</span>
                  {value.barang.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      aria-label={`Hapus barang ${idx + 1}`}
                      className="-my-2 -mr-1.5 flex h-11 w-11 items-center justify-center rounded-input text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_auto_auto]">
                  <input
                    value={item.nama}
                    onChange={(e) => setItem(idx, { nama: e.target.value })}
                    placeholder="Nama barang"
                    aria-label={`Nama barang ${idx + 1}`}
                    autoFocus={idx > 0 && !item.nama && idx === value.barang.length - 1}
                    className="col-span-2 h-11 min-w-0 rounded-input border border-surface-border bg-white px-3 text-base sm:col-span-1 sm:text-sm focus:border-brand-navyLight focus:outline-none"
                  />
                  <RupiahInput
                    currency={item.mataUang}
                    value={item.harga}
                    onChange={(n) => setItem(idx, { harga: n })}
                    placeholder={item.mataUang === "JPY" ? "Harga tagih ¥ (opsional)" : "Harga tagih Rp (opsional)"}
                    className="h-11 text-base sm:text-sm"
                  />
                  <div className="flex h-11 overflow-hidden rounded-input border border-surface-border bg-white" role="group" aria-label="Mata uang harga">
                    {(["JPY", "IDR"] as PricingCurrency[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setItem(idx, { mataUang: c })}
                        aria-pressed={item.mataUang === c}
                        className={`w-11 text-sm font-bold ${item.mataUang === c ? "bg-brand-navy text-white" : "bg-white text-slate-600"}`}
                      >
                        {c === "JPY" ? "¥" : "Rp"}
                      </button>
                    ))}
                  </div>
                  {value.barang.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      aria-label={`Hapus barang ${idx + 1}`}
                      className="hidden h-11 w-11 items-center justify-center rounded-input text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:flex"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-medium">Modal beli (opsional):</span>
                  <div className="w-36">
                    <RupiahInput
                      currency={item.mataUang}
                      value={item.hargaModal ?? 0}
                      onChange={(n) => setItem(idx, { hargaModal: n > 0 ? n : undefined })}
                      placeholder={item.mataUang === "JPY" ? "Modal ¥" : "Modal Rp"}
                      className="h-9 text-sm"
                    />
                  </div>
                  {(item.hargaModal ?? 0) > 0 && item.harga > 0 && (
                    <span className={`font-bold ${item.harga >= (item.hargaModal ?? 0) ? "text-emerald-600" : "text-rose-600"}`}>
                      Markup {item.harga >= (item.hargaModal ?? 0) ? "+" : "-"}
                      {item.mataUang === "JPY"
                        ? yen(Math.abs(item.harga - (item.hargaModal ?? 0)))
                        : idr(Math.abs(item.harga - (item.hargaModal ?? 0)))}
                    </span>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        <button
          type="button"
          onClick={addItem}
          className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-input border border-dashed border-slate-300 text-sm font-semibold text-brand-navy hover:bg-brand-mist sm:inline-flex sm:w-auto sm:border-0 sm:px-2"
        >
          <Plus size={15} /> Tambah barang
        </button>
      </Step>

      {needsBillingRate && (
        <Step n={3} title="Kurs untuk tagihan">
          <div className="grid grid-cols-3 gap-2">
            <Choice
              active={value.kursMode === "hariIni"}
              onClick={() => setRate("hariIni")}
              title="Hari ini"
              sub={todayRate ? `Rp ${rateText(todayRate)}` : "Belum termuat"}
            />
            <Choice
              active={value.kursMode === "tetap"}
              onClick={() => setRate("tetap")}
              title="Tetap"
              sub={`Rp ${rateText(standards.kursTetap)}`}
            />
            <Choice
              active={value.kursMode === "custom"}
              onClick={() => setRate("custom")}
              title="Lainnya"
              sub={kursCustom ? `Rp ${rateText(kursCustom)}` : "Rp …"}
            />
          </div>
          {value.kursMode === "custom" && (
            <div className="mt-2 flex items-center gap-2">
              <span className="text-sm text-slate-600">Rp</span>
              <DecimalInput ariaLabel="Kurs custom" value={kursCustom} onChange={onKursCustomChange} placeholder="113" className="w-28" />
              <span className="text-sm text-slate-600">/ ¥1</span>
            </div>
          )}
          {value.kursMode === "hariIni" && !todayRate && (
            <p className="mt-2 text-xs font-medium text-amber-700">Kurs hari ini belum termuat. Pilih kurs tetap atau ketik sendiri.</p>
          )}
        </Step>
      )}

      <section className="-mx-1 rounded-card border-2 border-brand-navy/15 bg-white p-3 sm:mx-0 sm:p-4">
        <div className="mb-2 flex items-center gap-2">
          <Receipt size={16} className="text-brand-navy" />
          <h5 className="text-sm font-bold text-slate-800">Tagihan ke pelanggan</h5>
        </div>
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">
              Bagasi {kgText(result.beratDitagih)} × {rupiahTariff ? idr(result.tarifJualRupiah) : yen(result.tarifJualYen)}
              {isCustomTariff && <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-700">custom</span>}
            </dt>
            <dd className="font-semibold text-slate-800">{rupiahTariff ? idr(result.bagasiRupiah) : yen(result.bagasiYen)}</dd>
          </div>
          {pricedItems.filter((b) => b.harga > 0).map((b, i) => (
            <div key={i} className="flex justify-between gap-3">
              <dt className="truncate text-slate-500">{b.nama.trim() || "Barang"}</dt>
              <dd className="shrink-0 font-semibold text-slate-800">{b.mataUang === "JPY" ? yen(b.harga) : idr(b.harga)}</dd>
            </div>
          ))}
          {(!rupiahTariff || result.totalYen > 0) && (
            <div className="flex justify-between gap-3 border-t border-surface-border pt-1.5">
              <dt className="text-slate-500">Yen {yen(result.totalYen)} × kurs {rateText(value.kursTagih)}</dt>
              <dd className="font-semibold text-slate-800">{idr(result.totalYen * value.kursTagih)}</dd>
            </div>
          )}
          {result.barangRupiah > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Barang dalam rupiah</dt>
              <dd className="font-semibold text-slate-800">{idr(result.barangRupiah)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3 border-t border-surface-border pt-2 text-base">
            <dt className="font-bold text-slate-800">Total</dt>
            <dd className="font-extrabold text-brand-navy">{idr(result.total)}</dd>
          </div>
        </dl>
        <p className="mt-1.5 text-xs text-slate-500">
          {kgText(kg)} ditimbang, ditagih {kgText(result.beratDitagih)}. Rincian ini ikut tersimpan dan muncul di invoice.
        </p>

        <button
          type="button"
          onClick={() => setShowProfit((v) => !v)}
          aria-expanded={showProfit}
          className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-input px-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
        >
          <ChevronDown size={15} className={`transition-transform ${showProfit ? "rotate-180" : ""}`} />
          {showProfit ? "Sembunyikan modal dan untung" : "Lihat modal dan untung"}
        </button>
        <AnimatePresence initial={false}>
          {showProfit && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="mt-2 space-y-2 border-t border-dashed border-slate-300 pt-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-slate-600">Bayar ke jastiper per kg</span>
                  <div className="w-32">
                    <RupiahInput
                      currency={value.tarifModalMataUang}
                      value={value.tarifModal}
                      onChange={(n) => onChange({ tarifModal: n })}
                      className="h-11 text-base sm:text-sm"
                    />
                  </div>
                  <div className="flex h-11 overflow-hidden rounded-input border border-surface-border" role="group" aria-label="Mata uang tarif jastiper">
                    {(["JPY", "IDR"] as PricingCurrency[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onChange({ tarifModalMataUang: c })}
                        aria-pressed={value.tarifModalMataUang === c}
                        className={`w-11 text-sm font-bold ${value.tarifModalMataUang === c ? "bg-brand-navy text-white" : "bg-white text-slate-600"}`}
                      >
                        {c === "JPY" ? "¥" : "Rp"}
                      </button>
                    ))}
                  </div>
                </div>
                {(hasYenCost || jastiperCustom) && (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-slate-600">Kurs jastiper</span>
                    <div className="flex h-11 overflow-hidden rounded-input border border-surface-border" role="group" aria-label="Kurs jastiper">
                      {([
                        ["hariIni", "Hari ini"],
                        ["custom", "Lainnya"],
                      ] as const).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onChange({ kursJastiperMode: mode })}
                          aria-pressed={(value.kursJastiperMode ?? "hariIni") === mode}
                          className={`px-3 text-sm font-bold ${(value.kursJastiperMode ?? "hariIni") === mode ? "bg-brand-navy text-white" : "bg-white text-slate-600"}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {jastiperCustom ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500">Rp</span>
                        <DecimalInput
                          ariaLabel="Kurs jastiper per ¥1"
                          value={kursJastiperCustom}
                          onChange={onKursJastiperCustomChange}
                          placeholder="112"
                          className="h-11 w-24 rounded-input border border-surface-border px-3 text-base font-semibold sm:text-sm"
                        />
                      </div>
                    ) : (
                      <span className="text-slate-500">
                        {jastiperTodayRate ? `Rp ${rateText(jastiperTodayRate)}` : "belum termuat"}
                      </span>
                    )}
                  </div>
                )}
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Modal{hasYenCost ? ` (kurs jastiper ${rateText(value.kursModal)})` : ""}</dt>
                    <dd>{idr(result.modal)}</dd>
                  </div>
                  {result.untungBarang !== 0 && (
                    <div className="flex justify-between"><dt className="text-slate-500">Untung barang</dt><dd>{signedIdr(result.untungBarang)}</dd></div>
                  )}
                  <div className="flex justify-between"><dt className="text-slate-500">Untung bagasi</dt><dd>{signedIdr(result.untungBagasi)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Untung kurs</dt><dd>{signedIdr(result.untungKurs)}</dd></div>
                  <div className="flex justify-between font-bold">
                    <dt className="text-slate-800">Total untung</dt>
                    <dd className={result.untung < 0 ? "text-rose-600" : "text-emerald-600"}>{signedIdr(result.untung)}</dd>
                  </div>
                </dl>
                {value.tarifModal === 0 && (
                  <p className="text-xs text-slate-500">Isi tarif jastiper supaya untung bagasi terhitung benar.</p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
