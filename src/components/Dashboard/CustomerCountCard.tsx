import { ChevronRight, Users } from "lucide-react";

/** `count` null = jumlah pelanggan gagal dimuat. */
export function CustomerCountCard({ loading, count, onOpen }: { loading: boolean; count: number | null; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="group flex min-h-[60px] w-full items-center gap-2.5 rounded-card border border-sky-200 bg-sky-50 px-4 text-left shadow-card transition-colors hover:border-sky-300 hover:bg-sky-100/70">
      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-sky-700"><Users className="h-[18px] w-[18px]" /></span>
      <span className="flex-1 text-sm font-semibold text-brand-navy">Pelanggan</span>
      {loading
        ? <span role="status" className="text-sm text-sky-900">Memuat...</span>
        : count === null
          ? <span className="text-sm text-sky-900">Gagal dimuat</span>
          : <span className="text-xl font-bold tracking-tight text-brand-navy">{count.toLocaleString("id-ID")}</span>}
      <ChevronRight aria-hidden className="h-4 w-4 text-sky-700 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
