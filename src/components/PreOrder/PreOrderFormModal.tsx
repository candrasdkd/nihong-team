import React, { useEffect, useMemo, useState, useRef } from "react";

import { ShoppingBag, Plus, X, ChevronDown, AlertTriangle } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { getBookingWarnings } from "../../utils/bookingWarnings";
import { formatLongDateId } from "../../utils/date";
import { PreOrder, PreOrderItem, PreOrderStatus, DepartureSchedule, Customer } from "../../types";
import { formatIDR, formatDate, compareDepartureDates } from "../../utils/format";
import { Button } from "../ui/Button";
import SearchableSelect from "../ui/SearchableSelect";
import { addCustomer } from "../../services/customersFirebase";
import { CustomerFormModal } from "../Customer/CustomerFormModal";
import { UNSCHEDULED_SCHEDULE_ID } from "../../hooks/usePreOrders";
import { errorMessage } from "../../utils/errors";

/** Berat terpakai jadwal tanpa sisa pembulatan float (80.97999… → 81). */
const formatKg = (kg: number) => Number((Number(kg) || 0).toFixed(1));

/** Rute yang bisa dipilih untuk booking yang belum punya jastiper. */
const ROUTE_OPTIONS = ["Indonesia → Jepang", "Jepang → Indonesia"] as const;

