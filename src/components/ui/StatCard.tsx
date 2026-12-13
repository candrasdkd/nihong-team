import React from "react";
import { TrendingUp, TrendingDown } from "lucide-react";

export interface StatCardProps {
  label: string;
  value: string | number;
  sub?: string;
  fallbackSub?: string;
  icon: React.ElementType;
  trend?: number;
  index?: number;
  className?: string;
  tone?: "navy" | "orange" | "emerald" | "violet";
  badge?: string;
  live?: boolean;
}

const TONES = {
  navy: {
    gradientBar: "from-brand-navy to-brand-navyLight",
    glow: "bg-sky-500/10",
    iconBox: "bg-brand-mist text-brand-navy shadow-none",
    badge: "bg-slate-100 text-slate-700 border-slate-200/80",
    watermark: "text-brand-navy",
    hoverBorder: "hover:border-brand-navy/30",
  },
  emerald: {
    gradientBar: "from-emerald-600 via-emerald-500 to-teal-400",
    glow: "bg-emerald-500/12",
    iconBox: "bg-gradient-to-br from-emerald-600 to-teal-500 text-white shadow-emerald-500/25",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    watermark: "text-emerald-900",
    hoverBorder: "hover:border-emerald-500/35",
  },
  orange: {
    gradientBar: "from-brand-orange via-orange-500 to-amber-400",
    glow: "bg-amber-500/15",
    iconBox: "bg-gradient-to-br from-brand-orange to-amber-500 text-white shadow-orange-500/25",
    badge: "bg-orange-50 text-orange-700 border-orange-200/80",
    watermark: "text-orange-950",
    hoverBorder: "hover:border-brand-orange/35",
  },
  violet: {
    gradientBar: "from-violet-600 via-violet-500 to-indigo-400",
    glow: "bg-violet-500/12",
    iconBox: "bg-gradient-to-br from-violet-600 to-purple-500 text-white shadow-purple-500/25",
    badge: "bg-violet-50 text-violet-700 border-violet-200/80",
    watermark: "text-violet-950",
    hoverBorder: "hover:border-violet-500/35",
  },
};

function FormattedValue({ value }: { value: string | number }) {
  if (typeof value !== "string") {
    return <span>{value}</span>;
  }

  // Parse IDR format: e.g. "Rp 419.508.898" or "-Rp 200.000"
  const idrMatch = value.match(/^([+-]?)\s*Rp\s*(.+)$/);
  if (idrMatch) {
    const sign = idrMatch[1];
    const amount = idrMatch[2];
    const isNegative = sign === "-";
    return (
      <span className="inline-flex items-baseline tracking-tight">
        {sign && <span className={isNegative ? "text-rose-600 font-black mr-0.5" : "mr-0.5 font-black"}>{sign}</span>}
        <span className="text-[10px] sm:text-xs font-extrabold text-slate-400 mr-0.5 uppercase">Rp</span>
        <span className={isNegative ? "text-rose-600" : "text-brand-navyDark"}>{amount}</span>
      </span>
    );
  }

  // Parse JPY format: e.g. "¥10.000" or "-¥1.000"
  const jpyMatch = value.match(/^([+-]?)\s*¥\s*(.+)$/);
  if (jpyMatch) {
    const sign = jpyMatch[1];
    const amount = jpyMatch[2];
    const isNegative = sign === "-";
    return (
      <span className="inline-flex items-baseline tracking-tight">
        {sign && <span className={isNegative ? "text-rose-600 font-black mr-0.5" : "mr-0.5 font-black"}>{sign}</span>}
        <span className="text-[10px] sm:text-xs font-extrabold text-slate-400 mr-0.5">¥</span>
        <span className={isNegative ? "text-rose-600" : "text-brand-navyDark"}>{amount}</span>
      </span>
    );
  }

  return <span>{value}</span>;
}

export function StatCard({
  label,
  value,
  sub,
  fallbackSub,
  icon: Icon,
  trend,
  className = "",
  tone = "navy",
  badge,
  live,
}: StatCardProps) {
  const pos = trend === undefined || trend >= 0;
  const palette = TONES[tone] || TONES.navy;
  const displaySub = sub || fallbackSub;

  return (
    <div
      className={`group relative flex flex-col justify-between overflow-hidden rounded-[14px] border border-slate-200/80 bg-white p-3 shadow-[0_1px_3px_rgba(11,37,69,0.05)] transition-all duration-200 hover:shadow-[0_8px_20px_-6px_rgba(11,37,69,0.12)] sm:p-3.5 ${palette.hoverBorder} ${className}`}
    >
      {/* Top accent line */}
      <div className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${palette.gradientBar}`} />

      {/* Header: Icon + Badge / Trend */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] shadow-sm ${palette.iconBox}`}
        >
          <Icon size={14} strokeWidth={2.3} />
        </div>

        <div className="flex min-w-0 items-center gap-1">
          {trend !== undefined && (
            <div
              className={`flex shrink-0 items-center gap-0.5 rounded-full border px-1.5 py-px text-[9px] font-bold ${
                pos
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-red-200 bg-red-50 text-red-600"
              }`}
            >
              {pos ? <TrendingUp size={9} /> : <TrendingDown size={9} />}
              {Math.abs(trend).toFixed(1)}%
            </div>
          )}

          {badge && (
            <div
              className={`inline-flex min-w-0 items-center gap-1 rounded-full border px-1.5 py-px text-[9px] font-bold ${palette.badge}`}
              title={badge}
            >
              {live && (
                <span className="relative flex h-1.5 w-1.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-orange opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand-orange" />
                </span>
              )}
              <span className="truncate">{badge}</span>
            </div>
          )}
        </div>
      </div>

      <p className="relative z-10 mt-2 truncate text-[10px] font-extrabold uppercase tracking-[0.1em] text-slate-400" title={label}>
        {label}
      </p>

      {/* Primary Value */}
      <div
        className="relative z-10 mt-0.5 truncate text-lg font-black leading-tight tracking-tight text-brand-navyDark sm:text-xl"
        title={String(value)}
      >
        <FormattedValue value={value} />
      </div>

      {/* Subtitle */}
      {displaySub && (
        <div className="relative z-10 mt-1">
          {sub && (sub.startsWith("¥") || sub.startsWith("-¥") || sub.startsWith("Rp")) ? (
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700">
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Valuta lain</span>
              <span className="truncate font-extrabold text-brand-navy">{sub}</span>
            </div>
          ) : (
            <p className="truncate text-[11px] font-medium text-slate-500" title={displaySub}>
              {displaySub}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
