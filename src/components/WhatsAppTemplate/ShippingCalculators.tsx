// Kalkulator ongkir domestik Jepang di halaman Template WA.
// State disimpan di halaman (lihat hook di bawah) agar isian tetap ada saat berpindah template.
import { useMemo, useState } from "react";
import { Calculator, Mail } from "lucide-react";
import { Button } from "../ui/Button";
import SearchableSelect from "../ui/SearchableSelect";
import {
  estimateYamatoByRouteAndWeight,
  YAMATO_PREFECTURES,
  type YamatoPrefecture,
} from "../../utils/yamato";

const YAMATO_PREFECTURE_OPTIONS = YAMATO_PREFECTURES.map((prefecture) => ({
  label: prefecture,
  value: prefecture,
}));

export const LETTER_PACK_OPTIONS = {
  light: { label: "Letter Pack Light", priceYen: 430, delivery: "Dikirim ke kotak surat" },
  plus: { label: "Letter Pack Plus", priceYen: 600, delivery: "Diantar langsung, perlu tanda terima" },
} as const;

export function useYamatoCalculatorState() {
  const [origin, setOrigin] = useState<YamatoPrefecture>("Osaka");
  const [destination, setDestination] = useState<YamatoPrefecture | "">("");
  const [weight, setWeight] = useState("");
  return { origin, setOrigin, destination, setDestination, weight, setWeight };
}

export function useLetterPackCalculatorState() {
  const [type, setType] = useState<keyof typeof LETTER_PACK_OPTIONS>("light");
  const [weight, setWeight] = useState("");
  const [thickness, setThickness] = useState("");
  return { type, setType, weight, setWeight, thickness, setThickness };
}

type CalculatorProps<S> = {
  state: S;
  /** Mengganti isi pesan dengan teks estimasi. */
  onInsert: (text: string) => void;
};

export function YamatoCalculator({ state, onInsert }: CalculatorProps<ReturnType<typeof useYamatoCalculatorState>>) {
  const {
    origin: yamatoOrigin,
    setOrigin: setYamatoOrigin,
    destination: yamatoDestination,
    setDestination: setYamatoDestination,
    weight: yamatoWeight,
    setWeight: setYamatoWeight,
  } = state;

  // Yamato calculation
  const yamatoWeightKg = Number(yamatoWeight);
  const yamatoEstimate = useMemo(() => {
    if (!yamatoDestination || !yamatoWeight.trim()) return null;
    return estimateYamatoByRouteAndWeight(yamatoOrigin, yamatoDestination, yamatoWeightKg);
  }, [yamatoDestination, yamatoOrigin, yamatoWeight, yamatoWeightKg]);

  const handleInsertYamatoEstimate = () => {
    if (!yamatoEstimate || !yamatoDestination) return;

    const formattedWeight = new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 2,
    }).format(yamatoWeightKg);
    const formattedYen = new Intl.NumberFormat("id-ID").format(yamatoEstimate.amountYen);
    onInsert(
      `Halo Kak! Berikut perkiraan biaya pengiriman domestik Jepang menggunakan Yamato:\n\n` +
      `📍 Rute: ${yamatoOrigin} → ${yamatoDestination}\n` +
      `⚖️ Berat paket: ${formattedWeight} kg\n` +
      `📦 Ukuran minimum berdasarkan berat: ${yamatoEstimate.size} (maks. ${yamatoEstimate.maxWeightKg} kg)\n` +
      `🚚 Estimasi ongkir Yamato: *¥${formattedYen}*\n\n` +
      `Estimasi ini memakai tarif tunai Yamato dan ukuran minimum berdasarkan berat saja. Ukuran final ditentukan dari dimensi dan berat paket, sehingga ongkir dapat berubah setelah paket diukur. Biaya ini belum termasuk tarif handcarry.`,
    );
  };

  return (
    <section
      aria-labelledby="yamato-calculator-title"
      className="space-y-4 rounded-2xl border border-brand-navy/10 bg-white p-4 shadow-sm sm:p-4"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-mist text-brand-navy">
          <Calculator size={19} />
        </span>
        <div>
          <h2 id="yamato-calculator-title" className="text-sm font-extrabold text-brand-navyDark">
            Hitung estimasi ongkir Yamato
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Isi prefektur asal, tujuan, dan berat paket untuk melihat tarif otomatis.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <SearchableSelect
            label="Prefektur asal"
            value={yamatoOrigin}
            onChange={(value) => setYamatoOrigin(value as YamatoPrefecture)}
            options={YAMATO_PREFECTURE_OPTIONS}
            placeholder="Cari atau pilih prefektur"
            buttonClassName="min-h-[46px] rounded-xl"
          />
        </div>
        <div>
          <SearchableSelect
            label="Prefektur tujuan"
            value={yamatoDestination}
            onChange={(value) => setYamatoDestination(value as YamatoPrefecture)}
            options={YAMATO_PREFECTURE_OPTIONS}
            placeholder="Cari atau pilih prefektur"
            buttonClassName="min-h-[46px] rounded-xl"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="yamato-weight" className="mb-1.5 block text-sm font-bold text-slate-600">
            Berat paket (kg)
          </label>
          <input
            id="yamato-weight"
            type="number"
            inputMode="decimal"
            min="0.1"
            max="30"
            step="0.1"
            value={yamatoWeight}
            onChange={(event) => setYamatoWeight(event.target.value)}
            placeholder="Contoh: 1.5"
            className="min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-orange/60 focus:ring-2 focus:ring-brand-orange/15"
          />
        </div>
      </div>

      <div
        aria-live="polite"
        className={`rounded-xl border p-3.5 ${
          yamatoEstimate ? "border-emerald-200 bg-emerald-50/70" : "border-surface-border bg-surface-base/70"
        }`}
      >
        {yamatoEstimate ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-600">
                Estimasi ongkir Yamato · tarif tunai, termasuk pajak
              </p>
              <p className="mt-1 text-2xl font-black tracking-tight text-brand-navyDark">
                ¥{new Intl.NumberFormat("id-ID").format(yamatoEstimate.amountYen)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {yamatoOrigin} → {yamatoDestination} · minimum ukuran {yamatoEstimate.size} berdasarkan berat
              </p>
            </div>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              Estimasi
            </span>
          </div>
        ) : yamatoWeight.trim() && (!Number.isFinite(yamatoWeightKg) || yamatoWeightKg <= 0) ? (
          <p className="text-sm leading-relaxed text-rose-700">Masukkan berat paket lebih dari 0 kg.</p>
        ) : yamatoWeightKg > 30 ? (
          <p className="text-sm leading-relaxed text-rose-700">
            Kalkulator standar ini untuk paket sampai 30 kg. Untuk paket lebih berat, cek layanan Yamato khusus.
          </p>
        ) : !yamatoDestination ? (
          <p className="text-sm leading-relaxed text-slate-600">Pilih prefektur tujuan untuk menghitung ongkir.</p>
        ) : !yamatoWeight.trim() ? (
          <p className="text-sm leading-relaxed text-slate-600">Masukkan berat paket untuk menghitung ongkir.</p>
        ) : (
          <p className="text-sm leading-relaxed text-slate-600">
            Tarif untuk rute ini belum tersedia di kalkulator. Silakan periksa tabel resmi Yamato.
          </p>
        )}
      </div>

      <Button
        type="button"
        onClick={handleInsertYamatoEstimate}
        disabled={!yamatoEstimate}
        className="min-h-[48px] w-full bg-brand-navy px-4 text-sm hover:bg-brand-navyDark"
      >
        Masukkan estimasi ke pesan
      </Button>
    </section>
  );
}

