// Kalkulator ongkir domestik Jepang (Yamato Takkyubin dan Japan Post Letter Pack).
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeftRight, Check, Copy, ExternalLink, Mail, Package, Send, Truck } from "lucide-react";
import { HeroPageHeader } from "../components/ui/HeroPageHeader";
import { Button } from "../components/ui/Button";
import SearchableSelect from "../components/ui/SearchableSelect";
import { useSettings } from "../context/settingsContext";
import { formatIDR } from "../utils/format";
import {
  YAMATO_PREFECTURES,
  yamatoRateForSize,
  yamatoRateTable,
  yamatoSizeForParcel,
  type YamatoPrefecture,
} from "../utils/yamato";
import { checkLetterPack, LETTER_PACK_OPTIONS, type LetterPackType } from "../utils/letterPack";
import { buildLetterPackEstimateMessage, buildYamatoEstimateMessage } from "../utils/shippingEstimate";

const PREFECTURE_OPTIONS = YAMATO_PREFECTURES.map((prefecture) => ({ label: prefecture, value: prefecture }));
const ORIGIN_STORAGE_KEY = "shipping-calculator-origin";
const INPUT_CLASS =
  "min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-base text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/10 sm:text-sm";

type ServiceId = "yamato" | LetterPackType;
type ServiceOption = {
  id: ServiceId;
  label: string;
  detail: string;
  priceYen: number | null;
  status: "ok" | "no" | "unknown";
  note: string;
};

const yen = (value: number) => `¥${new Intl.NumberFormat("id-ID").format(value)}`;
/** Angka dari kolom isian; koma dianggap desimal. NaN jika kosong atau bukan angka. */
const parseNumber = (raw: string) => (raw.trim() ? Number(raw.trim().replace(",", ".")) : NaN);

function readStoredOrigin(): YamatoPrefecture {
  try {
    const stored = window.localStorage.getItem(ORIGIN_STORAGE_KEY);
    if (stored && (YAMATO_PREFECTURES as string[]).includes(stored)) return stored as YamatoPrefecture;
  } catch {
    // Tanpa penyimpanan browser, pakai asal bawaan.
  }
  return "Osaka";
}

