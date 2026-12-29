import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSettings } from "../context/settingsContext";
import { Customer, ExtendedOrder } from "../types";
import { HeroPageHeader } from "../components/ui/HeroPageHeader";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { OrderFormModal } from "../components/Order/OrderFormModal";
import { InvoiceModal } from "../components/Order/InvoiceModal";
import { formatCurrency } from "../utils/format";
import { buildUnpaidRecap, resolveOrderCustomer, summarizeSelectedProfit } from "../utils/orders";
import { useOrders } from "../hooks/useOrders";
import { ORDER_STATUSES, FAB_COLOR_CLASS } from "../utils/constants";
import { AnimatePresence, motion } from "framer-motion";
import {
  MessageCircle,
  Plus,
  FileText,
  Search,
  Box,
  AlertCircle,
  CheckCircle2,
  Download,
  Scale,
  ShoppingBag,
  ArrowUpDown,
  SlidersHorizontal,
  Calculator,
  X,
} from "lucide-react";
import { exportOrdersToExcel } from "../utils/exportExcelLazy";
import { ConfirmModal } from "../components/ui/ConfirmModal";
import { OrderWhatsAppModal } from "../components/Order/OrderWhatsAppModal";
import { countOrdersNeedingPrice } from "../services/ordersFirebase";
import { MiniStatCard } from "../components/Order/OrderBadges";
import { ImagePreview } from "../components/Order/ImagePreview";
import { MobileOrderCard } from "../components/Order/MobileOrderCard";
import { ExpandableOrderRow } from "../components/Order/ExpandableOrderRow";
import { useAdminOutlet } from "../hooks/useAdminOutlet";
import { OrderDetailModal } from "../components/Order/OrderDetailModal";

