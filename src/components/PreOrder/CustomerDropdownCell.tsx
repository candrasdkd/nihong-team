import React, { useRef, useEffect, useState, useMemo } from "react";
import { Check } from "lucide-react";
import { PreOrder, Customer } from "../../types";

// ─── Customer Dropdown Cell ────────────────────────────────────────────────────

export function CustomerDropdownCell({
  po,
  customers,
  onSelect,
  style,
  isRotated = false,
}: {
  po: PreOrder;
  customers: Customer[];
  onSelect: (customer: Customer) => void;
  style?: React.CSSProperties;
  isRotated?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [coords, setCoords] = useState<{ top: number; left: number; width: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  // Hitung posisi fixed saat buka
  useEffect(() => {
    if (open && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const dropH = 280;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top = spaceBelow >= dropH ? rect.bottom + 4 : rect.top - dropH - 4;
      setCoords({ top, left: rect.left, width: Math.max(rect.width, 240) });
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  // Tutup saat klik di luar
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!containerRef.current?.contains(t) && !dropRef.current?.contains(t)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return customers.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        (c.telpon || "").toLowerCase().includes(q)
    );
  }, [customers, query]);

  const handlePick = (c: Customer) => {
    setOpen(false);
    onSelect(c);
  };

  return (
    <>
      <div ref={containerRef} className="relative">
        {!open ? (
          <div
            onClick={() => setOpen(true)}
            style={style}
            className="cursor-pointer group/cell flex items-center gap-1 min-h-[22px] rounded px-1 py-0.5 hover:bg-rose-50 hover:ring-1 hover:ring-rose-200 transition-all"
            title="Klik untuk ganti pelanggan"
          >
            <span className={isRotated ? "flex-1 truncate font-extrabold text-slate-800" : "flex-1 font-extrabold text-slate-800 break-words whitespace-normal leading-tight block"}>
              {po.namaPelanggan || "—"}
            </span>
          </div>
        ) : (
          <div className="relative w-full">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
              placeholder="Cari pelanggan..."
              style={style}
              className="w-full min-w-0 px-1.5 py-0.5 border-2 border-rose-400 rounded outline-none font-semibold text-slate-800 bg-rose-50/50 focus:bg-white transition-all"
            />

            {/* Local absolute overlay when layout is rotated (cell isRotated is false) */}
            {!isRotated && (
              <div
                ref={dropRef}
                className="absolute left-0 top-full mt-1 w-60 max-h-64 overflow-y-auto bg-white rounded-xl shadow-xl border border-slate-200/80 py-1 z-[99]"
              >
                <div className="px-2.5 py-1 border-b border-slate-100 flex items-center justify-between bg-white">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Pilih Pelanggan</span>
                  <span className="text-[9px] font-bold text-rose-500">{filtered.length} hasil</span>
                </div>
                {filtered.length === 0 ? (
                  <div className="px-2.5 py-2 text-[10px] text-slate-400 font-semibold text-center">Tidak ditemukan</div>
                ) : (
                  filtered.map((c) => {
                    const isActive = c.id === po.idPelanggan;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={(e) => { e.preventDefault(); handlePick(c); }}
                        className={`w-full text-left px-2.5 py-1.5 flex items-center gap-2 hover:bg-rose-50 transition-colors ${isActive ? "bg-rose-50/60" : ""}`}
                      >
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-extrabold shrink-0 ${isActive ? "bg-rose-500 text-white" : "bg-slate-100 text-slate-500"}`}>
                          {c.nama.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-[10px] font-extrabold leading-tight truncate ${isActive ? "text-rose-600" : "text-slate-800"}`}>{c.nama}</p>
                          {c.telpon && <p className="text-[8px] text-slate-400 font-semibold mt-0.5">{c.telpon}</p>}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Fixed portal overlay when layout is vertical (cell isRotated is true) */}
      {isRotated && open && coords && (
        <div
          ref={dropRef}
          style={{ position: "fixed", top: coords.top, left: coords.left, width: coords.width, zIndex: 9999 }}
          className="max-h-72 overflow-y-auto bg-white rounded-2xl shadow-2xl border border-slate-200/80 py-1"
        >
          <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pilih Pelanggan</span>
            <span className="text-[10px] font-bold text-rose-500">{filtered.length} hasil</span>
          </div>
          {filtered.length === 0 ? (
            <div className="px-3 py-3 text-[11px] text-slate-400 font-semibold text-center">Tidak ditemukan</div>
          ) : (
            filtered.map((c) => {
              const isActive = c.id === po.idPelanggan;
              return (
                <button
                  key={c.id}
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); handlePick(c); }}
                  className={`w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-rose-50 transition-colors ${isActive ? "bg-rose-50/60" : ""}`}
                >
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0 ${isActive ? "bg-rose-500 text-white" : "bg-slate-100 text-slate-500"}`}>
                    {c.nama.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-[11px] font-extrabold leading-tight truncate ${isActive ? "text-rose-600" : "text-slate-800"}`}>{c.nama}</p>
                    {c.telpon && <p className="text-[9px] text-slate-400 font-semibold mt-0.5">{c.telpon}</p>}
                  </div>
                  {isActive && <Check size={11} className="text-rose-500 ml-auto shrink-0" strokeWidth={3} />}
                </button>
              );
            })
          )}
        </div>
      )}
    </>
  );
}
