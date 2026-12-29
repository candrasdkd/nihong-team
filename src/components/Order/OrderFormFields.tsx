// Elemen kecil yang dipakai bersama oleh form pesanan dan kalkulator harganya.
import type { ElementType, ReactNode } from "react";
import { Plus } from "lucide-react";
import type { PricingCurrency, PricingRoute } from "../../utils/orderPricing";

export const FORM_LABEL = "mb-1.5 block text-sm font-medium text-slate-700";
/** Huruf 16px di HP supaya Safari iOS tidak memperbesar layar saat kolom diketuk. */
export const FORM_FIELD =
  "h-11 w-full min-w-0 rounded-input border border-surface-border bg-white px-3 !text-base text-slate-800 placeholder:text-slate-400 focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/20 sm:!text-sm";

const SECTION_TONES = {
  navy: "bg-brand-mist text-brand-navyLight",
  orange: "bg-brand-cream text-brand-orange",
  sky: "bg-sky-50 text-sky-700",
  amber: "bg-amber-50 text-amber-600",
  emerald: "bg-emerald-50 text-emerald-600",
  rose: "bg-rose-50 text-rose-600",
};
export type SectionTone = keyof typeof SECTION_TONES;

/** Kotak ikon berwarna di depan judul bagian; tiap bagian punya warna tetap supaya cepat dikenali. */
export function SectionIcon({ icon: Icon, tone }: { icon: ElementType; tone: SectionTone }) {
  return (
    <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${SECTION_TONES[tone]}`}>
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

export function FormSection({ title, icon, tone, hint, action, children }: { title: string; icon: ElementType; tone: SectionTone; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-slate-100 pt-5">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <SectionIcon icon={icon} tone={tone} />
          <h4 className="text-sm font-semibold text-brand-navy">
            {title}
            {hint && <span className="ml-2 font-normal text-slate-500">{hint}</span>}
          </h4>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function AddItemButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-input bg-brand-cream px-3.5 text-sm font-semibold text-orange-700 transition-colors hover:bg-orange-100">
      <Plus className="h-4 w-4" aria-hidden /> Tambah barang
    </button>
  );
}

/** Garis kuning untuk kolom modal yang belum diisi. */
export const MISSING_COST_FIELD = `${FORM_FIELD} !border-amber-400`;

/** Pengingat modal barang kosong; `count` diisi kalau barangnya lebih dari satu. */
export function MissingItemCostNote({ count, className = "" }: { count?: number; className?: string }) {
  return (
    <p className={`text-xs leading-5 text-amber-700 ${className}`}>
      {count ? `Modal ${count} barang belum diisi` : "Modal belum diisi"}, dianggap sama dengan harga tagih.
    </p>
  );
}

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
  /** Baris kedua, misalnya nilai kurs. */
  sub?: string;
  /** Warna saat dipilih; bawaannya biru tua. */
  activeClass?: string;
}

/** Satu gaya untuk semua pilihan di form pesanan. */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  disabled = false,
  className = "",
  "aria-label": ariaLabel,
}: {
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
  "aria-label": string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className={`flex rounded-input bg-brand-mist p-0.5 ${disabled ? "opacity-70" : ""} ${className}`}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`min-h-10 min-w-10 flex-1 rounded-lg px-2 text-sm font-medium transition-colors ${
              active ? `shadow-sm ${option.activeClass || "bg-brand-navy text-white"}` : "text-slate-600 enabled:hover:text-brand-navy"
            } ${option.sub ? "py-1.5" : ""}`}
          >
            <span className="block whitespace-nowrap leading-tight">{option.label}</span>
            {option.sub && <span className={`mt-0.5 block truncate text-xs font-normal tabular-nums ${active ? "text-white/75" : "text-slate-500"}`}>{option.sub}</span>}
          </button>
        );
      })}
    </div>
  );
}

const CURRENCY_OPTIONS: SegmentOption<PricingCurrency>[] = [
  { value: "JPY", label: "¥" },
  { value: "IDR", label: "Rp" },
];

export function CurrencyToggle({ value, onChange, label, className }: { value: PricingCurrency; onChange: (value: PricingCurrency) => void; label: string; className?: string }) {
  return <Segmented aria-label={label} value={value} options={CURRENCY_OPTIONS} onChange={onChange} className={`shrink-0 ${className || ""}`} />;
}

const ROUTE_OPTIONS: SegmentOption<PricingRoute>[] = [
  { value: "JEPANG - INDO", label: "Jepang → Indo" },
  { value: "INDO - JEPANG", label: "Indo → Jepang" },
  { value: "Lainnya", label: "Lainnya" },
];

/** Arah kiriman; "Lainnya" membuka kolom nama rute bebas. */
export function RouteField({ value, onChange, customText, onCustomTextChange }: { value: PricingRoute; onChange: (value: PricingRoute) => void; customText: string; onCustomTextChange: (text: string) => void }) {
  return (
    <div>
      <span className={FORM_LABEL}>Arah</span>
      <Segmented aria-label="Arah" value={value} options={ROUTE_OPTIONS} onChange={onChange} />
      {value === "Lainnya" && (
        <input
          value={customText}
          onChange={(e) => onCustomTextChange(e.target.value)}
          placeholder="Nama rute, mis. SINGAPURA - INDO"
          aria-label="Nama rute"
          className={`mt-2 ${FORM_FIELD}`}
        />
      )}
    </div>
  );
}
