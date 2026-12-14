import React from "react";
import { FlagID, FlagJP, FlagSG, FlagMY, type FlagProps } from "./Flags";
import { CurrencyCode, formatCurrency } from "../../utils/format";

interface PriceDisplayProps {
  amount: number;
  currency?: CurrencyCode;
  showCurrency?: boolean;
  className?: string;
  size?: "sm" | "md" | "lg";
  secondary?: { amount: number; currency: CurrencyCode };
}

const flagComponents: Record<CurrencyCode, React.FC<FlagProps>> = {
  IDR: FlagID,
  JPY: FlagJP,
  SGD: FlagSG,
  MYR: FlagMY,
};

const sizeClasses = {
  sm: "text-xs",
  md: "text-sm",
  lg: "text-base",
};

const flagSizes: Record<string, "sm" | "md"> = {
  sm: "sm",
  md: "sm",
  lg: "md",
};

export function PriceDisplay({
  amount,
  currency = "IDR",
  showCurrency = false,
  className = "",
  size = "md",
  secondary,
}: PriceDisplayProps) {
  const Flag = flagComponents[currency] || FlagID;
  const formatted = formatCurrency(amount, currency) || `¥${amount.toLocaleString()}`;

  return (
    <span className={`inline-flex items-center gap-1.5 ${sizeClasses[size]} font-bold text-slate-800 ${className}`}>
      {showCurrency && <Flag size={flagSizes[size]} />}
      <span>{formatted}</span>
      {secondary && (
        <span className="text-slate-400 font-medium text-[85%] ml-1">
          {formatCurrency(secondary.amount, secondary.currency)}
        </span>
      )}
    </span>
  );
}
