import { forwardRef } from "react";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "success";
type Size = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  isLoading?: boolean;
}

function cn(...classes: (string | undefined | null | false)[]) {
  return classes.filter(Boolean).join(" ");
}

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-input font-bold transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] min-h-[44px] sm:min-h-0";

const VARIANTS: Record<Variant, string> = {
  primary:   "bg-brand-orange text-white hover:bg-[#DC571A] focus:ring-brand-orange shadow-[0_4px_12px_rgba(242,101,34,0.2)]",
  secondary: "bg-brand-navy text-white hover:bg-brand-navyLight focus:ring-brand-navy shadow-[0_4px_12px_rgba(11,37,69,0.14)]",
  outline:   "border border-surface-border bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 focus:ring-slate-300",
  ghost:     "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:ring-slate-300",
  danger:    "bg-red-600 text-white hover:bg-red-700 focus:ring-red-500 shadow-sm",
  success:   "bg-emerald-600 text-white hover:bg-emerald-700 focus:ring-emerald-500 shadow-sm",
};

const SIZES: Record<Size, string> = {
  sm:   "h-8 px-2.5 text-xs gap-1.5",
  md:   "h-11 sm:h-9 px-3.5 text-sm gap-1.5",
  lg:   "h-11 px-6 text-sm",
  icon: "h-11 w-11 sm:h-9 sm:w-9 p-2",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", isLoading = false, children, disabled, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      className={cn(BASE, VARIANTS[variant], SIZES[size], className)}
      {...props}
    >
      {isLoading && (
        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      )}
      {children}
    </button>
  ),
);

Button.displayName = "Button";