export function ShippingCalculatorPage() {
  const { pricingStandards } = useSettings();
  const [origin, setOrigin] = useState<YamatoPrefecture>(readStoredOrigin);
  const [destination, setDestination] = useState<YamatoPrefecture | "">("");
  const [weight, setWeight] = useState("");
  const [length, setLength] = useState("");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [choice, setChoice] = useState<ServiceId>("yamato");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    try {
      window.localStorage.setItem(ORIGIN_STORAGE_KEY, origin);
    } catch {
      // Asal terakhir hanya kenyamanan; abaikan bila tidak bisa disimpan.
    }
  }, [origin]);

  const weightKg = parseNumber(weight);
  const dimensions = [parseNumber(length), parseNumber(width), parseNumber(height)];
  const filledDimensions = [length, width, height].filter((value) => value.trim()).length;
  const dimensionsComplete = dimensions.every((value) => Number.isFinite(value) && value > 0);
  const parcel = useMemo(
    () => ({
      weightKg,
      ...(dimensionsComplete ? { lengthCm: dimensions[0], widthCm: dimensions[1], heightCm: dimensions[2] } : {}),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [weightKg, dimensionsComplete, dimensions[0], dimensions[1], dimensions[2]],
  );

  const sizing = weight.trim() ? yamatoSizeForParcel(parcel) : null;
  const yamatoAmount = sizing?.ok && destination ? yamatoRateForSize(origin, destination, sizing.size) : null;
  const rateTable = destination ? yamatoRateTable(origin, destination) : null;
  const kurs = pricingStandards.kursTetap;

  const yamatoOption: ServiceOption = {
    id: "yamato",
    label: "Yamato Takkyubin",
    detail: "Tarif tunai, termasuk pajak",
    priceYen: yamatoAmount,
    status: !weight.trim() || !destination ? "unknown" : sizing?.ok && yamatoAmount !== null ? "ok" : "no",
    note: !destination
      ? "Pilih prefektur tujuan."
      : !weight.trim()
        ? "Isi berat paket."
        : !sizing?.ok
          ? sizing?.reason === "weight-over"
            ? "Lebih dari 30 kg; di luar layanan Takkyubin standar."
            : sizing?.reason === "dimensions-over"
              ? "P+L+T lebih dari 200 cm; di luar layanan Takkyubin standar."
              : "Berat harus lebih dari 0 kg."
          : yamatoAmount === null
            ? "Tarif rute ini tidak ada di tabel."
            : sizing.decidedBy === "dimensions"
              ? `Ukuran ${sizing.size}, ditentukan dimensi (P+L+T ${Math.round((sizing.totalCm ?? 0) * 10) / 10} cm).`
              : sizing.sizeByDimensions === null
                ? `Ukuran ${sizing.size}, perkiraan dari berat saja.`
                : `Ukuran ${sizing.size}, ditentukan berat.`,
  };
  const letterPackOptions: ServiceOption[] = (["light", "plus"] as const).map((type) => {
    const check = weight.trim() ? checkLetterPack(type, parcel) : { status: "unknown" as const, note: "Isi berat paket." };
    return {
      id: type,
      label: LETTER_PACK_OPTIONS[type].label,
      detail: LETTER_PACK_OPTIONS[type].delivery,
      priceYen: LETTER_PACK_OPTIONS[type].priceYen,
      status: check.status,
      note: check.note,
    };
  });
  const options = [yamatoOption, ...letterPackOptions];
  const eligible = options.filter((option) => option.status === "ok" && option.priceYen !== null);
  const cheapestId = eligible.length > 1
    ? eligible.reduce((best, option) => ((option.priceYen as number) < (best.priceYen as number) ? option : best)).id
    : null;
  // Layanan yang dipilih harus layak; kalau tidak, pakai yang layak pertama.
  const active = eligible.find((option) => option.id === choice) ?? eligible[0] ?? null;

  const message = !active
    ? ""
    : active.id === "yamato" && sizing?.ok && destination && yamatoAmount !== null
      ? buildYamatoEstimateMessage({ origin, destination, weightKg, sizing, amountYen: yamatoAmount })
      : active.id !== "yamato"
        ? buildLetterPackEstimateMessage({ type: active.id, weightKg })
        : "";

  useEffect(() => setCopyState("idle"), [message]);

  const handleCopy = async () => {
    if (!message) return;
    try {
      await navigator.clipboard.writeText(message);
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 2500);
    } catch {
      setCopyState("error");
    }
  };

  const handleSend = () => {
    if (!message) return;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };

  const swapRoute = () => {
    if (!destination) return;
    setOrigin(destination);
    setDestination(origin);
  };

  return (
    <div className="min-h-screen bg-transparent pb-28 font-sans">
      <div className="mx-auto max-w-[1100px] space-y-4 px-4 py-4 sm:py-5">
        <HeroPageHeader
          badgeIcon={Truck}
          badgeLabel="Ongkir Domestik Jepang"
          title="Kalkulator Ongkir"
          description="Hitung ongkir Yamato dari rute, berat, dan dimensi paket, lalu bandingkan dengan Letter Pack."
          mobileSubtitle="Hitung ongkir Yamato dan bandingkan dengan Letter Pack."
        />

        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-4 lg:space-y-0">
          {/* ── ISIAN PAKET ── */}
          <section
            aria-labelledby="parcel-form-title"
            className="space-y-4 rounded-2xl border border-surface-border bg-surface-card p-4 shadow-card lg:sticky lg:top-4"
          >
            <h2 id="parcel-form-title" className="flex items-center gap-2 text-sm font-extrabold text-brand-navyDark">
              <Package size={16} className="text-brand-orange" /> Paket
            </h2>

            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
              <SearchableSelect
                label="Asal"
                value={origin}
                onChange={(value) => setOrigin(value as YamatoPrefecture)}
                options={PREFECTURE_OPTIONS}
                placeholder="Pilih prefektur"
                buttonClassName="min-h-[46px] rounded-xl"
              />
              <button
                type="button"
                onClick={swapRoute}
                disabled={!destination}
                aria-label="Tukar asal dan tujuan"
                title="Tukar asal dan tujuan"
                className="grid h-[46px] w-10 place-items-center rounded-xl border border-surface-border bg-white text-brand-navy transition-colors hover:border-brand-navy/30 disabled:opacity-40"
              >
                <ArrowLeftRight size={15} />
              </button>
              <SearchableSelect
                label="Tujuan"
                value={destination}
                onChange={(value) => setDestination(value as YamatoPrefecture)}
                options={PREFECTURE_OPTIONS}
                placeholder="Pilih prefektur"
                buttonClassName="min-h-[46px] rounded-xl"
              />
            </div>

            <div>
              <label htmlFor="shipping-weight" className="mb-1.5 block text-sm font-bold text-slate-600">
                Berat (kg)
              </label>
              <input
                id="shipping-weight"
                type="text"
                inputMode="decimal"
                value={weight}
                onChange={(event) => setWeight(event.target.value)}
                placeholder="Contoh: 1,5"
                className={INPUT_CLASS}
              />
            </div>

            <fieldset>
              <legend className="mb-1.5 text-sm font-bold text-slate-600">
                Dimensi (cm) <span className="font-semibold text-slate-400">· opsional</span>
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Panjang", value: length, set: setLength },
                  { label: "Lebar", value: width, set: setWidth },
                  { label: "Tinggi", value: height, set: setHeight },
                ].map((field) => (
                  <input
                    key={field.label}
                    type="text"
                    inputMode="decimal"
                    value={field.value}
                    onChange={(event) => field.set(event.target.value)}
                    placeholder={field.label}
                    aria-label={`${field.label} (cm)`}
                    className={INPUT_CLASS}
                  />
                ))}
              </div>
              <p className={`mt-1.5 text-xs leading-relaxed ${filledDimensions > 0 && !dimensionsComplete ? "font-semibold text-amber-700" : "text-slate-400"}`}>
                {filledDimensions > 0 && !dimensionsComplete
                  ? "Isi ketiga sisi dengan angka lebih dari 0 agar dimensi ikut dihitung."
                  : "Yamato memakai yang lebih besar antara berat dan jumlah P+L+T. Tanpa dimensi, hasilnya perkiraan dari berat saja."}
              </p>
            </fieldset>
          </section>

          {/* ── HASIL ── */}
          <div className="min-w-0 space-y-4">
            <section aria-labelledby="service-options-title" className="rounded-2xl border border-surface-border bg-surface-card p-4 shadow-card">
              <h2 id="service-options-title" className="text-sm font-extrabold text-brand-navyDark">Pilihan layanan</h2>
              <p className="mt-0.5 text-xs text-slate-500">Ketuk layanan yang layak untuk dipakai di pesan estimasi.</p>

              <div className="mt-3 space-y-2" aria-live="polite">
                {options.map((option) => {
                  const isActive = active?.id === option.id;
                  const selectable = option.status === "ok";
                  const Icon = option.id === "yamato" ? Truck : Mail;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setChoice(option.id)}
                      disabled={!selectable}
                      aria-pressed={isActive}
                      className={`flex min-h-[64px] w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                        isActive
                          ? "border-brand-orange/60 bg-brand-cream/90 ring-2 ring-brand-orange/10"
                          : selectable
                            ? "border-surface-border bg-white hover:border-brand-navy/30"
                            : "border-surface-border bg-surface-base/60"
                      }`}
                    >
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${isActive ? "bg-brand-orange text-white" : "bg-brand-mist text-brand-navy"}`}>
                        <Icon size={16} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-extrabold text-brand-navyDark">{option.label}</span>
                          {cheapestId === option.id && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">Termurah</span>
                          )}
                          {option.status === "no" && (
                            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-600">Tidak bisa</span>
                          )}
                        </span>
                        <span className={`mt-0.5 block text-xs leading-snug ${option.status === "no" ? "text-rose-600" : "text-slate-500"}`}>
                          {option.status === "ok" ? `${option.detail} · ${option.note}` : option.note}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className={`block text-base font-black tabular-nums ${option.status === "ok" ? "text-brand-navyDark" : "text-slate-300"}`}>
                          {option.priceYen !== null ? yen(option.priceYen) : "—"}
                        </span>
                        {option.status === "ok" && option.priceYen !== null && kurs > 0 && (
                          <span className="block text-[11px] font-semibold tabular-nums text-slate-400">
                            ≈ {formatIDR(Math.round(option.priceYen * kurs))}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
              {kurs > 0 && (
                <p className="mt-2 text-[11px] text-slate-400">
                  Rupiah memakai kurs tetap {formatIDR(kurs)} per yen dari pengaturan Tarif & Kurs.
                </p>
              )}
            </section>

            {/* Pesan estimasi */}
            <section aria-labelledby="estimate-message-title" className="rounded-2xl border border-surface-border bg-surface-card p-4 shadow-card">
              <h2 id="estimate-message-title" className="text-sm font-extrabold text-brand-navyDark">Pesan estimasi</h2>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={active?.id ?? "empty"}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  {message ? (
                    <p className="mt-2 whitespace-pre-wrap rounded-xl border border-surface-border bg-white p-3.5 text-sm leading-relaxed text-slate-700">
                      {message}
                    </p>
                  ) : (
                    <p className="mt-2 rounded-xl border border-dashed border-surface-border bg-surface-base/60 p-3.5 text-sm text-slate-500">
                      Isi rute dan berat paket. Pesan untuk pelanggan akan muncul di sini.
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>

              <div className="mt-3 flex items-center justify-between gap-3">
                <p aria-live="polite" className={`min-w-0 text-xs font-semibold ${copyState === "copied" ? "text-emerald-700" : copyState === "error" ? "text-rose-600" : "text-slate-400"}`}>
                  {copyState === "copied" ? "Pesan tersalin." : copyState === "error" ? "Gagal menyalin. Coba lagi." : ""}
                </p>
                <div className="flex shrink-0 gap-2">
                  <Button type="button" variant="outline" onClick={handleCopy} disabled={!message} className="min-h-[44px] rounded-xl px-4 text-xs font-bold">
                    {copyState === "copied" ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
                    <span>{copyState === "copied" ? "Tersalin" : "Salin"}</span>
                  </Button>
                  <Button
                    type="button"
                    onClick={handleSend}
                    disabled={!message}
                    className="min-h-[44px] rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 focus:ring-emerald-600"
                  >
                    <Send size={16} />
                    <span>Kirim WhatsApp</span>
                  </Button>
                </div>
              </div>
            </section>

            {/* Tabel tarif rute */}
            <section aria-labelledby="rate-table-title" className="overflow-hidden rounded-2xl border border-surface-border bg-surface-card shadow-card">
              <div className="p-4 pb-3">
                <h2 id="rate-table-title" className="text-sm font-extrabold text-brand-navyDark">
                  Tarif Yamato {destination ? `${origin} → ${destination}` : "per ukuran"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">Tarif tunai termasuk pajak. Ukuran = batas P+L+T dalam cm.</p>
              </div>
              {rateTable ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-y border-surface-border bg-surface-base/70 text-left text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      <th scope="col" className="px-4 py-2">Ukuran</th>
                      <th scope="col" className="px-4 py-2">Berat maks.</th>
                      <th scope="col" className="px-4 py-2 text-right">Tarif</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rateTable.map((row) => {
                      const isCurrent = sizing?.ok && sizing.size === row.size;
                      return (
                        <tr key={row.size} className={`border-b border-surface-border last:border-b-0 ${isCurrent ? "bg-brand-cream/80 font-extrabold text-brand-navyDark" : "text-slate-600"}`}>
                          <td className="px-4 py-2 tabular-nums">
                            {row.size}
                            {isCurrent && <span className="ml-2 rounded-full bg-brand-orange px-2 py-0.5 text-[10px] font-extrabold text-white">Paket ini</span>}
                          </td>
                          <td className="px-4 py-2 tabular-nums">{row.maxWeightKg} kg</td>
                          <td className="px-4 py-2 text-right tabular-nums">{row.amountYen !== null ? yen(row.amountYen) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <p className="border-t border-surface-border px-4 py-6 text-center text-sm text-slate-500">
                  Pilih prefektur tujuan untuk melihat tarif semua ukuran.
                </p>
              )}
            </section>

            <p className="px-1 text-[11px] leading-relaxed text-slate-400">
              Tarif Yamato adalah salinan tabel resmi yang diperiksa 13 Oktober 2026 dan bisa berubah.{" "}
              <a
                href="https://www.kuronekoyamato.co.jp/ytc/search/estimate/ichiran.html"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-bold text-brand-navy hover:underline"
              >
                Tabel resmi Yamato <ExternalLink size={11} />
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
