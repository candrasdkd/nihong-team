import { useCallback, useEffect, useRef, useState } from "react";
import { DepartureSchedule, PreOrder, PreOrderItem, Customer } from "../types";
import { listenPreOrders, listenPreOrdersBySchedule, updatePreOrder, deletePreOrder } from "../services/preOrdersFirebase";
import { setScheduleUsedWeight } from "../services/schedulesFirebase";
import { buildPublicUrl } from "../utils/publicUrl";
import { capacityOverflowKg } from "../utils/bookingWarnings";
import { UNSCHEDULED_SCHEDULE_ID } from "./usePreOrders";
import { formatDate, formatIDR } from "../utils/format";

// ─── Types ─────────────────────────────────────────────────────────────────

export interface EditingCell {
  poId: string;
  field: "namaPelanggan" | "noTelponPelanggan" | "totalKg" | "catatan" | "pic";
}

interface ConfirmModalState {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
}

// ─── Hook ──────────────────────────────────────────────────────────────────

export function usePreOrderDetail(
  schedule: DepartureSchedule,
  schedules: DepartureSchedule[],
  allPreOrders: PreOrder[],
  setShowForm: (v: boolean) => void,
  setEditing: (v: PreOrder | null) => void,
  setConvertTarget: (v: PreOrder | null) => void,
  handleSubmit: (data: Omit<PreOrder, "id" | "createdAt" | "updatedAt">) => Promise<void>,
  showToast?: (message: string, type: "success" | "error" | "info" | "warning") => void,
  /** Halaman dibuka lewat share link publik: tidak boleh menulis ke jadwal. */
  isShareMode = false,
) {
  const [pos, setPOs] = useState<PreOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null);
  const [savingCell, setSavingCell] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {},
  });
  const [viewItemsPO, setViewItemsPO] = useState<PreOrder | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const reconciledScheduleIdRef = useRef<string | null>(null);

  // ─── Live listener ────────────────────────────────────────────────────────
  useEffect(() => {
    setLoading(true);
    if (schedule.id === UNSCHEDULED_SCHEDULE_ID) {
      const unsub = listenPreOrders((rows) => {
        const orphanRows = rows.filter((p) => !schedules.some((s) => s.id === p.idJadwal));
        setPOs(orphanRows);
        setLoading(false);
      });
      return () => unsub();
    } else {
      const unsub = listenPreOrdersBySchedule(schedule.id, (rows) => {
        setPOs(rows);
        setLoading(false);
      });
      return () => unsub();
    }
  }, [schedule.id, schedules]);

  // ─── Toast helper ─────────────────────────────────────────────────────────
  const toast = (message: string, type: "success" | "error" | "info" | "warning" = "success") => {
    showToast?.(message, type);
  };

  // ─── Inline Cell Save ─────────────────────────────────────────────────────
  const handleCellSave = useCallback(
    async (poId: string, field: EditingCell["field"], rawVal: string) => {
      setEditingCell(null);
      const po = pos.find((p) => p.id === poId);
      if (!po) return;

      let newVal: string | number = rawVal;
      if (field === "totalKg") {
        newVal = parseFloat(String(rawVal).replace(",", ".")) || 0;
        if (newVal === po.totalKg) return;
      } else {
        if (rawVal === (po[field] ?? "")) return;
      }

      setSavingCell(poId + field);
      try {
        await updatePreOrder(poId, { [field]: newVal });
        const overKg = field === "totalKg"
          ? capacityOverflowKg(schedule, pos, poId, Number(newVal))
          : 0;
        if (overKg > 0) {
          // Sama seperti form booking: kapasitas hanya diperingatkan, tidak diblokir.
          toast(
            `Berat tersimpan, tapi jadwal kelebihan ${overKg.toFixed(1)} Kg dari kapasitas ${schedule.slotBeratKg} Kg.`,
            "warning",
          );
        } else {
          toast("Berhasil diperbarui");
        }
      } catch (err: any) {
        toast(err.message || "Gagal menyimpan", "error");
      } finally {
        setSavingCell(null);
      }
    },
    [pos, schedule]
  );

  // ─── Toggle item check ────────────────────────────────────────────────────
  async function handleToggleItemCheck(po: PreOrder, itemIdx: number) {
    const updatedItems = po.items.map((item, idx) =>
      idx === itemIdx ? { ...item, checked: !item.checked } : item
    );
    await updatePreOrder(po.id, { items: updatedItems });
    setViewItemsPO((prev) => {
      if (!prev || prev.id !== po.id) return prev;
      const updated = [...prev.items];
      updated[itemIdx] = { ...updated[itemIdx], checked: !updated[itemIdx].checked };
      return { ...prev, items: updated };
    });
  }

  // ─── Save items (dari modal daftar barang) ────────────────────────────────
  async function handleSaveItems(poId: string, items: PreOrderItem[]) {
    await updatePreOrder(poId, { items });
    // Sync viewItemsPO state
    setViewItemsPO((prev) => prev ? { ...prev, items } : prev);
  }

  // ─── Share link jadwal (publik) ───────────────────────────────────────────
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

  // ─── Delete ───────────────────────────────────────────────────────────────
  function handleDelete(po: PreOrder) {
    setConfirmModal({
      isOpen: true,
      title: "Hapus Booking",
      message: `Yakin ingin menghapus pre order "${po.namaPelanggan}"? Berat ${po.totalKg} Kg akan dikembalikan ke jadwal.`,
      onConfirm: async () => {
        try {
          await deletePreOrder(po.id);
          toast("Booking berhasil dihapus");
        } catch {
          toast("Gagal menghapus pre order", "error");
        }
      },
    });
  }

  // ─── WhatsApp (single) ────────────────────────────────────────────────────
  function shareWA(po: PreOrder) {
    const sch = schedules.find((s) => s.id === po.idJadwal);
    const lastDropDate = sch?.tanggalLastDrop ? formatDate(sch.tanggalLastDrop) : "-";
    const feeJastiper = sch?.hargaFeeJastiper ? formatIDR(sch.hargaFeeJastiper) : "Rp 0";
    const totalItems = po.items.length;
    const checkedItems = po.items.filter((item) => item.checked).length;
    const allChecked = totalItems > 0 && checkedItems === totalItems;
    const statusBarang = allChecked
      ? `✅ Semua barang sudah lengkap (${totalItems}/${totalItems})`
      : `⚠️ Barang belum lengkap (${checkedItems}/${totalItems} sudah di-check)`;
    const itemsText = po.items
      .map((item) => `${item.checked ? "✅" : "⬜"} ${item.namaBarang}`)
      .join("\n");
    const msg =
      `*Jastiper:* ${po.namaJastiper || "-"}\n` +
      `*Rute:* ${po.rute || "-"}\n` +
      `*Last Drop:* ${lastDropDate}\n` +
      `*Keberangkatan:* ${formatDate(po.tanggalBerangkat)}\n` +
      `*Fee Jastip:* ${feeJastiper} / Kg\n` +
      `*Konsumen:* ${po.namaPelanggan}\n` +
      `*Total Berat:* ${po.totalKg.toFixed(1)} Kg\n` +
      `*Status Barang:* ${statusBarang}\n\n` +
      `*Daftar Barang:*\n${itemsText}`;
    window.open(
      `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  // ─── WhatsApp (bulk) ──────────────────────────────────────────────────────
  function openBulkWhatsApp(bookings: PreOrder[]) {
    if (!bookings.length) return;
    const feeJastiper = schedule.hargaFeeJastiper
      ? formatIDR(schedule.hargaFeeJastiper)
      : "Rp 0";
    const totalBeratTerpilih = bookings.reduce((sum, po) => sum + po.totalKg, 0);
    const header =
      `*Jastiper:* ${schedule.namaJastiper}\n` +
      `*Rute:* ${schedule.rute}\n` +
      `*Last Drop:* ${formatDate(schedule.tanggalLastDrop)}\n` +
      `*Keberangkatan:* ${formatDate(schedule.tanggalBerangkat)}\n` +
      `*Fee Jastip:* ${feeJastiper} / Kg`;
    const poDetails = bookings
      .map((po, i) => {
        const total = po.items.length;
        const checked = po.items.filter((item) => item.checked).length;
        const statusIcon = total > 0 && checked === total ? "✅" : "⚠️";
        const statusText = total > 0 && checked === total ? "Lengkap" : "Belum lengkap";
        return `${i + 1}. ${statusIcon} ${po.namaPelanggan} (${po.totalKg.toFixed(1)} Kg) — ${statusText}`;
      })
      .join("\n");
    const msg = `${header}\n\n*Konsumen:*\n${poDetails}`;
    window.open(
      `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  function shareMultipleWA() {
    const selected = pos.filter((p) => selectedIds.includes(p.id));
    openBulkWhatsApp(selected);
  }

  function shareAllWA() {
    openBulkWhatsApp(pos);
  }

  // ─── Select toggle ────────────────────────────────────────────────────────
  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  // ─── Customer change (dropdown) ───────────────────────────────────────────
  const handleCustomerChange = useCallback(
    async (poId: string, customer: Customer) => {
      const po = pos.find((p) => p.id === poId);
      if (!po) return;
      // Skip jika tidak ada perubahan
      if (po.idPelanggan === customer.id) return;
      setSavingCell(poId + "namaPelanggan");
      try {
        await updatePreOrder(poId, {
          idPelanggan: customer.id || "",
          namaPelanggan: customer.nama || "",
          noTelponPelanggan: customer.telpon || "",
        });
        toast(`Pelanggan diubah ke ${customer.nama}`);
      } catch (err: any) {
        toast(err.message || "Gagal menyimpan", "error");
      } finally {
        setSavingCell(null);
      }
    },
    [pos]
  );

  // ─── Derived ─────────────────────────────────────────────────────────────
  const totalBeratPOs = pos.reduce((s, p) => s + (p.totalKg || 0), 0);

  // ─── Sinkron berat terpakai jadwal dari total booking live ────────────────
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

  return {
    // state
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
    linkCopied,
    // actions
    handleShareLink,
    handleSaveItems,
    handleCellSave,
    handleCustomerChange,
    handleToggleItemCheck,
    handleDelete,
    shareWA,
    shareMultipleWA,
    shareAllWA,
    toggleSelect,
    // derived
    totalBeratPOs,
  };
}