// ===== MAIN PAGE COMPONENT =====
export function OrdersPage({
  customers,
  formTrigger = 0,
  onFormTriggerConsumed,
}: {
  customers: Customer[];
  formTrigger?: number;
  onFormTriggerConsumed?: () => void;
}) {
  const { showToast: toast } = useAdminOutlet();
  const { unitPrice } = useSettings();
  const {
    q,
    setQ,
    statusFilter,
    setStatusFilter,
    currencyFilter,
    setCurrencyFilter,
    sortBy,
    setSortBy,
    sortOrder,
    setSortOrder,
    orders,
    loading, error, retry,
    loadingMore,
    hasMore,
    loadMore,
    fetchAllFilteredOrders,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    editing,
    setEditing,
    showForm,
    setShowForm,
    selectedIds,
    setSelectedIds,
    selectedOrders,
    isPreviewOpen,
    setIsPreviewOpen,
    previewSrc,
    setPreviewSrc,
    previewPhone,
    setPreviewPhone,
    previewCustomerName,
    setPreviewCustomerName,
    selectedOrderDetail,
    setSelectedOrderDetail,
    confirmModal,
    setConfirmModal,
    showInvoice,
    setShowInvoice,
    expandedRows,
    setExpandedRows,
    displayedOrders,
    metrics,
    openPreview,
    showToast,
    handleDelete,
    handleInvoiceClick,
    handleSubmitOrder,
  } = useOrders({ customers, unitPrice, showToast: toast });

  // Jumlah pesanan yang belum punya harga, dihitung ulang setiap daftar dimuat ulang.
  const [needsPriceCount, setNeedsPriceCount] = useState(0);
  useEffect(() => {
    if (loading) return;
    let active = true;
    countOrdersNeedingPrice()
      .then((n) => active && setNeedsPriceCount(n))
      .catch((err) => console.warn("Gagal menghitung pesanan tanpa harga:", err));
    return () => {
      active = false;
    };
  }, [loading, orders]);
  const showNeedsPrice = () => {
    setStatusFilter("");
    setCurrencyFilter("");
    setDateFrom("");
    setDateTo("");
    setSortBy("totalPembayaran");
    setSortOrder("asc");
  };

  const navigate = useNavigate();
  const [whatsAppModalOrder, setWhatsAppModalOrder] = useState<ExtendedOrder | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [profitMode, setProfitMode] = useState(false);
  const hasSecondaryFilter = Boolean(dateFrom || dateTo || currencyFilter || sortBy !== "tanggal" || sortOrder !== "desc");

  const toggleOrderSelection = (id: string) => {
    if (!id) return;
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedProfitSummary = useMemo(
    () => summarizeSelectedProfit(selectedOrders, unitPrice),
    [selectedOrders, unitPrice],
  );

  // Auto-open create form when triggered by SpeedDialFAB
  useEffect(() => {
    if (formTrigger > 0) {
      setEditing(null);
      setShowForm(true);
      onFormTriggerConsumed?.();
    }
  }, [formTrigger, onFormTriggerConsumed]);

  const handleShareAdminRekap = async () => {
    if (loading || error) return;
    try {
      const allFilteredOrders = await fetchAllFilteredOrders();
      const message = buildUnpaidRecap(allFilteredOrders, unitPrice);
      if (!message) { showToast("Tidak ada pesanan belum lunas untuk direkap.", "info"); return; }

      const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
      try {
        await navigator.clipboard.writeText(message);
        showToast("Rekap disalin ke clipboard!", "success");
      } catch {
        showToast("Rekap dibuka di WhatsApp, tetapi gagal disalin ke clipboard", "error");
      }
    } catch {
      showToast("Gagal memuat atau menyalin rekap", "error");
    }
  };

  const handleExportOrders = async () => {
    setIsExporting(true);
    try {
      const allFilteredOrders = await fetchAllFilteredOrders();
      await exportOrdersToExcel(allFilteredOrders, unitPrice);
    } catch {
      showToast("Gagal memuat pesanan untuk export", "error");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-base pb-28 font-sans text-slate-800 relative">
      <div className="page-container space-y-4">
        
        <HeroPageHeader
          badgeIcon={Box}
          badgeLabel="Modul Manajemen Administrasi"
          title="Manajemen Pesanan"
          description="Pantau pesanan pelanggan, verifikasi status pembayaran, hitung berat muatan kargo, dan cetak invoice jastip secara otomatis."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => { setEditing(null); setShowForm(true); }} variant="primary" className="font-bold">
                <Plus className="w-4 h-4 mr-2 stroke-[3]" /> Buat Pesanan
              </Button>
              <Button variant="outline" disabled={loading || Boolean(error) || isExporting} onClick={() => void handleExportOrders()} className="font-bold">
                <Download className="w-4 h-4 mr-2" /> {isExporting ? "Menyiapkan Export..." : "Export Excel"}
              </Button>
            </div>
          }
        />

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}<button onClick={retry} className="ml-3 min-h-11 font-bold underline">Coba lagi</button></div>}
        {loading && displayedOrders.length === 0 && <p role="status" className="text-sm text-slate-500">Memuat pesanan...</p>}

        {/* ── Mini Stats Grid ── */}
        <div className="hidden sm:grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MiniStatCard
            label="Total Pesanan"
            value={metrics.totalOrders}
            sub="Pesanan terfilter"
            icon={ShoppingBag}
            colorClass="text-brand-navy bg-brand-navy/5"
            index={0}
          />
          <MiniStatCard
            label="Total Berat"
            value={`${metrics.totalKg} Kg`}
            sub="Total kargo terisi"
            icon={Scale}
            colorClass="text-purple-600 bg-purple-50"
            index={1}
          />
          <MiniStatCard
            label="Belum Lunas"
            value={metrics.unpaidCount}
            sub={`${metrics.unpaidPercent}% dari total`}
            icon={AlertCircle}
            colorClass="text-amber-600 bg-amber-50"
            index={2}
          />
          <MiniStatCard
            label="Selesai"
            value={metrics.paidCount}
            sub={`${metrics.paidPercent}% lunas total`}
            icon={CheckCircle2}
            colorClass="text-emerald-600 bg-emerald-50"
            index={3}
          />
        </div>
        {!loading && hasMore && !q.trim() && (
          <p className="hidden sm:block -mt-3 text-xs font-medium text-slate-500">
            Ringkasan menghitung {orders.length} pesanan yang sudah dimuat. Muat halaman berikutnya untuk memperbaruinya.
          </p>
        )}

        {/* ── Toolbar & Filters ── */}
        <div className="bg-surface-card/80 backdrop-blur-md p-3 sm:p-4 rounded-card border border-surface-border shadow-card space-y-2.5 sm:space-y-4">
          
          {/* Main Search & Status Filters */}
          <div className="flex flex-col lg:flex-row gap-2.5 sm:gap-3 justify-between items-stretch lg:items-center">
            {/* Search Bar + Mobile Filter Toggle */}
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 stroke-[2.5]" />
                <Input
                  placeholder="Cari pelanggan, nomor order, barang..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="pl-9 sm:pl-10 pr-4 py-2 sm:py-2.5 w-full border-0 bg-slate-50 focus:bg-white ring-1 ring-surface-border focus:ring-2 focus:ring-brand-navy/20 focus:shadow-md rounded-input transition-all font-semibold text-xs sm:text-sm text-slate-800 placeholder-slate-400"
                />
              </div>
              <button
                type="button"
                onClick={() => setProfitMode((v) => !v)}
                aria-pressed={profitMode}
                title="Mode Hitung Profit: klik card pesanan untuk menjumlahkan profit"
                className={`inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-input border px-2.5 sm:px-3 text-xs font-bold transition-colors ${
                  profitMode
                    ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                    : "border-surface-border bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Calculator size={15} />
                <span className="sm:hidden">Profit</span>
                <span className="hidden sm:inline">Hitung Profit</span>
              </button>
              <button
                type="button"
                onClick={() => setShowMobileFilters((v) => !v)}
                aria-expanded={showMobileFilters}
                aria-label="Filter tanggal, mata uang, dan urutan"
                className={`sm:hidden relative inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-input border transition-colors ${
                  showMobileFilters || hasSecondaryFilter
                    ? "border-brand-navy/30 bg-brand-navy/5 text-brand-navy"
                    : "border-surface-border bg-slate-50 text-slate-500"
                }`}
              >
                <SlidersHorizontal size={16} />
                {hasSecondaryFilter && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-brand-orange" />
                )}
              </button>
            </div>

            {/* Filter Status */}
            <div className="flex bg-slate-100 p-0.5 rounded-input border border-surface-border max-w-full overflow-x-auto shrink-0">
              <button
                onClick={() => setStatusFilter("")}
                className={`flex-1 sm:flex-none text-center px-3 sm:px-4 py-1.5 sm:py-2 rounded-input text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all duration-200 min-h-[32px] sm:min-h-[36px] ${statusFilter === "" ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
              >
                Semua
              </button>
              {ORDER_STATUSES.map((s) => {
                const label =
                  s === "Belum Membayar"
                    ? "Belum Bayar"
                    : s === "DP Terbayar"
                    ? "DP Terbayar"
                    : "Selesai";
                return (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={`flex-1 sm:flex-none text-center px-3 sm:px-4 py-1.5 sm:py-2 rounded-input text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all duration-200 min-h-[32px] sm:min-h-[36px] ${statusFilter === s ? "bg-white text-brand-navy shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {q.trim() && (
            <p className="text-[11px] font-medium text-slate-500">
              Pencarian mencocokkan semua pesanan dalam filter aktif; hasil ditampilkan 15 per halaman.
            </p>
          )}

          {/* Date, Currency, and Sort row (always visible on desktop, collapsible on mobile) */}
          <div className={`${showMobileFilters ? "grid" : "hidden"} sm:grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 pt-2 border-t border-surface-border`}>
            {/* Filter Tanggal */}
            <div className="flex items-center gap-1.5 bg-slate-50 p-1.5 rounded-xl border border-slate-200/40">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="flex-1 min-w-0 px-2 py-1 rounded-lg border-0 !text-[11px] sm:!text-xs font-bold text-slate-600 bg-white shadow-xs focus:ring-2 focus:ring-blue-500 outline-none text-center"
                title="Dari Tanggal"
              />
              <span className="text-slate-400 text-[10px] font-extrabold px-0.5">s/d</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="flex-1 min-w-0 px-2 py-1 rounded-lg border-0 !text-[11px] sm:!text-xs font-bold text-slate-600 bg-white shadow-xs focus:ring-2 focus:ring-blue-500 outline-none text-center"
                title="Sampai Tanggal"
              />
              {(dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setDateFrom("");
                    setDateTo("");
                  }}
                  aria-label="Reset filter tanggal"
                  title="Reset tanggal"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-slate-400 shadow-xs hover:bg-rose-50 hover:text-rose-600 transition-colors"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Filter Mata Uang */}
            <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-200/40" role="group" aria-label="Filter mata uang">
              {([
                { value: "", label: "Semua" },
                { value: "IDR", label: "Rupiah (Rp)" },
                { value: "JPY", label: "Yen (¥)" },
              ] as const).map((opt) => (
                <button
                  key={opt.value || "all"}
                  type="button"
                  onClick={() => setCurrencyFilter(opt.value)}
                  aria-pressed={currencyFilter === opt.value}
                  className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap ${
                    currencyFilter === opt.value
                      ? "bg-white text-brand-navy shadow-xs"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-xl border border-slate-200/40">
              <ArrowUpDown size={13} className="text-slate-400 stroke-[2.5] ml-1.5" />
              <select
                value={`${sortBy}-${sortOrder}`}
                onChange={(e) => {
                  const [field, order] = e.target.value.split("-");
                  setSortBy(field);
                  setSortOrder(order as "asc" | "desc");
                }}
                className="flex-1 bg-transparent border-0 !text-[11px] sm:!text-xs font-bold text-slate-600 outline-none cursor-pointer focus:ring-0 py-1"
              >
                <option value="tanggal-desc">Terbaru (Tanggal ↓)</option>
                <option value="tanggal-asc">Terlama (Tanggal ↑)</option>
                <option value="keuntungan-desc">Profit Terbesar (Profit ↓)</option>
                <option value="keuntungan-asc">Profit Terkecil (Profit ↑)</option>
                <option value="namaPelanggan-asc">Nama Pelanggan (A-Z)</option>
                <option value="namaPelanggan-desc">Nama Pelanggan (Z-A)</option>
                <option value="totalPembayaran-desc">Tagihan Terbesar</option>
                <option value="totalPembayaran-asc">Tagihan Terkecil</option>
              </select>
            </div>
          </div>
        </div>

        {!currencyFilter && (sortBy === "totalPembayaran" || sortBy === "keuntungan") && (
          <p className="-mt-1 px-1 text-[11px] sm:text-xs font-medium text-slate-500">
            Urutan ini membandingkan angka Yen dan Rupiah apa adanya. Pilih satu mata uang di filter agar urutannya akurat.
          </p>
        )}

        <AnimatePresence>
          {needsPriceCount > 0 && !(sortBy === "totalPembayaran" && sortOrder === "asc") && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              role="status"
              className="flex items-center justify-between gap-2.5 rounded-card border border-amber-200 bg-amber-50 px-3 sm:px-3.5 py-1.5 sm:py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm text-amber-900">
                <AlertCircle size={15} className="shrink-0 text-amber-600" />
                <span>
                  <strong>{needsPriceCount} pesanan</strong> belum ada harganya.
                </span>
              </div>
              <button
                type="button"
                onClick={showNeedsPrice}
                className="min-h-[36px] sm:min-h-[44px] shrink-0 rounded-input px-2.5 sm:px-3 text-xs sm:text-sm font-bold text-amber-800 hover:bg-amber-100"
              >
                Tampilkan
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Desktop Table View ── */}
        <div className="hidden sm:block bg-surface-card/80 backdrop-blur rounded-card border border-surface-border shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-surface-border text-slate-400 uppercase tracking-widest text-[9px] font-extrabold whitespace-nowrap">
                <tr>
                  <th className="px-4 py-4 w-4">
                    <input
                      type="checkbox"
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      aria-label="Pilih semua pesanan yang tampil"
                      checked={
                        displayedOrders.length > 0 &&
                        displayedOrders.every((o) => selectedIds.includes(o.id || ""))
                      }
                      onChange={(e) => {
                        // Hanya pesanan yang tampil, sama seperti "Pilih Semua" di mobile.
                        const displayedIds = displayedOrders.map((o) => o.id || "");
                        const displayedSet = new Set(displayedIds);
                        setSelectedIds((prev) => e.target.checked
                          ? Array.from(new Set([...prev, ...displayedIds]))
                          : prev.filter((id) => !displayedSet.has(id)));
                      }}
                    />
                  </th>
                  <th
                    className="px-4 py-4 cursor-pointer hover:text-slate-700 select-none group"
                    onClick={() => {
                      if (sortBy === "namaPelanggan") {
                        setSortOrder(sortOrder === "asc" ? "desc" : "asc");
                      } else {
                        setSortBy("namaPelanggan");
                        setSortOrder("asc");
                      }
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Pelanggan</span>
                      <ArrowUpDown size={11} className={`transition-opacity duration-200 ${sortBy === "namaPelanggan" ? "opacity-100 text-blue-500" : "opacity-0 group-hover:opacity-50"}`} />
                    </div>
                  </th>
                  <th className="px-4 py-4">Detail Barang</th>
                  <th className="px-4 py-4">Status</th>
                  <th
                    className="px-4 py-4 text-right cursor-pointer hover:text-slate-700 select-none group"
                    onClick={() => {
                      if (sortBy === "totalPembayaran") {
                        setSortOrder(sortOrder === "asc" ? "desc" : "asc");
                      } else {
                        setSortBy("totalPembayaran");
                        setSortOrder("desc");
                      }
                    }}
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      <span>Tagihan</span>
                      <ArrowUpDown size={11} className={`transition-opacity duration-200 ${sortBy === "totalPembayaran" ? "opacity-100 text-blue-500" : "opacity-0 group-hover:opacity-50"}`} />
                    </div>
                  </th>
                  <th
                    className="px-4 py-4 text-right cursor-pointer hover:text-slate-700 select-none group"
                    onClick={() => {
                      if (sortBy === "keuntungan") {
                        setSortOrder(sortOrder === "asc" ? "desc" : "asc");
                      } else {
                        setSortBy("keuntungan");
                        setSortOrder("desc");
                      }
                    }}
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      <span>Profit</span>
                      <ArrowUpDown size={11} className={`transition-opacity duration-200 ${sortBy === "keuntungan" ? "opacity-100 text-blue-500" : "opacity-0 group-hover:opacity-50"}`} />
                    </div>
                  </th>
                  <th className="px-4 py-4 text-center">Foto</th>
                  <th className="px-4 py-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/70">
                {loading && displayedOrders.length === 0 ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td colSpan={8} className="px-4 py-4">
                        <div className="h-5 rounded-lg bg-slate-100" />
                      </td>
                    </tr>
                  ))
                ) : displayedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center">
                      <div className="flex flex-col items-center justify-center text-slate-400">
                        <div className="bg-slate-50 p-4 rounded-2xl mb-3 border border-slate-100">
                          <Box className="w-8 h-8 opacity-40 text-slate-500" />
                        </div>
                        <p className="font-bold text-slate-500 text-sm">Tidak ada pesanan ditemukan.</p>
                        <p className="text-[11px] text-slate-400 mt-1">Coba sesuaikan filter pencarian atau tanggal Anda.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  displayedOrders.map((o) => (
                    <ExpandableOrderRow
                      key={o.id || ""}
                      order={o}
                      unitPrice={unitPrice}
                      isExpanded={expandedRows.has(o.id || "")}
                      isSelected={selectedIds.includes(o.id || "")}
                      onToggleExpand={() =>
                        setExpandedRows((prev) => {
                          const n = new Set(prev);
                          const id = o.id || "";
                          n.has(id) ? n.delete(id) : n.add(id);
                          return n;
                        })
                      }
                      onToggleSelect={() =>
                        setSelectedIds((prev) => {
                          const id = o.id || "";
                          return prev.includes(id)
                            ? prev.filter((x) => x !== id)
                            : [...prev, id];
                        })
                      }
                      onEdit={() => {
                        setEditing(o);
                        setShowForm(true);
                      }}
                      onDelete={() => handleDelete(o.id || "")}
                      onInvoice={() => {
                        setShowInvoice({
                          show: true,
                          order: o,
                          itemIds: [o.id || ""],
                        });
                      }}
                      onPreview={(src: string | string[]) => {
                        const cust = resolveOrderCustomer(o, customers);
                        openPreview(src, cust?.telpon, o.namaPelanggan);
                      }}
                      onShowDetail={() => (profitMode ? toggleOrderSelection(o.id || "") : setSelectedOrderDetail(o))}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── Mobile Compact Card View ── */}
        <div className="sm:hidden space-y-3">
          {displayedOrders.length > 0 && (
            <div className="flex items-center justify-between px-1 text-xs font-bold text-slate-500">
              <span>Menampilkan {displayedOrders.length} pesanan</span>
              <button
                type="button"
                onClick={() => {
                  const allSelected = displayedOrders.every((o) => selectedIds.includes(o.id || ""));
                  if (allSelected) {
                    const displayedSet = new Set(displayedOrders.map((o) => o.id || ""));
                    setSelectedIds((prev) => prev.filter((id) => !displayedSet.has(id)));
                  } else {
                    const newIds = new Set([...selectedIds, ...displayedOrders.map((o) => o.id || "")]);
                    setSelectedIds(Array.from(newIds));
                  }
                }}
                className="text-[11px] font-extrabold text-brand-navy hover:text-brand-orange transition-colors"
              >
                {displayedOrders.every((o) => selectedIds.includes(o.id || ""))
                  ? "Batal Pilih Semua"
                  : "Pilih Semua"}
              </button>
            </div>
          )}

          {loading && displayedOrders.length === 0 ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="animate-pulse rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5">
                  <div className="flex justify-between">
                    <div className="h-3.5 w-24 rounded bg-slate-100" />
                    <div className="h-5 w-20 rounded-full bg-slate-100" />
                  </div>
                  <div className="flex justify-between items-center">
                    <div className="h-4 w-36 rounded bg-slate-100" />
                    <div className="h-4 w-24 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : displayedOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white py-8 text-center shadow-xs">
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Box size={22} />
              </div>
              <p className="text-sm font-bold text-slate-600">Tidak ada pesanan ditemukan</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Coba ubah filter atau kata kunci pencarian.</p>
            </div>
          ) : (
            displayedOrders.map((o) => (
              <MobileOrderCard
                key={o.id || ""}
                order={o}
                unitPrice={unitPrice}
                isSelected={selectedIds.includes(o.id || "")}
                selectOnClick={profitMode}
                onToggleSelect={() => toggleOrderSelection(o.id || "")}
                onEdit={() => {
                  setEditing(o);
                  setShowForm(true);
                }}
                onDelete={() => handleDelete(o.id || "")}
                onInvoice={() => {
                  setShowInvoice({
                    show: true,
                    order: o,
                    itemIds: [o.id || ""],
                  });
                }}
                onPreview={(src: string | string[]) => {
                  const cust = resolveOrderCustomer(o, customers);
                  openPreview(src, cust?.telpon, o.namaPelanggan);
                }}
                onShowDetail={() => setSelectedOrderDetail(o)}
                onWhatsApp={() => setWhatsAppModalOrder(o)}
              />
            ))
          )}
        </div>

        {/* Fallback "Muat Lebih Banyak" Button */}
        {hasMore && (
          <div className="flex justify-center mt-4">
            <Button
              variant="outline"
              onClick={() => void loadMore()}
              disabled={loading || loadingMore}
              className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold px-4 py-2.5 rounded-xl shadow-sm transition-all hover:-translate-y-0.5 active:translate-y-0 active:scale-98 flex items-center gap-2"
            >
              {loadingMore ? (
                <>
                  <div className="w-4 h-4 border-2 border-slate-300 border-t-brand-navy rounded-full animate-spin" />
                  <span>Memuat...</span>
                </>
              ) : (
                <span>Muat 15 Pesanan Lagi</span>
              )}
            </Button>
          </div>
        )}
      </div>

      {/* ── Modals ── */}
      {showForm && (
        <OrderFormModal
          customers={customers}
          initial={editing || undefined}
          onClose={() => setShowForm(false)}
          onSubmit={handleSubmitOrder}
        />
      )}

      {isPreviewOpen && (
        <ImagePreview
          src={previewSrc}
          phone={previewPhone}
          customerName={previewCustomerName}
          onClose={() => {
            setIsPreviewOpen(false);
            setPreviewSrc(null);
            setPreviewPhone(undefined);
            setPreviewCustomerName(undefined);
          }}
        />
      )}

      {showInvoice.show && showInvoice.order && (
        <InvoiceModal
          order={showInvoice.order}
          orders={orders}
          itemIds={showInvoice.itemIds}
          customers={customers}
          customer={resolveOrderCustomer(showInvoice.order, customers)}
          onClose={() => setShowInvoice({ show: false })}
          unitPrice={unitPrice}
        />
      )}

      {selectedOrderDetail && (
        <OrderDetailModal
          order={selectedOrderDetail}
          unitPrice={unitPrice}
          onClose={() => setSelectedOrderDetail(null)}
          onEdit={() => {
            setEditing(selectedOrderDetail);
            setShowForm(true);
            setSelectedOrderDetail(null);
          }}
          onDelete={() => {
            const id = selectedOrderDetail.id || "";
            setSelectedOrderDetail(null);
            handleDelete(id);
          }}
          onInvoice={() => {
            setShowInvoice({
              show: true,
              order: selectedOrderDetail,
              itemIds: [selectedOrderDetail.id || ""],
            });
            setSelectedOrderDetail(null);
          }}
          onWhatsApp={() => {
            setWhatsAppModalOrder(selectedOrderDetail);
            setSelectedOrderDetail(null);
          }}
          onPreview={(src: string | string[]) => {
            const cust = resolveOrderCustomer(selectedOrderDetail, customers);
            openPreview(src, cust?.telpon, selectedOrderDetail.namaPelanggan);
          }}
        />
      )}

      <AnimatePresence>
        {(profitMode || selectedIds.length > 0) && !showInvoice.show && !showForm && !selectedOrderDetail && !isPreviewOpen && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[80] w-full max-w-[92vw] flex justify-center pointer-events-none">
            <motion.div
              initial={{ opacity: 0, y: 50, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 50, scale: 0.95 }}
              className="pointer-events-auto bg-slate-900/95 backdrop-blur-md border border-slate-800 px-4 py-3 rounded-2xl shadow-2xl flex flex-wrap items-center justify-between gap-3 text-white min-w-[320px] sm:min-w-[500px] w-full sm:w-auto"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-6 h-6 rounded-lg text-white flex items-center justify-center text-[11px] font-black shadow-lg shrink-0 ${profitMode ? "bg-emerald-600 shadow-emerald-500/20" : "bg-blue-600 shadow-blue-500/20"}`}>
                  {selectedIds.length}
                </div>
                <div className="min-w-0">
                  {selectedIds.length === 0 ? (
                    <span className="text-xs font-bold text-slate-200">
                      Klik card pesanan untuk hitung profit
                    </span>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-[11px] font-semibold text-slate-400">Profit:</span>
                        {selectedProfitSummary.hasIdr && (
                          <span className="text-sm font-black text-emerald-400 tabular-nums">
                            +{formatCurrency(selectedProfitSummary.profitIdr, "IDR")}
                          </span>
                        )}
                        {selectedProfitSummary.hasJpy && (
                          <span className="text-sm font-black text-emerald-400 tabular-nums">
                            +{formatCurrency(selectedProfitSummary.profitJpy, "JPY")}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-medium text-slate-400 tabular-nums truncate">
                        {selectedProfitSummary.count} pesanan · {selectedProfitSummary.totalKg} kg
                        {selectedProfitSummary.hasIdr ? ` · Tagihan ${formatCurrency(selectedProfitSummary.revenueIdr, "IDR")}` : ""}
                        {selectedProfitSummary.hasJpy ? ` · Tagihan ${formatCurrency(selectedProfitSummary.revenueJpy, "JPY")}` : ""}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-auto">
                <button
                  onClick={() => {
                    setSelectedIds([]);
                    setProfitMode(false);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-300 hover:text-white hover:bg-white/5 transition-all"
                >
                  {selectedIds.length > 0 ? "Reset" : "Tutup"}
                </button>
                {selectedIds.length > 0 && (
                  <button
                    onClick={handleInvoiceClick}
                    className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-lg shadow-blue-900/30"
                  >
                    <FileText size={13} />
                    <span>Buat Invoice</span>
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile FAB (Create Order) */}
      <button
        onClick={() => {
          setEditing(null);
          setShowForm(true);
        }}
        aria-label="Buat pesanan"
        className={`sm:hidden fixed bottom-[76px] right-4 h-12 w-12 rounded-full shadow-xl flex items-center justify-center active:scale-90 transition-all z-40 ${FAB_COLOR_CLASS}`}
      >
        <Plus className="w-6 h-6 stroke-[3]" />
      </button>

      {/* Floating Share Rekap Admin Button */}
      <AnimatePresence>
        {statusFilter === "Belum Membayar" && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 20 }}
            disabled={loading || Boolean(error)}
            onClick={handleShareAdminRekap}
            className="fixed right-6 z-40 h-14 w-14 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white shadow-xl flex items-center justify-center transition-all hover:scale-105 active:scale-95 border border-emerald-500/50 cursor-pointer bottom-36 sm:bottom-6"
            title="Share Rekap Admin ke WA"
            aria-label="Bagikan rekap belum lunas ke WhatsApp"
          >
            <MessageCircle className="w-6 h-6 stroke-[2.5]" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Confirmation Modal */}
      <AnimatePresence>
        {confirmModal.isOpen && (
          <ConfirmModal
            isOpen={confirmModal.isOpen}
            onClose={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
            onConfirm={confirmModal.onConfirm}
            title={confirmModal.title}
            message={confirmModal.message}
            confirmText={confirmModal.confirmText}
            type={confirmModal.type}
          />
        )}
      </AnimatePresence>

      {/* Order WhatsApp Template Modal */}
      {whatsAppModalOrder && (
        <OrderWhatsAppModal
          isOpen={Boolean(whatsAppModalOrder)}
          onClose={() => setWhatsAppModalOrder(null)}
          order={whatsAppModalOrder}
          customer={resolveOrderCustomer(whatsAppModalOrder, customers)}
          unitPrice={unitPrice}
          onOpenFullTemplates={(phone, name) => {
            navigate(`/whatsapp-templates?phone=${phone}&name=${encodeURIComponent(name)}`);
          }}
        />
      )}
    </div>
  );
}