/** Peringatan kapasitas / jadwal tutup / last drop. Tidak memblokir, tapi minta konfirmasi. */
function BookingWarningBox({
  warnings,
  needsConfirm,
  onConfirm,
  loading,
  compact,
}: {
  warnings: string[];
  needsConfirm: boolean;
  onConfirm: () => void;
  loading: boolean;
  compact?: boolean;
}) {
  return (
    <AnimatePresence initial={false}>
      {warnings.length > 0 && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden"
        >
          <div id="booking-warning" role="alert" className={`rounded-xl border border-amber-300 bg-amber-50 text-amber-900 ${compact ? "p-2 text-[10px]" : "p-3 text-xs"}`}>
            <div className="flex items-start gap-2">
              <AlertTriangle size={compact ? 12 : 15} className="mt-0.5 shrink-0 text-amber-600" />
              <ul className="space-y-0.5 font-semibold">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
            {needsConfirm && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200 pt-2">
                <span className="font-medium">Tetap simpan booking ini?</span>
                <button
                  type="button"
                  onClick={onConfirm}
                  disabled={loading}
                  className="min-h-[44px] rounded-lg bg-amber-600 px-4 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  Tetap simpan
                </button>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Click Outside hook ──────────────────────────────────────────────────────
function useOnClickOutside(ref: React.RefObject<HTMLElement>, handler: () => void) {
  useEffect(() => {
    const listener = (e: MouseEvent) => {
      if (!ref.current || ref.current.contains(e.target as Node)) return;
      handler();
    };
    document.addEventListener("mousedown", listener);
    return () => document.removeEventListener("mousedown", listener);
  }, [ref, handler]);
}

// ─── Item Row ─────────────────────────────────────────────────────────────────
function ItemRow({
  item,
  index,
  onChange,
  onRemove,
  canRemove,
  onKeyDown,
  autoFocus,
  compact = false,
}: {
  item: PreOrderItem;
  index: number;
  onChange: (idx: number, field: keyof PreOrderItem, val: string | number) => void;
  onRemove: (idx: number) => void;
  canRemove: boolean;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>, idx: number) => void;
  autoFocus: boolean;
  compact?: boolean;
}) {
  return (
    <div className={`flex items-center gap-1.5 ${compact ? "bg-slate-50 border border-slate-100 rounded-lg px-2 py-1" : "grid grid-cols-12 gap-2 items-start bg-slate-50 border border-slate-200 rounded-xl p-3"}`}>
      {compact ? (
        <>
          <span className="text-[9px] text-slate-400 font-bold w-4 shrink-0 text-center">{index + 1}</span>
          <input
            value={item.namaBarang}
            onChange={(e) => onChange(index, "namaBarang", e.target.value)}
            onKeyDown={(e) => onKeyDown(e, index)}
            autoFocus={autoFocus}
            placeholder="Nama barang..."
            inputMode="none"
            className="flex-1 text-[11px] font-semibold bg-transparent outline-none border-b border-transparent focus:border-rose-300 transition-colors py-0.5 text-slate-800"
          />
          {canRemove && (
            <button onClick={() => onRemove(index)} className="p-0.5 rounded text-slate-300 hover:text-rose-500 transition-colors shrink-0">
              <X size={11} />
            </button>
          )}
        </>
      ) : (
        <>
          <div className="col-span-11 space-y-1">
            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Nama Barang *</label>
            <input
              value={item.namaBarang}
              onChange={(e) => onChange(index, "namaBarang", e.target.value)}
              onKeyDown={(e) => onKeyDown(e, index)}
              autoFocus={autoFocus}
              placeholder="Nama barang..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:ring-2 focus:ring-rose-500 outline-none text-xs font-semibold text-slate-800 transition-all"
            />
          </div>
          <div className="col-span-1 flex items-end justify-center pb-1 pt-5">
            {canRemove && (
              <button
                onClick={() => onRemove(index)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Schedule Selector Dropdown ──────────────────────────────────────────────
function ScheduleSelect({
  value,
  onChange,
  schedules,
  placeholder = "— Pilih Jadwal Keberangkatan —",
  fieldClass = "",
  disabled = false,
}: {
  value: string;
  onChange: (id: string) => void;
  schedules: DepartureSchedule[];
  placeholder?: string;
  fieldClass?: string;
  disabled?: boolean;
}) {
  const isNoSchedule = value === UNSCHEDULED_SCHEDULE_ID;
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useOnClickOutside(wrapRef, () => setOpen(false));

  const sortedSchedules = useMemo(() => {
    return [...schedules].sort((a, b) =>
      compareDepartureDates(a.tanggalBerangkat, b.tanggalBerangkat)
    );
  }, [schedules]);

  const selected = sortedSchedules.find((s) => s.id === value);

  return (
    <div ref={wrapRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`${fieldClass} cursor-pointer flex items-center justify-between gap-3 text-left`}
      >
        {isNoSchedule ? (
          <div className="flex-1 min-w-0 pr-2">
            <span className="text-xs font-black text-amber-700 uppercase tracking-tight">Belum ada jastiper</span>
            <div className="text-[10px] text-slate-400 font-medium mt-1">Tidak memakai kapasitas jadwal mana pun</div>
          </div>
        ) : selected ? (
          <div className="flex-1 min-w-0 pr-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black text-slate-800 uppercase tracking-tight">{selected.rute}</span>
              <span className="text-[9px] bg-blue-50 border border-blue-100 text-blue-700 font-bold px-1.5 py-0.5 rounded-md leading-none font-sans">
                {formatDate(selected.tanggalBerangkat)}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 font-medium mt-1 flex flex-wrap gap-x-2 gap-y-0.5 items-center">
              <span>Jastiper: <span className="text-blue-600 font-bold">{selected.namaJastiper}</span></span>
              <span>&bull;</span>
              <span>Terisi: <span className="text-rose-600 font-bold">{formatKg(selected.beratTerpakai)} / {selected.slotBeratKg} Kg</span></span>
              <span>&bull;</span>
              <span>Fee: <span className="text-emerald-600 font-bold">{selected.hargaFeeJastiper ? formatIDR(selected.hargaFeeJastiper) : "Rp 0"} / Kg</span></span>
            </div>
          </div>
        ) : (
          <span className="text-slate-400 font-medium">{placeholder}</span>
        )}
        <ChevronDown size={15} className={`text-slate-400 shrink-0 transition-transform duration-250 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-[100] bg-white rounded-2xl border border-slate-200/80 shadow-2xl overflow-hidden max-h-72 overflow-y-auto custom-scrollbar animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="p-1.5 pb-0">
            <button
              type="button"
              onClick={() => { onChange(UNSCHEDULED_SCHEDULE_ID); setOpen(false); }}
              className={`w-full text-left p-3 rounded-xl border border-dashed transition-all duration-200 ${
                isNoSchedule ? "bg-amber-50 border-amber-200" : "border-slate-200 hover:bg-slate-50/80"
              }`}
            >
              <span className="text-xs font-extrabold text-amber-700 uppercase tracking-tight">Belum ada jastiper</span>
              <div className="text-[10px] text-slate-400 font-medium mt-1">
                Parkir booking dulu, pindahkan ke jadwal saat jastiper sudah ada.
              </div>
            </button>
          </div>
          {sortedSchedules.length === 0 ? (
            <div className="px-4 py-4 text-xs font-semibold text-slate-400 text-center select-none">Tidak ada jadwal tersedia</div>
          ) : (
            <div className="p-1.5 space-y-1">
              {sortedSchedules.map((s) => {
                const isPicked = s.id === value;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { onChange(s.id); setOpen(false); }}
                    className={`w-full text-left p-3 rounded-xl transition-all duration-200 ${
                      isPicked
                        ? "bg-rose-50/70 border border-rose-100/60"
                        : "hover:bg-slate-50/80 border border-transparent"
                    }`}
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-800 uppercase tracking-tight">{s.rute}</span>
                      <span className="text-[9px] bg-slate-100 font-bold text-slate-500 px-1.5 py-0.5 rounded-md leading-none font-sans">{formatDate(s.tanggalBerangkat)}</span>
                    </div>
                    <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-400 font-medium gap-2 flex-wrap">
                      <span>Jastiper: <span className="text-blue-600 font-bold">{s.namaJastiper}</span></span>
                      <span>Fee: <span className="text-emerald-600 font-bold">{s.hargaFeeJastiper ? formatIDR(s.hargaFeeJastiper) : "Rp 0"} / Kg</span></span>
                      <span>Terisi: <span className="text-rose-600 font-bold">{formatKg(s.beratTerpakai)} / {s.slotBeratKg} Kg</span></span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Pilihan rute untuk booking "Belum ada jastiper" (menentukan negara alamat pengiriman). */
function NoScheduleRoutePicker({
  value,
  onChange,
  disabled,
  compact,
}: {
  value: string;
  onChange: (rute: string) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={`${compact ? "mt-1 p-2 rounded-lg" : "mt-2 p-3 rounded-xl"} bg-amber-50 border border-amber-100 space-y-2`}>
      <p className={`${compact ? "text-[9px]" : "text-[11px]"} font-bold text-amber-800`}>
        Booking diparkir tanpa jastiper. Pilih rutenya, lalu pindahkan ke jadwal lewat tombol edit saat jastiper sudah ada.
      </p>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Rute booking">
        {ROUTE_OPTIONS.map((rute) => {
          const active = value === rute;
          return (
            <button
              key={rute}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(rute)}
              className={`${compact ? "min-h-[32px] text-[10px] rounded-lg" : "min-h-[44px] text-sm rounded-xl"} px-2 font-extrabold border transition-colors ${
                active
                  ? "bg-amber-600 border-amber-600 text-white"
                  : "bg-white border-amber-200 text-amber-800 hover:bg-amber-100"
              }`}
            >
              {rute}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const EMPTY_ITEM: PreOrderItem = { namaBarang: "", catatan: "", checked: false };

export function PreOrderFormModal({
  initial,
  schedules,
  customers,
  preOrders,
  onClose,
  onSubmit,
  defaultScheduleId,
  isRotated = false,
}: {
  initial?: PreOrder | null;
  schedules: DepartureSchedule[];
  customers: Customer[];
  preOrders: PreOrder[];
  onClose: () => void;
  onSubmit: (data: Omit<PreOrder, "id" | "createdAt" | "updatedAt">) => Promise<void>;
  defaultScheduleId?: string;
  isRotated?: boolean;
}) {
  // Booking tersimpan tanpa jadwal (idJadwal "") ditampilkan sebagai pilihan "Belum ada jastiper".
  const [idJadwal, setIdJadwal] = useState(
    initial ? (initial.idJadwal || UNSCHEDULED_SCHEDULE_ID) : (defaultScheduleId || ""),
  );
  const [ruteTanpaJadwal, setRuteTanpaJadwal] = useState(
    initial && ROUTE_OPTIONS.includes(initial.rute as (typeof ROUTE_OPTIONS)[number]) ? initial.rute : "",
  );
  const [idPelanggan, setIdPelanggan] = useState(initial?.idPelanggan || "");
  const [items, setItems] = useState<PreOrderItem[]>(initial?.items?.length ? initial.items : [{ ...EMPTY_ITEM }]);
  const [status, setStatus] = useState<PreOrderStatus>(initial?.status || "Pending");
  const [catatan, setCatatan] = useState(initial?.catatan || "");
  const [totalKgInput, setTotalKgInput] = useState(String(initial?.totalKg || ""));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [tempCustomerName, setTempCustomerName] = useState("");
  // Landscape-mode customer picker overlay
  const [showCustPickerInForm, setShowCustPickerInForm] = useState(false);
  const [custQuery, setCustQuery] = useState("");

  const handleAddCustomer = async (initialName: string) => {
    setTempCustomerName(initialName);
    setCustomerModalOpen(true);
  };

  const [autoFocusIndex, setAutoFocusIndex] = useState<number | null>(null);

  const handleClose = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    // Give browser a frame to register blur before state change / unmounting
    setTimeout(onClose, 50);
  };

  const handleBackdropClick = () => {
    const activeEl = document.activeElement;
    const isInputActive = activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
    if (isInputActive) {
      if (activeEl instanceof HTMLElement) {
        activeEl.blur();
      }
      return;
    }
    handleClose();
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") handleClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const isNoSchedule = idJadwal === UNSCHEDULED_SCHEDULE_ID;
  const selectedSchedule = isNoSchedule ? undefined : schedules.find((s) => s.id === idJadwal);
  const selectedCustomer = customers.find((c) => c.id === idPelanggan);
  const totalKg = Number(totalKgInput) || 0;

  const bookingWarnings = useMemo(() => {
    if (!selectedSchedule) return [];
    const sameSchedule = Boolean(initial && initial.idJadwal === selectedSchedule.id);
    return getBookingWarnings({
      schedule: selectedSchedule,
      totalKg,
      existingKgOnSchedule: sameSchedule ? Number(initial?.totalKg || 0) : 0,
      isNewOnSchedule: !sameSchedule,
    });
  }, [selectedSchedule, totalKg, initial]);
  const [needsWarningConfirm, setNeedsWarningConfirm] = useState(false);
  // Konfirmasi berlaku untuk peringatan yang sedang tampil; jika isinya berubah, minta ulang.
  const warningKey = bookingWarnings.join("|");
  useEffect(() => setNeedsWarningConfirm(false), [warningKey]);

  const customerOptions = useMemo(() => {
    const sorted = [...customers].sort((a, b) => a.nama.localeCompare(b.nama));
    return sorted.map((c) => {
      const parts = [];
      if (c.telpon) parts.push(c.telpon);
      if (c.alamat) parts.push(c.alamat);
      return {
        label: c.nama,
        value: c.id || "",
        sublabel: parts.length > 0 ? parts.join(" • ") : undefined,
      };
    });
  }, [customers]);

  function handleItemChange(idx: number, field: keyof PreOrderItem, val: string | number) {
    setItems((prev) => prev.map((item, i) => i === idx ? { ...item, [field]: val } : item));
  }

  function addItem() { setItems((prev) => [...prev, { ...EMPTY_ITEM }]); }
  function removeItem(idx: number) { setItems((prev) => prev.filter((_, i) => i !== idx)); }

  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, idx: number) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (items[idx].namaBarang.trim()) {
        addItem();
        setAutoFocusIndex(items.length);
      }
    }
  };

  async function handleSubmit(e?: React.FormEvent, confirmedWarnings = false) {
    e?.preventDefault();
    if (!idJadwal) { setError("Pilih Jadwal Keberangkatan."); return; }
    if (isNoSchedule && !ruteTanpaJadwal) { setError("Pilih rute untuk booking yang belum ada jastipernya."); return; }
    const savedScheduleId = isNoSchedule ? "" : idJadwal;
    if (!idPelanggan) { setError("Pilih Pelanggan."); return; }
    if (items.some((i) => !i.namaBarang.trim())) { setError("Nama barang wajib diisi di setiap baris."); return; }
    if (totalKg < 0) { setError("Total berat tidak boleh kurang dari 0 Kg."); return; }

    const duplicate = preOrders.find(
      (p) =>
        (p.idJadwal || "") === savedScheduleId &&
        p.idPelanggan === idPelanggan &&
        p.id !== initial?.id
    );
    if (duplicate) {
      setError(isNoSchedule
        ? `Pelanggan "${selectedCustomer?.nama || "Pelanggan"}" sudah punya booking yang belum ada jastipernya.`
        : `Pelanggan "${selectedCustomer?.nama || "Pelanggan"}" sudah memiliki pre-order pada jadwal ini.`);
      return;
    }
    if (bookingWarnings.length > 0 && !confirmedWarnings) {
      setError("");
      setNeedsWarningConfirm(true);
      // Kotak peringatan ada di atas form; pastikan terlihat setelah tombol simpan ditekan.
      requestAnimationFrame(() =>
        document.getElementById("booking-warning")?.scrollIntoView({ behavior: "smooth", block: "center" })
      );
      return;
    }

    setLoading(true);
    try {
      await onSubmit({
        idJadwal: savedScheduleId,
        namaJastiper: selectedSchedule?.namaJastiper || "",
        rute: isNoSchedule ? ruteTanpaJadwal : selectedSchedule?.rute || "",
        tanggalBerangkat: selectedSchedule?.tanggalBerangkat || "",
        idPelanggan,
        namaPelanggan: selectedCustomer?.nama || "",
        noTelponPelanggan: selectedCustomer?.telpon || "",
        items: items.map(item => ({
          ...item,
          checked: item.checked ?? false
        })),
        totalKg,
        status: initial ? status : "Pending",
        catatan: catatan.trim(),
      });
      handleClose();
    } catch (err) {
      setError(errorMessage(err) || "Gagal menyimpan.");
    } finally {
      setLoading(false);
    }
  }

  const fieldClass = isRotated
    ? "w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-rose-500 outline-none text-xs font-semibold text-slate-800 transition-all"
    : "w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-rose-500 outline-none text-sm font-semibold text-slate-800 transition-all";
  const labelClass = isRotated
    ? "text-[9px] font-bold text-slate-500 uppercase tracking-wider"
    : "text-xs font-bold text-slate-500 uppercase tracking-wider";
  const statusOptions: PreOrderStatus[] = initial ? ["Pending", "Selesai"] : ["Pending"];

  // ── Landscape (rotated) layout ────────────────────────────────────────────
  if (isRotated) {
    return (
      <div className="fixed inset-0 z-[80] flex items-center justify-center p-2">
        <div onClick={handleBackdropClick} className="absolute inset-0 bg-slate-900/60" />
        <div
          className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden border-t-4 border-t-rose-500 z-10 max-h-[48vh] flex flex-col"
        >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 shrink-0 bg-slate-50/50">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-rose-100 flex items-center justify-center">
                  <ShoppingBag size={13} className="text-rose-600" />
                </div>
                <h2 className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wider">
                  {initial ? "Edit Booking" : "Booking Baru"}
                </h2>
              </div>
              <button onClick={handleClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"><X size={14} /></button>
            </div>

            {/* Body — two-column landscape layout */}
            <div className="flex-1 overflow-hidden flex">
              {/* LEFT: Jadwal, Pelanggan, Berat, Status */}
              <div className="w-[52%] border-r border-slate-100 overflow-y-auto p-3 space-y-2.5">
                {error && <div className="p-2 bg-red-50 border border-red-200 rounded-lg text-[10px] font-semibold text-red-600">{error}</div>}
                <BookingWarningBox compact warnings={bookingWarnings} needsConfirm={needsWarningConfirm} loading={loading} onConfirm={() => handleSubmit(undefined, true)} />

                {/* Jadwal */}
                <div className="space-y-1">
                  <label className={labelClass}>Jadwal *</label>
                  <ScheduleSelect
                    value={idJadwal}
                    onChange={setIdJadwal}
                    schedules={schedules.filter((s) => s.status === "Open")}
                    fieldClass={fieldClass}
                    disabled={loading}
                    placeholder="— Pilih Jadwal —"
                  />
                  {isNoSchedule && (
                    <NoScheduleRoutePicker value={ruteTanpaJadwal} onChange={setRuteTanpaJadwal} disabled={loading} compact />
                  )}
                  {selectedSchedule && (
                    <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-500 bg-slate-50 border border-slate-100 px-2 py-1 rounded-lg select-none">
                      <span className="text-blue-600">📅 Last Drop: {formatLongDateId(selectedSchedule.tanggalLastDrop)}</span>
                    </div>
                  )}
                </div>

                {/* Pelanggan — custom overlay to bypass overflow-hidden clipping */}
                <div className="space-y-1">
                  <label className={labelClass}>Pelanggan *</label>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => setShowCustPickerInForm(true)}
                    className={`${fieldClass} text-left flex items-center justify-between gap-2`}
                  >
                    <span className={idPelanggan ? "text-slate-800 truncate" : "text-slate-400"}>
                      {selectedCustomer?.nama || "Pilih Pelanggan..."}
                    </span>
                    <ChevronDown size={12} className="text-slate-400 shrink-0" />
                  </button>
                </div>

                {/* Berat & Status side by side */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className={labelClass}>Berat (Kg)</label>
                    <input
                      type="text"
                      inputMode="none"
                      data-keyboard-type="numeric"
                      value={totalKgInput}
                      onChange={(e) => {
                        const cleaned = e.target.value.replace(",", ".").replace(/[^0-9.]/g, "");
                        setTotalKgInput(cleaned);
                      }}
                      placeholder="Contoh: 5.0"
                      className={fieldClass}
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className={labelClass}>Status</label>
                      {!initial && (
                        <span className="text-[8px] font-bold text-amber-600 bg-amber-50 border border-amber-200/60 px-1.5 py-0.5 rounded leading-none select-none">
                          Pending
                        </span>
                      )}
                    </div>
                    <select
                      value={initial ? status : "Pending"}
                      onChange={(e) => setStatus(e.target.value as PreOrderStatus)}
                      disabled={!initial}
                      className={`${fieldClass} ${!initial ? "cursor-not-allowed bg-slate-100/80 text-slate-500 select-none" : ""}`}
                    >
                      {statusOptions.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* RIGHT: Barang + Catatan */}
              <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2.5">
                {/* Barang */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className={labelClass}>Daftar Barang *</label>
                    <button
                      type="button"
                      onClick={addItem}
                      className="flex items-center gap-1 text-[9px] font-bold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2 py-1 rounded-md transition-all"
                    >
                      <Plus size={10} strokeWidth={3} />
                      Tambah
                    </button>
                  </div>
                  <div className="space-y-1 max-h-[120px] overflow-y-auto">
                    {items.map((item, idx) => (
                      <ItemRow
                        key={idx} item={item} index={idx}
                        onChange={handleItemChange}
                        onRemove={removeItem}
                        canRemove={items.length > 1}
                        onKeyDown={handleNameKeyDown}
                        autoFocus={idx === autoFocusIndex}
                        compact={true}
                      />
                    ))}
                  </div>
                </div>

                {/* Catatan */}
                <div className="space-y-1">
                  <label className={labelClass}>Catatan</label>
                  <input
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Catatan opsional..."
                    inputMode="none"
                    className={fieldClass}
                  />
                </div>

                {/* Footer buttons inline on right column */}
                <div className="flex gap-2 mt-auto pt-1">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 font-extrabold text-[10px] transition-all active:scale-95"
                  >
                    Batal
                  </button>
                  <button
                    onClick={() => handleSubmit()}
                    disabled={loading}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-extrabold text-[10px] shadow-md transition-all active:scale-95"
                  >
                    {loading ? "Menyimpan..." : (initial ? "Simpan" : "Buat Booking")}
                  </button>
                </div>
              </div>
            </div>
        </div>

          {customerModalOpen && (
            <CustomerFormModal
              initial={{ nama: tempCustomerName }}
              onClose={() => setCustomerModalOpen(false)}
              onSubmit={async (values) => {
                const cleanName = values.nama.trim().toUpperCase();
                const isDuplicate = customers.some(
                  (c) => c.nama.toUpperCase().trim() === cleanName
                );
                if (isDuplicate) {
                  throw new Error(`Pelanggan "${cleanName}" sudah terdaftar.`);
                }
                const newCust = await addCustomer({
                  nama: cleanName,
                  telpon: values.telpon || "",
                  alamat: values.alamat || "",
                  alamatPengirimanIndonesia: values.alamatPengirimanIndonesia,
                  alamatPengirimanJepang: values.alamatPengirimanJepang,
                });
                if (newCust && newCust.id) {
                  setIdPelanggan(newCust.id);
                }
                setCustomerModalOpen(false);
              }}
            />
          )}

          {/* ── Customer picker overlay for landscape ── */}
          {showCustPickerInForm && (
            <div className="fixed inset-0 z-[200] flex items-center justify-center p-2">
              <div
                className="absolute inset-0 bg-slate-900/50"
                onClick={() => {
                  const activeEl = document.activeElement;
                  const isInputActive = activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
                  if (isInputActive) {
                    if (activeEl instanceof HTMLElement) {
                      activeEl.blur();
                    }
                    return;
                  }
                  setShowCustPickerInForm(false);
                  setCustQuery("");
                }}
              />
              <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm max-h-[45vh] flex flex-col z-10 overflow-hidden">
                <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
                  <h4 className="text-xs font-extrabold text-slate-800">Pilih Pelanggan</h4>
                  <button onClick={() => { setShowCustPickerInForm(false); setCustQuery(""); }} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                    <X size={13} />
                  </button>
                </div>
                <div className="px-3 py-2 border-b border-slate-50 shrink-0">
                  <input
                    value={custQuery}
                    onChange={(e) => setCustQuery(e.target.value)}
                    placeholder="Cari nama / telepon..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-rose-400 outline-none text-xs font-semibold text-slate-800"
                    autoFocus
                  />
                </div>
                <div className="flex-1 overflow-y-auto p-2 grid grid-cols-2 gap-1.5 content-start">
                  {customers
                    .filter((c) => {
                      const q = custQuery.toLowerCase();
                      return !q || c.nama.toLowerCase().includes(q) || (c.telpon || "").includes(q);
                    })
                    .map((c) => {
                      const isSelected = c.id === idPelanggan;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => { setIdPelanggan(c.id || ""); setShowCustPickerInForm(false); setCustQuery(""); }}
                          className={`text-left p-2 rounded-xl border transition-all active:scale-95 ${isSelected ? "border-rose-300 bg-rose-50" : "border-slate-100 hover:border-rose-100 hover:bg-rose-50/40"}`}
                        >
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-extrabold mb-1 ${isSelected ? "bg-rose-500 text-white" : "bg-slate-200 text-slate-600"}`}>
                            {c.nama.charAt(0).toUpperCase()}
                          </div>
                          <p className={`text-[10px] font-extrabold leading-tight truncate ${isSelected ? "text-rose-600" : "text-slate-800"}`}>{c.nama}</p>
                          {c.telpon && <p className="text-[8px] text-slate-400 mt-0.5">{c.telpon}</p>}
                        </button>
                      );
                    })
                  }
                  {customers.filter((c) => {
                    const q = custQuery.toLowerCase();
                    return !q || c.nama.toLowerCase().includes(q) || (c.telpon || "").includes(q);
                  }).length === 0 && (
                    <div className="col-span-2 py-4 text-center text-xs text-slate-400 font-semibold">Tidak ditemukan</div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
    );
  }

  // ── Portrait (default) layout ─────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div onClick={handleBackdropClick} className="absolute inset-0 bg-slate-900/60" />
      <div
        className="relative w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden border-t-4 border-t-rose-500 z-10 max-h-[95vh] flex flex-col"
      >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 flex items-center justify-center">
                <ShoppingBag size={18} className="text-rose-600" />
              </div>
              <h2 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
                {initial ? "Edit Booking" : "Booking Baru"}
              </h2>
            </div>
            <button onClick={handleClose} className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 transition-colors"><X size={18} /></button>
          </div>

          {/* Body */}
          <div className="p-4 space-y-3 overflow-y-auto flex-1">
            {error && <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-600">{error}</div>}
            <BookingWarningBox warnings={bookingWarnings} needsConfirm={needsWarningConfirm} loading={loading} onConfirm={() => handleSubmit(undefined, true)} />

            {/* Jadwal & Pelanggan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className={labelClass}>Jadwal Keberangkatan *</label>
                <ScheduleSelect
                  value={idJadwal}
                  onChange={setIdJadwal}
                  schedules={schedules.filter((s) => s.status === "Open")}
                  fieldClass={fieldClass}
                  disabled={loading}
                />
                {isNoSchedule && (
                  <NoScheduleRoutePicker value={ruteTanpaJadwal} onChange={setRuteTanpaJadwal} disabled={loading} />
                )}
                {selectedSchedule && (
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl mt-2 select-none">
                    <span className="text-blue-600 font-extrabold flex items-center gap-1">
                      📅 Last Drop: {formatLongDateId(selectedSchedule.tanggalLastDrop)}
                    </span>
                    {selectedSchedule.catatan && (
                      <span className="text-slate-400 italic font-medium truncate max-w-[200px]" title={selectedSchedule.catatan}>
                        📝 {selectedSchedule.catatan}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <label className={labelClass}>Pelanggan *</label>
                <SearchableSelect
                  value={idPelanggan}
                  onChange={setIdPelanggan}
                  options={customerOptions}
                  disabled={loading}
                  onAddOption={handleAddCustomer}
                  placeholder="Cari atau pilih pelanggan..."
                  buttonClassName={fieldClass}
                />
              </div>
            </div>

            {/* Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className={labelClass}>Daftar Barang *</label>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-100 px-2.5 py-1 rounded-lg">
                    {items.length} Jenis Barang
                  </span>
                  <button type="button" onClick={addItem} className="flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-1.5 rounded-lg transition-all">
                    <Plus size={13} strokeWidth="3" />
                    Tambah Baris
                  </button>
                </div>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {items.map((item, idx) => (
                  <ItemRow
                    key={idx} item={item} index={idx}
                    onChange={handleItemChange}
                    onRemove={removeItem}
                    canRemove={items.length > 1}
                    onKeyDown={handleNameKeyDown}
                    autoFocus={idx === autoFocusIndex}
                    compact={false}
                  />
                ))}
              </div>
            </div>

            {/* Berat & Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className={labelClass}>Berat Total (Kg)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={totalKgInput}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(",", ".").replace(/[^0-9.]/g, "");
                    setTotalKgInput(cleaned);
                  }}
                  placeholder="Contoh: 5.0"
                  className={fieldClass}
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Status</label>
                  {!initial && (
                    <span className="text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-200/60 px-2 py-0.5 rounded-lg select-none">
                      Otomatis Pending
                    </span>
                  )}
                </div>
                <select
                  value={initial ? status : "Pending"}
                  onChange={(e) => setStatus(e.target.value as PreOrderStatus)}
                  disabled={!initial}
                  className={`${fieldClass} ${!initial ? "cursor-not-allowed bg-slate-100/80 text-slate-500 select-none" : ""}`}
                >
                  {statusOptions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Catatan */}
            <div className="space-y-1.5">
              <label className={labelClass}>Catatan (Opsional)</label>
              <input
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Catatan..."
                className={fieldClass}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-4 py-4 border-t border-slate-100 shrink-0 flex gap-3">
            <Button type="button" variant="outline" onClick={handleClose} className="flex-1">Batal</Button>
            <Button onClick={() => handleSubmit()} isLoading={loading} className="flex-1 bg-rose-600 hover:bg-rose-700 text-white border-0 shadow-md shadow-rose-600/20">
              {initial ? "Simpan Perubahan" : "Buat Booking"}
            </Button>
          </div>
          {customerModalOpen && (
            <CustomerFormModal
              initial={{ nama: tempCustomerName }}
              onClose={() => setCustomerModalOpen(false)}
              onSubmit={async (values) => {
                const cleanName = values.nama.trim().toUpperCase();
                const isDuplicate = customers.some(
                  (c) => c.nama.toUpperCase().trim() === cleanName
                );
                if (isDuplicate) {
                  throw new Error(`Pelanggan "${cleanName}" sudah terdaftar.`);
                }
                const newCust = await addCustomer({
                  nama: cleanName,
                  telpon: values.telpon || "",
                  alamat: values.alamat || "",
                  alamatPengirimanIndonesia: values.alamatPengirimanIndonesia,
                  alamatPengirimanJepang: values.alamatPengirimanJepang,
                });
                if (newCust && newCust.id) {
                  setIdPelanggan(newCust.id);
                }
                setCustomerModalOpen(false);
              }}
            />
          )}
        </div>
      </div>
    );
}
