import React from "react";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

interface HeroPageHeaderProps {
  badgeIcon: LucideIcon;
  badgeLabel: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  mobileSubtitle?: string;
  variant?: "navy" | "gradient";
}

/**
 * Compact page header: icon + eyebrow + title on the left, actions on the right.
 * Kept the same props as the former large hero banner so every page picks up
 * the denser layout without changes.
 */
export function HeroPageHeader({
  badgeIcon: Icon,
  badgeLabel,
  title,
  description,
  action,
  mobileSubtitle,
  variant = "navy",
}: HeroPageHeaderProps) {
  const isGradient = variant === "gradient";

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div
          className={`hidden h-9 w-9 shrink-0 place-items-center rounded-[10px] text-white shadow-sm sm:grid ${
            isGradient
              ? "bg-gradient-to-br from-brand-navyDark to-brand-navyLight"
              : "bg-brand-navy"
          }`}
        >
          <Icon size={17} className="text-brand-orangeLight" />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase leading-none tracking-[0.16em] text-brand-orange">
            {badgeLabel}
          </p>
          <h2 className="mt-1 truncate text-lg font-extrabold leading-tight tracking-tight text-brand-navyDark sm:text-xl">
            {title}
          </h2>
          <p className="mt-0.5 truncate text-xs font-medium text-slate-500 sm:hidden">
            {mobileSubtitle ?? description}
          </p>
          <p className="mt-0.5 hidden truncate text-xs font-medium text-slate-500 sm:block" title={description}>
            {description}
          </p>
        </div>
      </div>
      {action && (
        <div className="hidden shrink-0 flex-wrap items-center gap-2 sm:flex">
          {action}
        </div>
      )}
    </motion.div>
  );
}
