import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { X } from "lucide-react";

// Dialog filter Buku Kas (tipe, kategori, rentang tanggal).
export type LedgerFilterValues = { type: "" | "Masuk" | "Keluar"; category: string; from: string; to: string };

interface FilterModalProps {
  initial: LedgerFilterValues;
  defaults: { from: string; to: string; categories: string[] };
  onApply: (values: LedgerFilterValues) => void;
  onReset: () => void;
  onClose: () => void;
}

export function LedgerFilterModal({ initial, defaults, onApply, onReset, onClose }: FilterModalProps) {
  const [local, setLocal] = useState<LedgerFilterValues>(initial);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-4 sm:p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, y: 50, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 50, scale: 0.95 }}
        className="relative w-full sm:w-[400px] bg-white rounded-2xl shadow-2xl flex flex-col max-h-[90vh]"
      >
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-800">Filter Transaksi</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Tipe Transaksi
            </label>
            <Select
              value={local.type}
              onChange={(e) =>
                setLocal({ ...local, type: e.target.value as LedgerFilterValues["type"] })
              }
              className="w-full h-11 bg-slate-50 border-slate-100 rounded-xl"
            >
              <option value="">Semua</option>
              <option value="Masuk">Pemasukan</option>
              <option value="Keluar">Pengeluaran</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Kategori
            </label>
            <Select
              value={local.category}
              onChange={(e) =>
                setLocal({ ...local, category: e.target.value })
              }
              className="w-full h-11 bg-slate-50 border-slate-100 rounded-xl"
            >
              <option value="">Semua Kategori</option>
              {defaults.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Dari
              </label>
              <Input
                type="date"
                value={local.from}
                onChange={(e) => setLocal({ ...local, from: e.target.value })}
                className="w-full text-sm h-11 bg-slate-50 border-slate-100 rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Sampai
              </label>
              <Input
                type="date"
                value={local.to}
                onChange={(e) => setLocal({ ...local, to: e.target.value })}
                className="w-full text-sm h-11 bg-slate-50 border-slate-100 rounded-xl"
              />
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-100 bg-slate-50/50 rounded-b-2xl flex gap-3">
          <Button variant="ghost" onClick={onReset} className="flex-1 text-slate-500 hover:bg-slate-100">
            Reset
          </Button>
          <Button
            onClick={() => onApply(local)}
            className="flex-[2] bg-slate-900 text-white hover:bg-slate-800"
          >
            Terapkan Filter
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