export function LetterPackCalculator({ state, onInsert }: CalculatorProps<ReturnType<typeof useLetterPackCalculatorState>>) {
  const {
    type: letterPackType,
    setType: setLetterPackType,
    weight: letterPackWeight,
    setWeight: setLetterPackWeight,
    thickness: letterPackThickness,
    setThickness: setLetterPackThickness,
  } = state;

  // Letterpack calculation
  const letterPackWeightKg = Number(letterPackWeight);
  const letterPackThicknessCm = Number(letterPackThickness);
  const letterPackWeightValid =
    letterPackWeight.trim() !== "" &&
    Number.isFinite(letterPackWeightKg) &&
    letterPackWeightKg > 0 &&
    letterPackWeightKg <= 4;
  const letterPackThicknessValid =
    letterPackType === "plus" ||
    (letterPackThickness.trim() !== "" &&
      Number.isFinite(letterPackThicknessCm) &&
      letterPackThicknessCm > 0 &&
      letterPackThicknessCm <= 3);
  const canEstimateLetterPack = letterPackWeightValid && letterPackThicknessValid;

  const handleInsertLetterPackEstimate = () => {
    if (!canEstimateLetterPack) return;

    const option = LETTER_PACK_OPTIONS[letterPackType];
    const formattedWeight = new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 2,
    }).format(letterPackWeightKg);
    const formattedYen = new Intl.NumberFormat("id-ID").format(option.priceYen);
    const thicknessLine =
      letterPackType === "light"
        ? `\n📏 Ketebalan paket: ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(letterPackThicknessCm)} cm`
        : "";
    onInsert(
      `Halo Kak! Berikut perkiraan biaya pengiriman domestik Jepang menggunakan Japan Post Letter Pack:\n\n` +
      `📮 Jenis: ${option.label} · ${option.delivery}\n` +
      `⚖️ Berat paket: ${formattedWeight} kg${thicknessLine}\n` +
      `🚚 Ongkir domestik: *¥${formattedYen}* (tarif tetap seluruh Jepang)\n\n` +
      `Letter Pack hanya berlaku untuk pengiriman domestik di Jepang dan menggunakan amplop khusus Japan Post. Biaya ini belum termasuk tarif handcarry.`,
    );
  };

  return (
    <section
      aria-labelledby="letterpack-calculator-title"
      className="space-y-4 rounded-2xl border border-brand-navy/10 bg-white p-4 shadow-sm sm:p-4"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-mist text-brand-navy">
          <Mail size={19} />
        </span>
        <div>
          <h2 id="letterpack-calculator-title" className="text-sm font-extrabold text-brand-navyDark">
            Hitung ongkir Letter Pack
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Tarif tetap untuk seluruh Jepang, jadi tidak perlu mengisi rute.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(["light", "plus"] as const).map((type) => {
          const option = LETTER_PACK_OPTIONS[type];
          const isSelected = letterPackType === type;
          return (
            <button
              key={type}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setLetterPackType(type)}
              className={`flex min-h-[60px] items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                isSelected
                  ? "border-brand-orange/60 bg-brand-cream ring-2 ring-brand-orange/10"
                  : "border-surface-border bg-white hover:border-slate-300"
              }`}
            >
              <span>
                <span className="block text-sm font-bold text-brand-navyDark">{option.label}</span>
                <span className="mt-1 block text-xs text-slate-500">{option.delivery}</span>
              </span>
              <span className="shrink-0 text-base font-extrabold text-brand-navyDark">
                ¥{new Intl.NumberFormat("id-ID").format(option.priceYen)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className={letterPackType === "plus" ? "sm:col-span-2" : ""}>
          <label htmlFor="letterpack-weight" className="mb-1.5 block text-sm font-bold text-slate-600">
            Berat paket (kg)
          </label>
          <input
            id="letterpack-weight"
            type="number"
            inputMode="decimal"
            min="0.1"
            max="4"
            step="0.1"
            value={letterPackWeight}
            onChange={(event) => setLetterPackWeight(event.target.value)}
            placeholder="Maksimal 4 kg"
            className="min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-orange/60 focus:ring-2 focus:ring-brand-orange/15"
          />
        </div>
        {letterPackType === "light" && (
          <div>
            <label htmlFor="letterpack-thickness" className="mb-1.5 block text-sm font-bold text-slate-600">
              Ketebalan paket (cm)
            </label>
            <input
              id="letterpack-thickness"
              type="number"
              inputMode="decimal"
              min="0.1"
              max="3"
              step="0.1"
              value={letterPackThickness}
              onChange={(event) => setLetterPackThickness(event.target.value)}
              placeholder="Maksimal 3 cm"
              className="min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-orange/60 focus:ring-2 focus:ring-brand-orange/15"
            />
          </div>
        )}
      </div>

      <div
        aria-live="polite"
        className={`rounded-xl border p-3.5 ${
          canEstimateLetterPack ? "border-emerald-200 bg-emerald-50/70" : "border-surface-border bg-surface-base/70"
        }`}
      >
        {letterPackWeight.trim() === "" ? (
          <p className="text-sm leading-relaxed text-slate-600">
            Masukkan berat paket untuk memeriksa kelayakan dan menampilkan tarif.
          </p>
        ) : !Number.isFinite(letterPackWeightKg) || letterPackWeightKg <= 0 ? (
          <p className="text-sm leading-relaxed text-rose-700">Masukkan berat paket lebih dari 0 kg.</p>
        ) : letterPackWeightKg > 4 ? (
          <p className="text-sm leading-relaxed text-rose-700">Letter Pack hanya menerima paket sampai 4 kg.</p>
        ) : letterPackType === "light" && letterPackThickness.trim() === "" ? (
          <p className="text-sm leading-relaxed text-slate-600">
            Masukkan ketebalan paket untuk mengecek Letter Pack Light.
          </p>
        ) : letterPackType === "light" && (!Number.isFinite(letterPackThicknessCm) || letterPackThicknessCm <= 0) ? (
          <p className="text-sm leading-relaxed text-rose-700">Masukkan ketebalan paket lebih dari 0 cm.</p>
        ) : letterPackType === "light" && letterPackThicknessCm > 3 ? (
          <p className="text-sm leading-relaxed text-rose-700">
            Paket lebih dari 3 cm tidak memenuhi batas Letter Pack Light. Coba Letter Pack Plus.
          </p>
        ) : (
          <div>
            <p className="text-xs font-semibold text-slate-600">
              Estimasi ongkir domestik Jepang · tarif tetap seluruh Jepang
            </p>
            <p className="mt-1 text-2xl font-black tracking-tight text-brand-navyDark">
              ¥{new Intl.NumberFormat("id-ID").format(LETTER_PACK_OPTIONS[letterPackType].priceYen)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {LETTER_PACK_OPTIONS[letterPackType].label} · berat{" "}
              {new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(letterPackWeightKg)} kg
            </p>
          </div>
        )}
      </div>

      <Button
        type="button"
        onClick={handleInsertLetterPackEstimate}
        disabled={!canEstimateLetterPack}
        className="min-h-[48px] w-full bg-brand-navy px-4 text-sm hover:bg-brand-navyDark"
      >
        Masukkan estimasi ke pesan
      </Button>
    </section>
  );
}
