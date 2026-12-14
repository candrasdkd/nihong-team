import React, { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { X, Check } from "lucide-react";
import { PreOrder, Customer } from "../../types";

// ─── Customer Picker Modal (Spacious rotated picker for landscape mode) ───────

export function CustomerPickerModal({
  po,
  customers,
  onSelect,
  onClose,
}: {
  po: PreOrder;
  customers: Customer[];
  onSelect: (customer: Customer) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return customers.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        (c.telpon || "").toLowerCase().includes(q)
    );
  }, [customers, query]);
  const handleBackdropClick = (e: React.MouseEvent) => {
    const activeEl = document.activeElement;
    const isInputActive = activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
    if (isInputActive) {
      if (activeEl instanceof HTMLElement) {
        activeEl.blur();
      }
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 select-none">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={handleBackdropClick} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="relative bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-xl max-h-[48vh] flex flex-col overflow-hidden z-10"
      >
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div>
            <h4 className="font-extrabold text-slate-800 text-xs">Pilih Pelanggan</h4>
            <p className="text-[9px] text-slate-400 font-semibold">Cari dan pilih untuk booking ini</p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <X size={14} />
          </button>
        </div>

        {/* Search */}
        <div className="p-3 border-b border-slate-50">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama atau nomor telepon..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-rose-400 outline-none text-xs font-semibold text-slate-800 focus:bg-white"
            inputMode="none"
          />
        </div>

        {/* Grid customer list (2 columns to fit horizontal viewport) */}
        <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 gap-2 content-start pb-20">
          {filtered.length === 0 ? (
            <div className="col-span-2 py-5 text-center text-xs text-slate-400 font-semibold">
              Tidak ditemukan
            </div>
          ) : (
            filtered.map((c) => {
              const isActive = c.id === po.idPelanggan;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelect(c);
                    onClose();
                  }}
                  className={`text-left p-2.5 rounded-xl border flex items-center gap-2.5 transition-all hover:bg-rose-50/50 hover:border-rose-100 ${isActive ? "border-rose-300 bg-rose-50/30" : "border-slate-100 bg-slate-50/30"
                    }`}
                >
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${isActive ? "bg-rose-500 text-white" : "bg-slate-200 text-slate-600"}`}>
                    {c.nama.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-extrabold leading-tight truncate ${isActive ? "text-rose-600" : "text-slate-800"}`}>{c.nama}</p>
                    {c.telpon && <p className="text-[9px] text-slate-400 font-semibold mt-0.5">{c.telpon}</p>}
                  </div>
                  {isActive && <Check size={11} className="text-rose-500 shrink-0 ml-auto" strokeWidth={3} />}
                </button>
              );
            })
          )}
        </div>
      </motion.div>
    </div>
  );
}
