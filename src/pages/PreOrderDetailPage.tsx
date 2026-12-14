import React, { useRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Trash2,
  Weight,
  X,
  ChevronRight,
  Link2,
  Check,
  RotateCw,
  AlertCircle,
  Printer,
} from "lucide-react";
import { DepartureSchedule, PreOrder, Customer } from "../types";
import { PreOrderFormModal } from "../components/PreOrder/PreOrderFormModal";
import { ConvertPreOrderModal } from "../components/PreOrder/ConvertPreOrderModal";
import { ScheduleOrdersSummary } from "../components/Schedule/ScheduleOrdersSummary";
import { ConfirmModal } from "../components/ui/ConfirmModal";
import { usePreOrderDetail } from "../hooks/usePreOrderDetail";
import { updatePreOrder } from "../services/preOrdersFirebase";
import { setScheduleUsedWeight } from "../services/schedulesFirebase";
import {
  buildDeliveryAddressPrintItems,
  DeliveryAddressBatchPrintItem,
  inferDeliveryCountry,
  isDeliveryAddressComplete,
  printDeliveryAddressBatch,
} from "../utils/deliveryAddress";
import { buildPublicUrl } from "../utils/publicUrl";
import {
  createDeliveryAddressLink,
  createDeliveryAddressToken,
} from "../services/deliveryAddressFirebase";
import { normalizeWhatsAppPhone } from "../utils/whatsapp";
import {
  useBookingColumnWidths,
  BookingTableColGroup,
  ResizableBookingTableHeader,
} from "../components/PreOrder/BookingTableColumns";
import { DeliveryAddressStatusIcon } from "../components/PreOrder/DeliveryAddressStatusIcon";
import { EditableCell } from "../components/PreOrder/EditableCell";
import { VirtualKeyboard } from "../components/PreOrder/VirtualKeyboard";
import { CustomerPickerModal } from "../components/PreOrder/CustomerPickerModal";
import { CustomerDropdownCell } from "../components/PreOrder/CustomerDropdownCell";
import { ItemsEditModal } from "../components/PreOrder/ItemsEditModal";
import { PrintReviewMessage } from "../components/PreOrder/PrintReviewMessage";

// ─── Props ───────────────────────────────────────────────────────────────────

interface Props {
  schedule: DepartureSchedule;
  schedules: DepartureSchedule[];
  customers: Customer[];
  preOrders: PreOrder[];
  onBack: () => void;
  onOpenCreateForm: () => void;
  showForm: boolean;
  setShowForm: (v: boolean) => void;
  editing: PreOrder | null;
  setEditing: (v: PreOrder | null) => void;
  convertTarget: PreOrder | null;
  setConvertTarget: (v: PreOrder | null) => void;
  handleSubmit: (data: Omit<PreOrder, "id" | "createdAt" | "updatedAt">) => Promise<void>;
  showToast?: (message: string, type: "success" | "error" | "info" | "warning") => void;
  /** Jika true, halaman diakses via share link (tanpa login) */
  isShareMode?: boolean;
  isRotated?: boolean;
  onToggleRotate?: (v: boolean) => void;
}

