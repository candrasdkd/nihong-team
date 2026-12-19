import { useState } from "react";
import { motion } from "framer-motion";
import { Plus, X } from "lucide-react";
import { PreOrder, PreOrderItem } from "../../types";
import { BookingProductShare } from "./BookingProductShare";

// ─── Items Edit Modal ──────────────────────────────────────────────────────

export function ItemsEditModal({
  po,
  onClose,
  onSaveItems,
  isRotated = false,
  canShare = false,
}: {
  po: PreOrder;
  onClose: () => void;
  onSaveItems: (poId: string, items: PreOrderItem[], baseItems: PreOrderItem[]) => Promise<void>;
  isRotated?: boolean;
  canShare?: boolean;
}) {
  const [localItems, setLocalItems] = useState<PreOrderItem[]>(() =>
    po.items.map((i) => ({ ...i }))
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  // Daftar saat modal dibuka; dipakai untuk mendeteksi perubahan dari pelanggan.
  const [baseItems] = useState<PreOrderItem[]>(() => po.items.map((i) => ({ ...i })));
  const isReadOnly = po.status === "Selesai";

  const addItem = () => {
    setLocalItems((prev) => [...prev, { namaBarang: "", checked: false }]);
  };

  const removeItem = (idx: number) => {
    setLocalItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateName = (idx: number, val: string) => {
    setLocalItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, namaBarang: val } : item))
    );
  };

  const toggleCheck = (idx: number) => {
    setLocalItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, checked: !item.checked } : item))
    );
  };

  const handleSave = async () => {
    const cleaned = localItems.filter((i) => i.namaBarang.trim() !== "");
    setSaving(true);
    setSaveError("");
    try {
      await onSaveItems(po.id, cleaned, baseItems);
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Gagal menyimpan daftar barang.");
    } finally {
      setSaving(false);
    }
  };

  const checkedCount = localItems.filter((i) => i.checked).length;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={isReadOnly ? onClose : undefined} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className={`relative bg-white rounded-2xl shadow-2xl border border-slate-100 flex flex-col transition-all overflow-hidden z-10 ${isRotated
          ? "max-w-2xl w-[95%] max-h-[48vh]"
          : "max-w-md w-full max-h-[90vh]"
          }`}
      >
        {/* Header */}
        <div className="px-4 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div>
            <h3 className="font-extrabold text-slate-800 text-sm">Daftar Titipan Barang</h3>
            <p className="text-[10px] text-slate-400 font-semibold mt-0.5">
              <span className="text-rose-600 font-bold">{po.namaPelanggan}</span>
              {" — "}{localItems.filter(i => i.checked).length}/{localItems.length} selesai
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Info row */}
        <div className="px-4 pt-3 pb-1">
          <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-100 text-[10px]">
            <div>
              <span className="text-[9px] text-slate-400 uppercase tracking-wider block">PIC / Jastiper</span>
              <span className="text-slate-800 font-extrabold">{po.namaJastiper || "—"}</span>
            </div>
            <div>
              <span className="text-[9px] text-slate-400 uppercase tracking-wider block">Total Berat</span>
              <span className="text-rose-600 font-extrabold">{po.totalKg.toFixed(1)} Kg</span>
            </div>
          </div>
        </div>

        {canShare && <BookingProductShare bookingId={po.id} />}

        {/* Items list */}
        <div className="px-4 py-3 flex-1 overflow-y-auto">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
              Checklist Barang
            </p>
            {!isReadOnly && (
              <button
                onClick={addItem}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[10px] font-extrabold border border-rose-100 transition-all active:scale-95"
              >
                <Plus size={11} strokeWidth={3} />
                Tambah Barang
              </button>
            )}
          </div>

          {localItems.length === 0 && (
            <div className="py-4 text-center text-[11px] text-slate-400 font-semibold bg-slate-50/50 rounded-2xl border border-slate-100">
              Belum ada barang. Klik "+ Tambah Barang" untuk mulai.
            </div>
          )}

          <div className={isRotated ? "grid grid-cols-2 gap-x-4 gap-y-1 pb-16" : "space-y-1.5"}>
            {localItems.map((item, idx) => (
              <div
                key={idx}
                className={`flex items-center gap-2 py-1 px-2 rounded-xl transition-colors ${isReadOnly ? "bg-slate-50/40" : "hover:bg-slate-50"
                  }`}
              >
                <input
                  type="checkbox"
                  checked={!!item.checked}
                  onChange={() => toggleCheck(idx)}
                  disabled={isReadOnly}
                  className="rounded border-slate-300 text-rose-500 focus:ring-rose-400 w-4 h-4 shrink-0 cursor-pointer"
                />
                {isReadOnly ? (
                  <span className={`text-xs font-semibold flex-1 ${item.checked ? "line-through text-slate-400" : "text-slate-700"
                    }`}>{item.namaBarang}</span>
                ) : (
                  <input
                    type="text"
                    value={item.namaBarang}
                    onChange={(e) => updateName(idx, e.target.value)}
                    placeholder="Nama barang..."
                    autoFocus={idx === localItems.length - 1 && item.namaBarang === ""}
                    className={`flex-1 text-xs font-semibold bg-transparent outline-none border-b border-transparent focus:border-rose-300 transition-colors py-0.5 ${item.checked ? "line-through text-slate-400" : "text-slate-700"
                      }`}
                  />
                )}
                {!isReadOnly && (
                  <button
                    onClick={() => removeItem(idx)}
                    className="p-1 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors shrink-0"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {saveError && (
          <p role="alert" className="px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border-t border-rose-100">{saveError}</p>
        )}

        {/* Footer */}
        <div className="px-4 py-3.5 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3">
          <span className="text-[10px] text-slate-400 font-semibold">
            {checkedCount}/{localItems.length} selesai
          </span>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-extrabold text-xs transition-all active:scale-95"
            >
              Batal
            </button>
            {!isReadOnly && (
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-extrabold text-xs shadow-md transition-all active:scale-95 flex items-center gap-1.5"
              >
                {saving ? "Menyimpan..." : "Simpan"}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
