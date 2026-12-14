import React from "react";

export function Shimmer({ className = "" }: { className?: string }) {
  return (
    <div className={`animate-pulse bg-slate-100 rounded ${className}`} />
  );
}

export function PageSkeleton() {
  return (
    <div className="w-full min-h-[60vh] flex flex-col items-center justify-center p-4">
      <div className="relative flex items-center justify-center">
        <div className="absolute -inset-2 rounded-full bg-brand-navy/10 blur-md animate-pulse" />
        <div className="w-12 h-12 rounded-full border-4 border-brand-navy/10 border-t-brand-navy animate-spin" />
      </div>
      <p className="mt-4 text-xs font-bold text-slate-400 uppercase tracking-widest animate-pulse">
        Memuat Halaman...
      </p>
    </div>
  );
}

export function OrdersSkeleton() {
  return (
    <div className="min-h-screen bg-surface-base pb-28 font-sans text-slate-800">
      <div className="page-container space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Shimmer className="w-10 h-10 rounded-2xl" />
            <div className="space-y-1.5">
              <Shimmer className="h-6 w-32" />
              <Shimmer className="h-3.5 w-48" />
            </div>
          </div>
          <Shimmer className="h-10 w-28 rounded-input" />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-surface-card rounded-card p-4 border border-surface-border shadow-card space-y-2">
              <div className="flex justify-between items-center">
                <Shimmer className="h-3 w-16" />
                <Shimmer className="h-5 w-5 rounded-full" />
              </div>
              <Shimmer className="h-6 w-20" />
            </div>
          ))}
        </div>

        <div className="bg-surface-card rounded-card p-4 border border-surface-border shadow-card grid grid-cols-1 md:grid-cols-4 gap-3 animate-pulse">
          <div className="md:col-span-2">
            <Shimmer className="h-10 w-full rounded-input" />
          </div>
          <Shimmer className="h-10 w-full rounded-input" />
          <Shimmer className="h-10 w-full rounded-input" />
        </div>

        <div className="bg-surface-card rounded-card border border-surface-border shadow-card overflow-hidden">
          <div className="p-4 border-b border-surface-border flex justify-between items-center bg-slate-50">
            <Shimmer className="h-5 w-24" />
            <Shimmer className="h-8 w-20 rounded-lg" />
          </div>
          <div className="divide-y divide-surface-border">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="p-4 sm:p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 flex-1">
                  <Shimmer className="w-4 h-4 rounded" />
                  <div className="space-y-2 flex-1 max-w-[200px] sm:max-w-xs">
                    <Shimmer className="h-4 w-3/4" />
                    <Shimmer className="h-3 w-1/2" />
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="space-y-1 text-right hidden sm:block">
                    <Shimmer className="h-3.5 w-16 ml-auto" />
                    <Shimmer className="h-3 w-12 ml-auto" />
                  </div>
                  <Shimmer className="h-6 w-20 rounded-full" />
                  <Shimmer className="h-8 w-8 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