export function PreOrderDetailPage({
  schedule,
  schedules,
  customers,
  preOrders: allPreOrders,
  onBack,
  onOpenCreateForm,
  showForm,
  setShowForm,
  editing,
  setEditing,
  convertTarget,
  setConvertTarget,
  handleSubmit,
  showToast,
  isShareMode = false,
  isRotated: propIsRotated,
  onToggleRotate,
}: Props) {
  const [linkCopied, setLinkCopied] = useState(false);
  const [deliveryLinkCopied, setDeliveryLinkCopied] = useState<string | null>(null);
  const [tableFontSize, setTableFontSize] = useState<number>(10);
  const [localIsRotated, setLocalIsRotated] = useState(false);
  const [focusedInput, setFocusedInput] = useState<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [customerPickPO, setCustomerPickPO] = useState<PreOrder | null>(null);
  const [printReview, setPrintReview] = useState<DeliveryAddressBatchPrintItem[] | null>(null);
  const reconciledScheduleIdRef = useRef<string | null>(null);
  const {
    columnWidths,
    tableWidth,
    startResizing,
    resetColumnWidth,
    resetAllColumnWidths,
  } = useBookingColumnWidths();

  const isRotated = propIsRotated !== undefined ? propIsRotated : localIsRotated;
  const setIsRotated = (v: boolean) => {
    if (onToggleRotate) {
      onToggleRotate(v);
    } else {
      setLocalIsRotated(v);
    }
  };

  // Close keyboard when clicking outside it (any area that's not the keyboard)
  useEffect(() => {
    if (!focusedInput || !isRotated) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      // If clicked another input/textarea, do not close the keyboard (let focusin listener transfer focus)
      if (target && (target.nodeName === "INPUT" || target.nodeName === "TEXTAREA")) return;

      const kbEl = document.querySelector('[data-vkeyboard]');
      // If clicked inside keyboard, let keyboard handle it
      if (kbEl && kbEl.contains(target)) return;
      // Otherwise, close keyboard
      setFocusedInput(null);
      focusedInput.blur();
    };

    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [focusedInput, isRotated]);

  // Global focus interception for Rotated Layout
  useEffect(() => {
    if (!isRotated) {
      setFocusedInput(null);
      return;
    }

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLInputElement | HTMLTextAreaElement;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        target.setAttribute("inputmode", "none");
        setFocusedInput(target);
      }
    };

    const active = document.activeElement as HTMLInputElement | HTMLTextAreaElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
      active.setAttribute("inputmode", "none");
      setFocusedInput(active);
    }

    document.addEventListener("focusin", handleFocusIn);
    return () => {
      document.removeEventListener("focusin", handleFocusIn);
    };
  }, [isRotated]);

  // Restore inputmode when returning to portrait mode
  useEffect(() => {
    if (!isRotated) {
      const inputs = document.querySelectorAll("input, textarea");
      inputs.forEach(el => el.removeAttribute("inputmode"));
    }
  }, [isRotated]);

  const handleShareLink = () => {
    const shareUrl = buildPublicUrl(
      window.location.origin,
      `/?share=${encodeURIComponent(schedule.id)}`,
      import.meta.env.VITE_PUBLIC_APP_URL,
    );
    // Fallback untuk non-HTTPS (dev via IP, dll)
    const doCopy = () => {
      if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(shareUrl);
      }
      // Fallback: execCommand
      const el = document.createElement("textarea");
      el.value = shareUrl;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.focus();
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      return Promise.resolve();
    };
    doCopy()
      .then(() => {
        setLinkCopied(true);
        setTimeout(() => setLinkCopied(false), 2500);
      })
      .catch(() => {
        // Kalau semua gagal, buka prompt manual
        prompt("Salin link berikut:", shareUrl);
      });
  };

  async function handleDeliveryAddressShare(
    po: PreOrder,
    action: "copy" | "whatsapp",
  ) {
    if (!po.idPelanggan) {
      showToast?.("Booking belum terhubung ke customer.", "warning");
      return;
    }

    const country = inferDeliveryCountry(po.rute);
    const destination = country === "japan" ? "Jepang" : "Indonesia";
    const shareToken = createDeliveryAddressToken();
    const shareUrl = buildPublicUrl(
      window.location.origin,
      `/?delivery=${encodeURIComponent(shareToken)}`,
      import.meta.env.VITE_PUBLIC_APP_URL,
    );

    const customer = customers.find((c) => c.id === po.idPelanggan);
    const customerPhone = customer?.telpon || po.noTelponPelanggan || "";
    const whatsappPhone = normalizeWhatsAppPhone(customerPhone);
    if (action === "whatsapp" && !whatsappPhone) {
      showToast?.("No. WhatsApp customer belum diisi.", "warning");
      return;
    }

    const hasExistingAddress = isDeliveryAddressComplete(customer, country);

    const whatsappMessage = hasExistingAddress
      ? `Halo ${po.namaPelanggan} \u{1F44B}\n\nKami ingin memastikan data alamat pengiriman domestik di ${destination} kamu sudah benar.\n\nSilakan cek melalui link berikut, dan update jika ada yang perlu diperbaiki:\n\n${shareUrl}\n\nTerima kasih! \u{1F64F}`
      : `Halo ${po.namaPelanggan} \u{1F44B}\n\nSilakan lengkapi alamat penerima untuk pengiriman domestik di ${destination} melalui link berikut:\n\n${shareUrl}\n\nLink ini hanya dapat digunakan satu kali. Terima kasih! \u{1F64F}`;
    const whatsappUrl = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(whatsappMessage)}`;

    // Popup atau clipboard harus dimulai langsung dari klik agar tidak diblokir browser.
    const whatsappWindow = action === "whatsapp"
      ? window.open("about:blank", "_blank")
      : null;
    const clipboardResultPromise = action === "copy" ? (() => {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          return navigator.clipboard.writeText(shareUrl).then(() => true, () => false);
        }

        const element = document.createElement("textarea");
        element.value = shareUrl;
        element.style.position = "fixed";
        element.style.opacity = "0";
        document.body.appendChild(element);
        element.focus();
        element.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(element);
        return Promise.resolve(copied);
      } catch {
        return Promise.resolve(false);
      }
    })() : null;

    const createLinkPromise = createDeliveryAddressLink(po, country, shareToken);
    try {
      await createLinkPromise;
      if (action === "copy") {
        const copied = await clipboardResultPromise;
        if (copied) {
          setDeliveryLinkCopied(po.id);
          window.setTimeout(() => setDeliveryLinkCopied(null), 2500);
          showToast?.("Link form alamat berhasil disalin.", "success");
        } else {
          window.prompt("Salin link form alamat berikut:", shareUrl);
          showToast?.("Clipboard tidak tersedia. Salin link secara manual.", "warning");
        }
        return;
      }

      if (whatsappWindow && !whatsappWindow.closed) {
        whatsappWindow.location.replace(whatsappUrl);
        whatsappWindow.opener = null;
      } else {
        window.location.assign(whatsappUrl);
      }
      showToast?.("WhatsApp form alamat dibuka.", "success");
    } catch (error: any) {
      if (whatsappWindow && !whatsappWindow.closed) whatsappWindow.close();
      showToast?.(error?.message || "Gagal membuat link form alamat.", "error");
    }
  }

  function openDeliveryAddressPrint(printItems: DeliveryAddressBatchPrintItem[]) {
    const opened = printDeliveryAddressBatch(printItems, schedule.rute);
    if (!opened) showToast?.("Izinkan pop-up browser untuk membuka tampilan cetak.", "warning");
  }

  /** Mencetak booking yang dicentang; tanpa centang, seluruh batch dicetak. */
  function handleDeliveryAddressBatchPrint() {
    if (!pos.length) {
      showToast?.("Belum ada booking pada batch ini untuk dicetak.", "warning");
      return;
    }

    const printItems = buildDeliveryAddressPrintItems(pos, customers, selectedIds);
    if (!printItems.length) {
      showToast?.("Booking yang dicentang tidak ditemukan pada batch ini.", "warning");
      return;
    }
    if (printItems.some((item) => item.incomplete)) {
      setPrintReview(printItems);
      return;
    }
    openDeliveryAddressPrint(printItems);
  }
  const {
    pos,
    loading,
    editingCell,
    setEditingCell,
    savingCell,
    selectedIds,
    setSelectedIds,
    confirmModal,
    setConfirmModal,
    viewItemsPO,
    setViewItemsPO,
    handleCellSave,
    handleCustomerChange,
    handleToggleItemCheck,
    handleDelete,
    shareMultipleWA,
    shareAllWA,
    toggleSelect,
    totalBeratPOs,
  } = usePreOrderDetail(
    schedule,
    schedules,
    allPreOrders,
    setShowForm,
    setEditing,
    setConvertTarget,
    handleSubmit,
    showToast
  );

  const remainingCapacityKg = Math.max(0, schedule.slotBeratKg - totalBeratPOs);

  useEffect(() => {
    if (
      isShareMode
      || loading
      || schedule.id === "__unscheduled__"
      || reconciledScheduleIdRef.current === schedule.id
    ) {
      return;
    }

    reconciledScheduleIdRef.current = schedule.id;
    if (Math.abs(Number(schedule.beratTerpakai || 0) - totalBeratPOs) < 0.001) return;

    setScheduleUsedWeight(schedule.id, totalBeratPOs).catch((error) => {
      reconciledScheduleIdRef.current = null;
      console.error("Gagal menyinkronkan kapasitas jadwal:", error);
    });
  }, [isShareMode, loading, schedule.id, schedule.beratTerpakai, totalBeratPOs]);

  return (
    <div className="min-h-screen bg-transparent pb-28 font-sans text-slate-900">
      <div className="max-w-[1600px] mx-auto px-3 sm:px-4 lg:px-5 py-4 space-y-4">

        {/* ── Top Bar ── */}
        {!isRotated && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              {!isShareMode && (
                <>
                  <button
                    onClick={onBack}
                    className="flex items-center gap-1.5 text-slate-600 hover:text-rose-600 font-bold text-xs transition-colors group shrink-0"
                  >
                    <ArrowLeft size={14} className="group-hover:-translate-x-0.5 transition-transform" />
                    Kembali
                  </button>
                  <ChevronRight size={12} className="text-slate-300 shrink-0" />
                </>
              )}
              <span className="text-sm font-extrabold text-slate-800 truncate">{schedule.rute}</span>
              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${schedule.id === "__unscheduled__"
                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                  : schedule.status === "Open"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-slate-100 text-slate-500 border border-slate-200"
                }`}>
                {schedule.id === "__unscheduled__" ? "Belum Ada Jadwal" : schedule.status}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Share button — hanya tampil jika bukan share mode */}
              {!isShareMode && (
                <button
                  onClick={handleShareLink}
                  className="flex items-center gap-1.5 px-2.5 py-2 sm:px-3 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-extrabold transition-all active:scale-95"
                  title="Bagikan link halaman ini"
                >
                  <AnimatePresence mode="wait">
                    {linkCopied ? (
                      <motion.span
                        key="copied"
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        className="flex items-center gap-1"
                      >
                        <Check size={12} strokeWidth={3} />
                        <span className="hidden sm:inline">Tersalin!</span>
                      </motion.span>
                    ) : (
                      <motion.span
                        key="share"
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        className="flex items-center gap-1"
                      >
                        <Link2 size={12} />
                        <span className="hidden sm:inline">Bagikan</span>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>
              )}
              {/* Rotate Layout Button */}
              <button
                onClick={() => setIsRotated(!isRotated)}
                className={`sm:hidden flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-extrabold transition-all active:scale-95 ${isRotated
                  ? "bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                title="Putar Layar ke Horizontal"
              >
                <RotateCw size={12} className={isRotated ? "rotate-90 transition-transform duration-300" : "transition-transform duration-300"} />
                <span>{isRotated ? "Vertikal" : "Putar Layar"}</span>
              </button>
              {/* Tombol Tambah — tersembunyi di share mode (muncul sebagai FAB di bawah) */}
              {!isShareMode && (
                <button
                  onClick={onOpenCreateForm}
                  className="flex items-center gap-1.5 px-2.5 py-2 sm:px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-md shadow-rose-500/25 transition-all hover:-translate-y-0.5 active:scale-95"
                >
                  <Plus size={13} strokeWidth="3" />
                  <span className="hidden sm:inline">Tambah</span>
                </button>
              )}
            </div>
          </motion.div>
        )}

        {/* ── Content Area ── */}
        <div
          style={
            isRotated
              ? {
                position: "fixed",
                top: 0,
                left: "100%",
                width: "100vh",
                height: "100vw",
                transform: "rotate(90deg)",
                transformOrigin: "top left",
                zIndex: 9990,
                overflow: "auto",
                backgroundColor: "#f8fafc", // slate-50
                padding: "16px 16px 80px 16px",
              }
              : {}
          }
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.08 }}
          >
            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="animate-pulse bg-white rounded-xl h-12 border border-slate-100" />
                ))}
              </div>
            ) : pos.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center bg-white rounded-2xl border border-slate-200/80 border-dashed">
                <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center mb-3">
                  <Package size={24} className="text-rose-300" />
                </div>
                <p className="font-extrabold text-slate-600 text-sm mb-1">Belum Ada Booking</p>
                <p className="text-slate-400 text-xs mb-4">Tambahkan booking baru untuk jadwal ini.</p>
                <button
                  onClick={onOpenCreateForm}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-md transition-all active:scale-95"
                >
                  <Plus size={13} strokeWidth="3" />
                  Tambah Booking
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {schedule.id === "__unscheduled__" && (
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                    <div className="flex items-start sm:items-center gap-2.5">
                      <AlertCircle size={18} className="text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
                      <span className="leading-relaxed font-medium">
                        Daftar booking ini <strong>belum memiliki jadwal keberangkatan aktif</strong>. Klik ikon <strong>Pensil (Edit)</strong> pada baris pesanan untuk memasukkannya ke jadwal tujuan.
                      </span>
                    </div>
                  </div>
                )}

                {!isShareMode && !isRotated && schedule.id !== "__unscheduled__" && (
                  <ScheduleOrdersSummary
                    scheduleId={schedule.id}
                    convertedOrderIds={pos.map((po) => po.convertedOrderId || "").filter(Boolean)}
                  />
                )}

                <div className={`bg-white border border-slate-200/80 rounded-2xl shadow-sm ${isRotated ? "" : "overflow-hidden"}`}>
                  {/* Sub-header with font size selector and stats */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-100 bg-slate-50/50">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Spreadsheet</span>
                        <span className="text-[10px] text-slate-400">
                          — Klik cell untuk edit langsung
                          {!isRotated && <span className="hidden sm:inline"> · tarik batas header untuk atur kolom</span>}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 text-[10px] font-bold text-slate-500">
                      <button
                        type="button"
                        onClick={shareAllWA}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wide text-emerald-700 transition-colors hover:bg-emerald-100"
                        title={`Bagikan seluruh ${pos.length} booking ke WhatsApp`}
                      >
                        <MessageCircle size={10} />
                        <span className="hidden sm:inline">Share Semua WA</span>
                        <span className="sm:hidden">Semua WA</span>
                      </button>
                      {!isRotated && (
                        <button
                          type="button"
                          onClick={resetAllColumnWidths}
                          className="inline-flex rounded-md border border-slate-200 bg-white px-2 py-1 text-[9px] font-extrabold uppercase tracking-wide text-slate-500 transition-colors hover:border-rose-200 hover:text-rose-600"
                          title="Kembalikan semua lebar kolom"
                        >
                          Reset Kolom
                        </button>
                      )}
                      <span className="flex items-center gap-1">
                        <Weight size={10} />
                        Total: {totalBeratPOs.toFixed(1)} Kg
                      </span>
                      {schedule.id !== "__unscheduled__" && (
                        <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md font-extrabold ${remainingCapacityKg <= 0
                            ? "bg-red-50 text-red-600 border border-red-100"
                            : remainingCapacityKg <= 5
                              ? "bg-amber-50 text-amber-600 border border-amber-100"
                              : "bg-emerald-50 text-emerald-600 border border-emerald-100"
                          }`}>
                          Sisa {remainingCapacityKg.toFixed(1)} Kg
                        </span>
                      )}
                      <span>{pos.length} baris</span>
                    </div>
                  </div>

                  {/* Scrollable table */}
                  <div className={isRotated ? "w-full" : "overflow-x-auto w-full"}>
                    <table
                      style={{
                        "--table-fs": `${tableFontSize}px`,
                        fontSize: "var(--table-fs)",
                        width: isRotated ? "100%" : `${tableWidth}px`,
                        minWidth: isRotated ? 0 : "100%",
                      } as React.CSSProperties}
                      className="table-fixed border-collapse text-left"
                    >
                      <BookingTableColGroup
                        widths={columnWidths}
                        isRotated={isRotated}
                      />
                      <ResizableBookingTableHeader
                        isRotated={isRotated}
                        onResizeStart={startResizing}
                        onResetWidth={resetColumnWidth}
                      />

                      <tbody className="divide-y divide-slate-100">
                        {pos.map((po, poIdx) => {
                          const isSelesai = po.status === "Selesai";
                          const checkedCount = po.items.filter((i) => i.checked).length;
                          const totalItems = po.items.length;
                          const isKomplit = totalItems > 0 && checkedCount === totalItems;
                          const isSaving = savingCell?.startsWith(po.id);
                          const customer = customers.find((customer) => customer.id === po.idPelanggan);
                          const customerPhone = customer?.telpon || po.noTelponPelanggan;
                          const hasWhatsAppPhone = !!normalizeWhatsAppPhone(customerPhone);
                          const deliveryCountry = inferDeliveryCountry(po.rute);
                          const hasCompleteDeliveryAddress = isDeliveryAddressComplete(
                            customer,
                            deliveryCountry,
                          );

                          return (
                            <tr
                              key={po.id}
                              className={`group transition-colors duration-100 ${selectedIds.includes(po.id)
                                ? "bg-rose-50/50"
                                : isKomplit || isSelesai
                                  ? "bg-emerald-50/40 hover:bg-emerald-50/70"
                                  : "hover:bg-slate-50/60"
                                } ${isSaving ? "opacity-70" : ""}`}
                            >
                              {/* # */}
                              <td
                                style={{ fontSize: "calc(var(--table-fs) - 1px)" }}
                                className={`border-r border-slate-100 ${isRotated ? "px-1 py-1.5" : "px-2 py-2"} text-center font-mono select-none overflow-hidden ${isKomplit || isSelesai
                                    ? "bg-emerald-100/40 text-emerald-700 font-bold"
                                    : "bg-slate-50/80 text-slate-400"
                                  }`}
                              >
                                {poIdx + 1}
                              </td>

                              {/* Checkbox */}
                              <td className={`border-r border-slate-100 ${isRotated ? "px-1 py-1.5" : "px-2 py-2"} text-center overflow-hidden`}>
                                <input
                                  type="checkbox"
                                  checked={selectedIds.includes(po.id)}
                                  onChange={() => toggleSelect(po.id)}
                                  className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 w-3.5 h-3.5 cursor-pointer"
                                />
                              </td>

                              {/* Pelanggan */}
                              <td className={`border-r border-slate-100 ${isRotated ? "px-1 py-1" : "px-2 py-1.5"} align-middle overflow-hidden`}>
                                {isRotated ? (
                                  <div className="flex min-w-0 items-center gap-1">
                                    <div
                                      onClick={() => !isSelesai && setCustomerPickPO(po)}
                                      className="min-w-0 flex-1 cursor-pointer font-extrabold text-slate-800 break-words whitespace-normal leading-tight block min-h-[22px] hover:bg-rose-50 hover:ring-1 hover:ring-rose-200 rounded px-1 py-0.5 transition-all"
                                      title={isSelesai ? undefined : "Klik untuk ganti pelanggan"}
                                    >
                                      {po.namaPelanggan || "—"}
                                    </div>
                                    <DeliveryAddressStatusIcon
                                      complete={hasCompleteDeliveryAddress}
                                      country={deliveryCountry}
                                    />
                                  </div>
                                ) : (
                                  isSelesai ? (
                                    <div className="flex min-w-0 items-center gap-1">
                                      <span
                                        style={{ fontSize: "var(--table-fs)" }}
                                        className="min-w-0 flex-1 font-extrabold text-slate-800 truncate block"
                                      >
                                        {po.namaPelanggan || "—"}
                                      </span>
                                      <DeliveryAddressStatusIcon
                                        complete={hasCompleteDeliveryAddress}
                                        country={deliveryCountry}
                                      />
                                    </div>
                                  ) : (
                                    <div className="flex min-w-0 items-center gap-1">
                                      <div className="min-w-0 flex-1">
                                        <CustomerDropdownCell
                                          po={po}
                                          customers={customers}
                                          onSelect={(c) => handleCustomerChange(po.id, c)}
                                          style={{ fontSize: "var(--table-fs)" }}
                                          isRotated={!isRotated}
                                        />
                                      </div>
                                      <DeliveryAddressStatusIcon
                                        complete={hasCompleteDeliveryAddress}
                                        country={deliveryCountry}
                                      />
                                    </div>
                                  )
                                )}
                              </td>

                              {/* Total Berat */}
                              <td className={`border-r border-slate-100 ${isRotated ? "px-1 py-1" : "px-2 py-1.5"} align-middle overflow-hidden`}>
                                <div className="flex items-center gap-1">
                                  {!isRotated && <Weight size={10} className="text-slate-400 shrink-0" />}
                                  {isSelesai ? (
                                    <span
                                      style={{ fontSize: "var(--table-fs)" }}
                                      className={`font-bold text-slate-700 block ${isRotated ? "break-words whitespace-normal leading-tight" : "whitespace-nowrap"}`}
                                    >
                                      {po.totalKg.toFixed(1)} Kg
                                    </span>
                                  ) : (
                                    <div className="flex-1">
                                      <EditableCell
                                        value={po.totalKg.toFixed(1)}
                                        poId={po.id}
                                        field="totalKg"
                                        type="number"
                                        editingCell={editingCell}
                                        onStartEdit={setEditingCell}
                                        onSave={handleCellSave}
                                        className={isRotated ? "font-bold text-slate-700 break-words whitespace-normal leading-tight" : "font-bold text-slate-700 whitespace-nowrap"}
                                        style={{ fontSize: "var(--table-fs)" }}
                                        isRotated={!isRotated}
                                      />
                                    </div>
                                  )}
                                </div>
                              </td>

                              {/* Barang */}
                              <td className={`border-r border-slate-100 ${isRotated ? "px-1 py-1" : "px-2 py-1.5"} align-middle overflow-hidden`}>
                                <button
                                  onClick={() => setViewItemsPO(po)}
                                  className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded font-extrabold transition-all active:scale-95 w-full justify-center whitespace-normal ${isKomplit
                                      ? "bg-emerald-100/70 text-emerald-800 border border-emerald-200 hover:bg-emerald-200/70"
                                      : "bg-slate-50 border border-slate-200 text-slate-600 hover:bg-rose-50 hover:border-rose-100 hover:text-rose-600"
                                    }`}
                                  style={{ fontSize: "calc(var(--table-fs) - 1px)" }}
                                >
                                  {!isRotated && <Package size={10} className="shrink-0" />}
                                  {totalItems > 0 ? (
                                    isRotated ? (
                                      `${checkedCount}/${totalItems} ✓`
                                    ) : (
                                      `${totalItems} Barang (${checkedCount} ✓)`
                                    )
                                  ) : (
                                    isRotated ? "+" : "+ Tambah Barang"
                                  )}
                                </button>
                              </td>

                              {/* PIC — editable bebas */}
                              <td className={`border-r border-slate-100 ${isRotated ? "px-1 py-1" : "px-2 py-1.5"} align-middle overflow-hidden`}>
                                {isSelesai ? (
                                  <span
                                    style={{ fontSize: "calc(var(--table-fs) - 1px)" }}
                                    className={`font-bold text-slate-500 block ${isRotated ? "break-words whitespace-normal leading-tight" : "truncate"}`}
                                  >
                                    {po.pic || "—"}
                                  </span>
                                ) : (
                                  <EditableCell
                                    value={po.pic || ""}
                                    poId={po.id}
                                    field="pic"
                                    editingCell={editingCell}
                                    onStartEdit={setEditingCell}
                                    onSave={handleCellSave}
                                    className={isRotated ? "font-bold text-slate-600 break-words whitespace-normal leading-tight" : "font-bold text-slate-600 truncate"}
                                    style={{ fontSize: "calc(var(--table-fs) - 1px)" }}
                                    isRotated={!isRotated}
                                  />
                                )}
                              </td>

                              {/* Catatan */}
                              <td className={`border-r border-slate-100 ${isRotated ? "px-1 py-1" : "px-2 py-1.5"} align-middle overflow-hidden`}>
                                {isSelesai ? (
                                  po.catatan ? (
                                    <span
                                      style={{ fontSize: "calc(var(--table-fs) - 1px)" }}
                                      className={`italic block ${isRotated ? "text-slate-400 break-words whitespace-normal leading-tight" : "text-slate-400 line-clamp-1"}`}
                                    >
                                      📝 {po.catatan}
                                    </span>
                                  ) : null
                                ) : (
                                  <EditableCell
                                    value={po.catatan || ""}
                                    poId={po.id}
                                    field="catatan"
                                    editingCell={editingCell}
                                    onStartEdit={setEditingCell}
                                    onSave={handleCellSave}
                                    className={isRotated ? "text-slate-400 italic break-words whitespace-normal leading-tight" : "text-slate-400 italic line-clamp-1"}
                                    style={{ fontSize: "calc(var(--table-fs) - 1px)" }}
                                    isRotated={!isRotated}
                                  />
                                )}
                              </td>

                              {/* Status */}
                              <td className={`border-r border-slate-100 ${isRotated ? "px-1 py-1" : "px-2 py-1.5"} text-center align-middle overflow-hidden`}>
                                <span
                                  style={{ fontSize: "calc(var(--table-fs) - 1.5px)" }}
                                  className={`font-bold px-1 py-0.5 rounded select-none ${isRotated ? "block break-words whitespace-normal leading-tight" : "inline-block"} ${isSelesai
                                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                                    : "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                                    }`}
                                >
                                  {po.status}
                                </span>
                              </td>

                              {/* Aksi */}
                              <td className="px-1 py-1 text-right align-middle overflow-hidden">
                                {isSelesai ? (
                                  <div className="flex items-center justify-end gap-0.5">
                                    {!isShareMode && (
                                      <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white/90 p-0.5 shadow-sm">
                                        <button
                                          onClick={() => handleDeliveryAddressShare(po, "copy")}
                                          className={`${isRotated ? "p-1" : "p-1.5"} rounded-md text-indigo-600 hover:bg-indigo-50 transition-colors`}
                                          title="Salin link form alamat"
                                        >
                                          {deliveryLinkCopied === po.id
                                            ? <Check size={isRotated ? 11 : 13} strokeWidth={3} />
                                            : <Link2 size={isRotated ? 11 : 13} />}
                                        </button>
                                        <button
                                          onClick={() => handleDelete(po)}
                                          className={`${isRotated ? "p-1" : "p-1.5"} rounded-lg text-rose-500 hover:bg-rose-50 transition-colors border border-transparent hover:border-rose-100`}
                                          title="Hapus"
                                        >
                                          <Trash2 size={11} />
                                        </button>
                                        {hasWhatsAppPhone && (
                                          <button
                                            onClick={() => handleDeliveryAddressShare(po, "whatsapp")}
                                            className={`${isRotated ? "p-1" : "p-1.5"} rounded-md text-emerald-600 hover:bg-emerald-50 transition-colors`}
                                            title="Kirim form alamat via WhatsApp"
                                          >
                                            <MessageCircle size={isRotated ? 11 : 13} />
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-end gap-0.5 flex-wrap">
                                    {!isShareMode && (
                                      <>
                                        <button
                                          onClick={() => {
                                            setEditing(po);
                                            setShowForm(true);
                                          }}
                                          className={`${isRotated ? "p-1" : "p-1.5"} rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors border border-transparent hover:border-slate-200`}
                                          title="Edit & Ubah Jadwal"
                                        >
                                          <Pencil size={isRotated ? 11 : 13} />
                                        </button>
                                        <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white/90 p-0.5 shadow-sm">
                                          <button
                                            onClick={() => handleDeliveryAddressShare(po, "copy")}
                                            className={`${isRotated ? "p-1" : "p-1.5"} rounded-md text-indigo-600 hover:bg-indigo-50 transition-colors`}
                                            title="Salin link form alamat"
                                          >
                                            {deliveryLinkCopied === po.id
                                              ? <Check size={isRotated ? 11 : 13} strokeWidth={3} />
                                              : <Link2 size={isRotated ? 11 : 13} />}
                                          </button>
                                          {hasWhatsAppPhone && (
                                            <button
                                              onClick={() => handleDeliveryAddressShare(po, "whatsapp")}
                                              className={`${isRotated ? "p-1" : "p-1.5"} rounded-md text-emerald-600 hover:bg-emerald-50 transition-colors`}
                                              title="Kirim form alamat via WhatsApp"
                                            >
                                              <MessageCircle size={isRotated ? 11 : 13} />
                                            </button>
                                          )}
                                        </div>
                                      </>
                                    )}

                                    <button
                                      onClick={() => handleDelete(po)}
                                      className={`${isRotated ? "p-1" : "p-1.5"} rounded-lg text-rose-500 hover:bg-rose-50 transition-colors border border-transparent hover:border-rose-100`}
                                      title="Hapus"
                                    >
                                      <Trash2 size={11} />
                                    </button>

                                    {!isShareMode && (
                                      <button
                                        onClick={() => setConvertTarget(po)}
                                        className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-extrabold transition-all active:scale-95 shrink-0"
                                        title="Pindahkan ke Pesanan"
                                      >
                                        <ArrowRight size={9} strokeWidth={3} />
                                        Pindahkan
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>

                      {/* Footer total row */}
                      <tfoot>
                        <tr
                          className="bg-slate-50/80 border-t-2 border-slate-200 font-bold text-slate-600"
                          style={{ fontSize: "calc(var(--table-fs) - 1px)" }}
                        >
                          <td colSpan={3} className={`${isRotated ? "px-1 py-1.5" : "px-3 py-2"} text-right text-slate-500`}>Total</td>
                          <td className={`border-r border-slate-200 ${isRotated ? "px-1 py-1.5" : "px-3 py-2"} font-extrabold text-rose-600 whitespace-nowrap`}>
                            {totalBeratPOs.toFixed(1)} Kg
                          </td>
                          <td colSpan={5} className={`${isRotated ? "px-1 py-1.5" : "px-3 py-2"} text-slate-400`}>{pos.length} booking</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </motion.div>

          {/* ── Modals ── */}
          {showForm && (
            <PreOrderFormModal
              initial={editing}
              schedules={schedules}
              customers={customers}
              preOrders={allPreOrders}
              defaultScheduleId={schedule.id}
              onClose={() => { setShowForm(false); setEditing(null); setFocusedInput(null); }}
              onSubmit={handleSubmit}
              isRotated={isRotated}
            />
          )}

          {convertTarget && (
            <ConvertPreOrderModal
              preOrder={convertTarget}
              schedule={schedules.find((s) => s.id === convertTarget.idJadwal) || schedule}
              customers={customers}
              onClose={() => { setConvertTarget(null); setFocusedInput(null); }}
              onConverted={() => {
                setConvertTarget(null);
                setFocusedInput(null);
              }}
            />
          )}

          <AnimatePresence>
            {confirmModal.isOpen && (
              <ConfirmModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText="Hapus"
                type="danger"
                onClose={() => { setConfirmModal((p) => ({ ...p, isOpen: false })); setFocusedInput(null); }}
                onConfirm={confirmModal.onConfirm}
              />
            )}
          </AnimatePresence>

          {/* ── Items Edit Modal ── */}
          <AnimatePresence>
            {viewItemsPO && (
              <ItemsEditModal
                po={viewItemsPO}
                canShare={!isShareMode}
                onClose={() => { setViewItemsPO(null); setFocusedInput(null); }}
                onToggleCheck={handleToggleItemCheck}
                onSaveItems={async (poId, items) => {
                  await updatePreOrder(poId, { items });
                  // Sync viewItemsPO state
                  setViewItemsPO((prev) => prev ? { ...prev, items } : prev);
                }}
                isRotated={isRotated}
              />
            )}
          </AnimatePresence>

          {/* ── Customer Picker Modal (rotated landscape mode) ── */}
          <AnimatePresence>
            {customerPickPO && (
              <CustomerPickerModal
                po={customerPickPO}
                customers={customers}
                onSelect={(c) => { handleCustomerChange(customerPickPO.id, c); setFocusedInput(null); }}
                onClose={() => { setCustomerPickPO(null); setFocusedInput(null); }}
              />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {printReview && (
              <ConfirmModal
                isOpen
                type="warning"
                title="Ada alamat belum lengkap"
                message={<PrintReviewMessage items={printReview} />}
                confirmText="Tetap cetak"
                onClose={() => setPrintReview(null)}
                onConfirm={() => openDeliveryAddressPrint(printReview)}
              />
            )}
          </AnimatePresence>

          {/* ── Bulk Action Bar ── */}
          <AnimatePresence>
            {selectedIds.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 80 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 80 }}
                className="fixed bottom-20 sm:bottom-6 left-0 right-0 mx-auto w-[calc(100%-2rem)] max-w-sm bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-2xl border border-slate-800 flex items-center justify-between gap-3 z-[90]"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-rose-500/20 border border-rose-500/30 flex items-center justify-center shrink-0">
                    <CheckCircle2 size={14} className="text-rose-400" />
                  </div>
                  <div>
                    <p className="whitespace-nowrap text-xs font-extrabold text-white leading-none">{selectedIds.length} Terpilih</p>
                    <p className="whitespace-nowrap text-[10px] text-slate-400 font-semibold mt-0.5">
                      {pos.filter((p) => selectedIds.includes(p.id)).reduce((sum, p) => sum + p.totalKg, 0).toFixed(1)} Kg terpilih
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedIds([])}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-all"
                  >
                    <X size={14} />
                  </button>
                  <button
                    onClick={handleDeliveryAddressBatchPrint}
                    className="flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2 bg-indigo-500 hover:bg-indigo-400 text-white text-[11px] font-extrabold rounded-xl shadow-md transition-all active:scale-95"
                    title="Cetak alamat booking yang dicentang"
                    aria-label="Cetak alamat booking yang dicentang"
                  >
                    <Printer size={13} />
                    <span className="hidden min-[400px]:inline">Cetak</span>
                  </button>
                  <button
                    onClick={shareMultipleWA}
                    className="flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold rounded-xl shadow-md transition-all active:scale-95"
                  >
                    <MessageCircle size={13} />
                    Bagikan WA
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Custom Virtual Keyboard (rotated inside content area) ── */}
          {focusedInput && (
            <VirtualKeyboard
              inputEl={focusedInput}
              onClose={() => setFocusedInput(null)}
            />
          )}
        </div>

        {/* Cetak seluruh alamat pada batch aktif. */}
        <AnimatePresence>
          {!isRotated && !isShareMode && pos.length > 0 && selectedIds.length === 0 && (
            <motion.button
              initial={{ opacity: 0, scale: 0.9, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 18 }}
              onClick={handleDeliveryAddressBatchPrint}
              className="group fixed bottom-[calc(96px+env(safe-area-inset-bottom))] right-6 z-[80] flex items-center gap-3 rounded-2xl border border-slate-700/80 bg-slate-950 px-3 py-2.5 text-left text-white shadow-2xl shadow-slate-950/30 transition-all hover:-translate-y-0.5 hover:bg-slate-900 active:scale-95 sm:bottom-6"
              title="Cetak seluruh alamat batch ini dalam A4 dua kolom"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-lg shadow-indigo-500/25 transition-transform group-hover:scale-105">
                <Printer size={19} strokeWidth={2.3} />
              </span>
              <span className="hidden min-w-0 pr-1 sm:block">
                <span className="block text-[9px] font-black uppercase tracking-[0.16em] text-indigo-300">
                  Batch Saat Ini
                </span>
                <span className="mt-0.5 block whitespace-nowrap text-xs font-extrabold">
                  Cetak {pos.length} Alamat · A4 2 Kolom
                </span>
              </span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* Kontrol mode putar berada di overlay tersendiri agar tidak ikut scroll tabel. */}
        {isRotated && (
          <div
            className="pointer-events-none fixed z-[10010]"
            style={{
              top: 0,
              left: "100%",
              width: "100vh",
              height: "100vw",
              transform: "rotate(90deg)",
              transformOrigin: "top left",
            }}
          >
            <button
              onClick={() => setIsRotated(false)}
              className="pointer-events-auto absolute bottom-6 left-6 flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-900/90 backdrop-blur text-white rounded-xl text-xs font-extrabold shadow-2xl transition-all active:scale-90"
            >
              <RotateCw size={12} className="animate-spin-slow" />
              Vertikal
            </button>

            {isShareMode && (
              <motion.button
                initial={{ opacity: 0, scale: 0.8, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.8, y: 20 }}
                onClick={onOpenCreateForm}
                className="pointer-events-auto absolute bottom-6 right-6 h-14 w-14 rounded-full bg-rose-600 hover:bg-rose-500 text-white shadow-2xl shadow-rose-500/40 flex items-center justify-center transition-all active:scale-90"
                title="Tambah Booking"
              >
                <Plus size={22} strokeWidth={2.5} />
              </motion.button>
            )}

            {!isShareMode && pos.length > 0 && (
              <motion.button
                initial={{ opacity: 0, scale: 0.8, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.8, y: 20 }}
                onClick={handleDeliveryAddressBatchPrint}
                className="pointer-events-auto absolute bottom-6 right-6 flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white shadow-2xl transition-all hover:bg-slate-900 active:scale-95"
                title={selectedIds.length ? "Cetak alamat booking yang dicentang" : "Cetak seluruh alamat batch ini"}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500">
                  <Printer size={16} strokeWidth={2.4} />
                </span>
                <span className="text-left">
                  <span className="block text-[8px] font-black uppercase tracking-wider text-indigo-300">
                    {selectedIds.length ? "Cetak Terpilih" : "Cetak Batch"}
                  </span>
                  <span className="block text-[10px] font-extrabold">{selectedIds.length || pos.length} Alamat</span>
                </span>
              </motion.button>
            )}
          </div>
        )}

        {/* Share Mode FAB pada tampilan mobile normal (belum diputar). */}
        <AnimatePresence>
          {!isRotated && isShareMode && (
            <motion.button
              initial={{ opacity: 0, scale: 0.8, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.8, y: 20 }}
              onClick={onOpenCreateForm}
              className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full bg-rose-600 hover:bg-rose-500 text-white shadow-2xl shadow-rose-500/40 flex items-center justify-center transition-all active:scale-90"
              title="Tambah Booking"
            >
              <Plus size={22} strokeWidth={2.5} />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
