// src/pages/LedgerPage.tsx
import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Card } from "../components/ui/Card";
import { StickyPageHeader } from "../components/ui/StickyPageHeader";
import { ActionMenu } from "../components/ui/ActionMenu";
import { formatIDR } from "../utils/format";
import { LedgerHistoryModal } from "../components/Ledger/LedgerHistoryModal";
import { LedgerShareModal } from "../components/Ledger/LedgerShareModal";
import { CapitalReturnModal } from "../components/Capital/CapitalReturnModal";
import { LEDGER_PAGE_SIZE, useLedger } from "../hooks/useLedger";
import { useAdminOutlet } from "../hooks/useAdminOutlet";
import { LedgerFormModal } from "../components/Ledger/LedgerFormModal";
import { LedgerFilterModal } from "../components/Ledger/LedgerFilterModal";
import { LedgerWalletPanel } from "../components/Ledger/LedgerWalletPanel";
import { YenExchangeModal } from "../components/Ledger/YenExchangeModal";
import { YenOpeningModal } from "../components/Ledger/YenOpeningModal";
import {
  EntryAmount,
  entryTone,
  formatGroupDate,
  LedgerMobileSkeleton,
  LedgerSummaryPanel,
  LedgerTableSkeleton,
} from "../components/Ledger/LedgerPageParts";
import { ConfirmModal } from "../components/ui/ConfirmModal";
import { useCapitalAdvance } from "../hooks/useCapitalAdvance";
import { useExchangeRate } from "../hooks/useExchangeRate";
import { CapitalAdvanceTracker } from "../components/Capital/CapitalAdvanceTracker";
import { FAB_COLOR_CLASS } from "../utils/constants";
import {
  Search,
  SlidersHorizontal,
  Plus,
  Trash2,
  Pencil,
  Download,
  RotateCw,
  Share2,
  History,
  ListChecks,
  Wallet,
} from "lucide-react";
import { exportLedgerToExcel } from "../utils/exportExcelLazy";

export function LedgerPage({ formTrigger = 0, onFormTriggerConsumed }: { formTrigger?: number; onFormTriggerConsumed?: () => void }) {
  const [showHistory, setShowHistory] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [yenModal, setYenModal] = useState<"opening" | "exchange" | null>(null);
  const { rate, updatedAt: rateAt } = useExchangeRate();
  // Tanpa waktu sumber, kurs hanya nilai bawaan saat offline: jangan dipakai menilai uang.
  const todayRate = rate !== null && rateAt !== null ? Math.round(rate * 100) / 100 : null;
  const { showToast } = useAdminOutlet();
  const {
    error, retry,
    q,
    setQ,
    typeFilter,
    setTypeFilter,
    categoryFilter,
    setCategoryFilter,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    globalSummary,
    syncingSummary,
    renderLimit,
    setRenderLimit,
    hasMore,
    loadingMore,
    loadMore,
    loading,
    selectedIds,
    setSelectedIds,
    filtered,
    categories,
    totalMasuk,
    totalKeluar,
    saldo,
    filteredYen,
    toggleSelect,
    toggleSelectAll,
    allDisplayedSelected,
    selectedTotalMasuk,
    selectedTotalKeluar,
    selectedCount,
    groupedTransactions,
    chartData,
    categoryBreakdown,
    showForm,
    setShowForm,
    showFilter,
    setShowFilter,
    showSummary,
    setShowSummary,
    confirmModal,
    setConfirmModal,
    handleRecalculate,
    handleDelete,
    handleBulkDelete,
    handleSubmitForm,
    yenSummary,
    handleExchange,
    handleOpening,
    openEntry,
    fetchAllFilteredLedger,
    filterCount,
    defaultFrom,
    defaultTo,
    isFiltered,
  } = useLedger({ showToast });

  const isViewingFilteredSummary = isFiltered || q.trim() !== "";
  const summaryTotalMasuk =
    !isViewingFilteredSummary && globalSummary
      ? globalSummary.totalMasuk
      : totalMasuk;
  const summaryTotalKeluar =
    !isViewingFilteredSummary && globalSummary
      ? globalSummary.totalKeluar
      : totalKeluar;

  const yenOpen = !!yenSummary && yenSummary.yenTransaksi > 0;
  const summaryYen = !isViewingFilteredSummary && yenSummary ? yenSummary : filteredYen;

  const handleExport = async () => {
    try {
      await exportLedgerToExcel(await fetchAllFilteredLedger(), "Laporan_Kas.xlsx");
    } catch (error) {
      console.error("Gagal menyiapkan ekspor kas:", error);
      showToast("Gagal menyiapkan ekspor kas. Periksa koneksi, lalu coba lagi.", "error");
    }
  };
  const reportFilters = { q, type: typeFilter, category: categoryFilter, from: dateFrom, to: dateTo };

  const {
    pending,
    loading: loadingAdvances,
    error: capitalError, returning, setReturning,
    handleMarkReturned,
  } = useCapitalAdvance();

  React.useEffect(() => {
    if (formTrigger > 0) {
      setShowForm({ open: true, editing: null });
      onFormTriggerConsumed?.();
    }
  }, [formTrigger, onFormTriggerConsumed]);

  const totalSaldo = globalSummary ? globalSummary.totalSaldo : saldo;
  const canLoadMore = (hasMore && !q.trim()) || renderLimit < filtered.length;
  // Di ponsel kotak centang baru muncul setelah "Pilih beberapa", supaya daftarnya tetap lega.
  const selecting = selectMode || selectedCount > 0;
  const stopSelecting = () => { setSelectedIds(new Set()); setSelectMode(false); };
  const emptyText = hasMore
    ? { title: "Belum ada transaksi aktif di halaman ini", hint: "Muat halaman berikutnya untuk melanjutkan." }
    : isViewingFilteredSummary
    ? { title: "Tidak ada transaksi yang cocok", hint: "Ubah kata kunci atau filternya." }
    : { title: "Belum ada transaksi", hint: "Tekan Tambah Transaksi untuk mencatat yang pertama." };

  return (
    <div className="min-h-screen bg-surface-base pb-24 font-sans text-slate-800">
      <StickyPageHeader
        icon={Wallet}
        title="Buku Kas"
        subtitle="Kelola arus kas masuk dan keluar"
        action={
          <>
            <Button onClick={() => setShowForm({ open: true, editing: null })} className="hidden sm:flex">
              <Plus className="h-4 w-4" />
              <span>Tambah Transaksi</span>
            </Button>
            <ActionMenu
              label="Aksi lainnya"
              busy={syncingSummary}
              items={[
                { label: "Pilih beberapa", icon: ListChecks, onSelect: () => setSelectMode(true), disabled: !filtered.length, className: "sm:hidden" },
                { label: "Riwayat", icon: History, onSelect: () => setShowHistory(true) },
                { label: "Bagikan Laporan", icon: Share2, onSelect: () => setShowShare(true), disabled: loading || !!error },
                { label: "Export Excel", icon: Download, onSelect: () => void handleExport(), disabled: loading || !!error || !filtered.length },
                { label: "Sinkronisasi Saldo", icon: RotateCw, onSelect: () => void handleRecalculate(), disabled: syncingSummary },
              ]}
            />
          </>
        }
      />

      <div className="mx-auto max-w-7xl space-y-3 px-4 py-4 sm:space-y-4 sm:px-5 lg:px-6">
        {(error || capitalError) && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 space-y-2"><p>{error || capitalError}</p>{error && <Button variant="outline" onClick={retry}>Coba lagi</Button>}</div>}

        <LedgerWalletPanel
          totalSaldo={totalSaldo}
          loading={loading && !globalSummary}
          yen={yenSummary}
          expanded={showSummary}
          onToggleSummary={() => setShowSummary(!showSummary)}
          onOpening={() => setYenModal("opening")}
          onExchange={() => setYenModal("exchange")}
        />
        {!globalSummary && (hasMore || isViewingFilteredSummary) && (
          <p className="text-sm text-amber-800">
            Saldo belum lengkap. Buka menu titik tiga, lalu pilih Sinkronisasi Saldo.
          </p>
        )}

        <AnimatePresence initial={false}>
          {showSummary && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <LedgerSummaryPanel
                filtered={isViewingFilteredSummary}
                totalMasuk={summaryTotalMasuk}
                totalKeluar={summaryTotalKeluar}
                flow={summaryYen}
                wallet={yenOpen ? yenSummary : null}
                todayRate={todayRate}
                chartData={chartData}
                categories={categoryBreakdown}
                partialCount={hasMore ? filtered.length : null}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <CapitalAdvanceTracker
          pending={pending}
          loading={loadingAdvances}
          onMarkReturned={handleMarkReturned}
        />

        <Card padding={false} className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-100 p-3 sm:px-5">
            <div className="relative min-w-0 flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
              <Input
                type="search"
                aria-label="Cari transaksi"
                placeholder="Cari transaksi"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="h-11 pl-9 sm:h-10"
              />
            </div>
            <Button
              variant="outline"
              onClick={() => setShowFilter(true)}
              aria-label={filterCount > 0 ? `Filter, ${filterCount} aktif` : "Filter"}
              className={`h-11 shrink-0 font-semibold sm:h-10 ${filterCount > 0 ? "border-brand-navyLight bg-brand-mist text-brand-navy" : ""}`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              <span>Filter{filterCount > 0 ? ` (${filterCount})` : ""}</span>
            </Button>
          </div>

          {isViewingFilteredSummary && !loading && (
            <div className="border-b border-slate-100 px-4 py-2.5 text-sm text-slate-600 sm:px-5">
              <p className="flex flex-wrap gap-x-4 gap-y-0.5 tabular-nums">
                <span>Masuk <b className="font-semibold text-slate-900">{formatIDR(totalMasuk)}</b></span>
                <span>Keluar <b className="font-semibold text-slate-900">{formatIDR(totalKeluar)}</b></span>
                <span>Selisih <b className="font-semibold text-slate-900">{saldo > 0 ? "+" : ""}{formatIDR(saldo)}</b></span>
              </p>
              {hasMore && <p className="mt-0.5 text-xs text-amber-800">Dihitung dari {filtered.length} transaksi yang sudah dimuat. Muat lebih banyak untuk melengkapinya.</p>}
            </div>
          )}

          {!loading && filtered.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-base font-semibold text-slate-800">{emptyText.title}</p>
              <p className="mt-1 text-sm text-slate-500">{emptyText.hint}</p>
            </div>
          ) : (
            <>
              {/* Desktop */}
              <div className="hidden overflow-x-auto sm:block">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                      <th scope="col" className="w-12 py-2.5 pl-5 pr-2">
                        <input
                          type="checkbox"
                          className="h-4 w-4 cursor-pointer rounded border-slate-300 align-middle text-brand-navy focus:ring-brand-navyLight"
                          aria-label="Pilih semua transaksi yang tampil"
                          checked={allDisplayedSelected}
                          onChange={toggleSelectAll}
                          disabled={loading}
                        />
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Keterangan</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Kategori</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">Nominal</th>
                      <th scope="col" className="w-24 py-2.5 pl-2 pr-5"><span className="sr-only">Aksi</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && filtered.length === 0 ? (
                      <LedgerTableSkeleton />
                    ) : (
                      groupedTransactions.map(({ date, items }) => (
                        <React.Fragment key={date}>
                          <tr>
                            <th scope="rowgroup" colSpan={5} className="px-5 pb-1.5 pt-5 text-left text-sm font-semibold text-slate-600">
                              {formatGroupDate(date)}
                            </th>
                          </tr>
                          {items.map((r) => {
                            const isSelected = selectedIds.has(r.id);
                            const name = r.keterangan || "Tanpa keterangan";
                            return (
                              <tr key={r.id} className={`group border-b border-slate-100 transition-colors last:border-0 ${isSelected ? "bg-brand-mist/60" : "hover:bg-slate-50"}`}>
                                <td className="py-3 pl-5 pr-2">
                                  <input
                                    type="checkbox"
                                    aria-label={`Pilih ${name}`}
                                    className="h-4 w-4 cursor-pointer rounded border-slate-300 align-middle text-brand-navy focus:ring-brand-navyLight"
                                    checked={isSelected}
                                    onChange={() => toggleSelect(r.id)}
                                  />
                                </td>
                                <td className="px-3 py-3">
                                  <p className="line-clamp-1 text-sm font-medium text-slate-900" title={name}>{name}</p>
                                  {r.metode && <p className="mt-0.5 text-xs text-slate-500">{r.metode}</p>}
                                </td>
                                <td className="whitespace-nowrap px-3 py-3 text-sm text-slate-600">{r.kategori || "Tanpa kategori"}</td>
                                <td className={`whitespace-nowrap px-3 py-3 text-right text-sm font-semibold tabular-nums ${entryTone(r)}`}>
                                  <EntryAmount row={r} />
                                </td>
                                <td className="whitespace-nowrap py-3 pl-2 pr-5">
                                  <div className="flex justify-end gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
                                    {!r.jenis && (
                                      <button
                                        type="button"
                                        onClick={() => openEntry(r)}
                                        className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-brand-mist hover:text-brand-navy"
                                        aria-label={`Edit ${name}`}
                                        title="Edit"
                                      >
                                        <Pencil className="h-4 w-4" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(r.id)}
                                      className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700"
                                      aria-label={`Batalkan ${name}`}
                                      title="Batalkan transaksi"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Ponsel */}
              <div className="sm:hidden">
                {selecting && (
                  <div className="flex min-h-12 items-center justify-between gap-3 border-b border-slate-100 px-4 text-sm">
                    <label className="flex min-h-11 items-center gap-3 text-slate-700">
                      <input type="checkbox" className="h-5 w-5 rounded-md border-slate-300 text-brand-navy focus:ring-brand-navyLight" checked={allDisplayedSelected} onChange={toggleSelectAll} />
                      Pilih semua yang tampil
                    </label>
                    <button type="button" onClick={stopSelecting} className="-mr-2 min-h-11 rounded-input px-2 font-semibold text-brand-navyLight">Selesai</button>
                  </div>
                )}
                {loading && filtered.length === 0 ? (
                  <LedgerMobileSkeleton />
                ) : (
                  groupedTransactions.map(({ date, items }) => (
                    <section key={date}>
                      <h3 className="px-4 pb-1 pt-4 text-sm font-semibold text-slate-600">{formatGroupDate(date)}</h3>
                      <ul className="divide-y divide-slate-100">
                        {items.map((r) => {
                          const isSelected = selectedIds.has(r.id);
                          return (
                            <li key={r.id}>
                              <button
                                type="button"
                                aria-pressed={selecting ? isSelected : undefined}
                                onClick={() => (selecting ? toggleSelect(r.id) : openEntry(r))}
                                className={`flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors active:bg-slate-100 ${isSelected ? "bg-brand-mist/60" : ""}`}
                              >
                                {selecting && <input type="checkbox" tabIndex={-1} aria-hidden readOnly checked={isSelected} className="pointer-events-none h-5 w-5 shrink-0 rounded-md border-slate-300 text-brand-navy" />}
                                <span className="min-w-0 flex-1">
                                  <span className="line-clamp-2 break-words text-sm font-medium text-slate-900">{r.keterangan || "Tanpa keterangan"}</span>
                                  <span className="mt-0.5 block truncate text-xs text-slate-500">{[r.kategori, r.metode].filter(Boolean).join(" · ") || "Tanpa kategori"}</span>
                                </span>
                                <span className={`shrink-0 text-right text-sm font-semibold tabular-nums ${entryTone(r)}`}><EntryAmount row={r} /></span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))
                )}
              </div>
            </>
          )}

          {canLoadMore && (
            <div className="flex justify-center border-t border-slate-100 p-3">
              <Button
                variant="ghost"
                disabled={loading || loadingMore}
                onClick={() => {
                  if (q.trim()) setRenderLimit(previous => previous + LEDGER_PAGE_SIZE);
                  else void loadMore();
                }}
                className="w-full sm:w-auto"
              >
                {loading || loadingMore ? "Memuat..." : "Muat lebih banyak"}
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* Filter Modal */}
      <AnimatePresence>
        {showFilter && (
          <LedgerFilterModal
            initial={{
              type: typeFilter,
              category: categoryFilter,
              from: dateFrom,
              to: dateTo,
            }}
            defaults={{ from: defaultFrom, to: defaultTo, categories }}
            onApply={(p) => {
              if (p.from && p.to && p.from > p.to) { showToast("Tanggal awal tidak boleh melebihi tanggal akhir.", "error"); return; }
              setTypeFilter(p.type);
              setCategoryFilter(p.category);
              setDateFrom(p.from);
              setDateTo(p.to);
              setShowFilter(false);
            }}
            onReset={() => {
              setTypeFilter("");
              setCategoryFilter("");
              setDateFrom(defaultFrom);
              setDateTo(defaultTo);
              setShowFilter(false);
            }}
            onClose={() => setShowFilter(false)}
          />
        )}
      </AnimatePresence>

      {/* Form Modal */}
      <AnimatePresence>
        {showForm.open && (
          <LedgerFormModal
            initial={showForm.editing ? {
              ...showForm.editing,
              ...(pending.some(advance => advance.ledgerEntryIdKeluar === showForm.editing?.id) ? {
                capitalAdvanceId: pending.find(advance => advance.ledgerEntryIdKeluar === showForm.editing?.id)!.id, capitalRole: "expense" as const,
              } : {}),
            } : undefined}
            onClose={() => setShowForm({ open: false, editing: null })}
            onSubmit={handleSubmitForm}
            onVoid={() => {
              const editing = showForm.editing;
              setShowForm({ open: false, editing: null });
              if (editing) handleDelete(editing.id);
            }}
            yen={yenSummary}
            todayRate={todayRate}
          />
        )}
      </AnimatePresence>

      {/* Mobile Floating Action Button */}
      {!selecting && (
        <button
          onClick={() => setShowForm({ open: true, editing: null })}
          aria-label="Tambah Transaksi"
          className={`sm:hidden fixed bottom-[76px] right-4 h-12 w-12 rounded-full shadow-xl flex items-center justify-center active:scale-90 transition-all z-35 ${FAB_COLOR_CLASS}`}
        >
          <Plus className="w-6 h-6" />
        </button>
      )}

      {/* Selection Summary Bar  */}
      <AnimatePresence>
        {selectedCount > 0 && (
          <div key="ledger-selection" className="fixed bottom-24 sm:bottom-6 left-0 right-0 z-[80] flex justify-center px-4 pointer-events-none">
            <motion.div
              initial={{ opacity: 0, y: 50, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 50, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 350, damping: 25 }}
              className="pointer-events-auto w-full sm:w-auto min-w-[320px] max-w-2xl"
            >
              <div className="bg-brand-navyDark text-white rounded-card shadow-card-hover p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="flex items-center gap-3">
                  <div className="text-sm font-semibold tabular-nums">
                    {selectedCount} dipilih
                  </div>
                  <div className="flex flex-wrap gap-x-3 text-sm tabular-nums text-slate-300">
                    <span>+{formatIDR(selectedTotalMasuk)}</span>
                    <span>-{formatIDR(selectedTotalKeluar)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 border-t border-white/10 pt-3 sm:pt-0 sm:border-t-0">
                  <button
                    onClick={stopSelecting}
                    className="min-h-11 rounded-input px-2 text-sm font-semibold text-slate-300 transition-colors hover:text-white"
                  >
                    Tutup
                  </button>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      onClick={() => exportLedgerToExcel(filtered.filter(r => selectedIds.has(r.id)), "Laporan_Kas_Terpilih.xlsx")}
                      className="!text-white hover:!bg-white/10"
                    >
                      <Download className="h-4 w-4" />
                      <span>Export</span>
                    </Button>
                    <Button
                      onClick={handleBulkDelete}
                      variant="danger"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Batalkan</span>
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {confirmModal.isOpen && (
          <ConfirmModal
            key="ledger-confirm"
            isOpen={confirmModal.isOpen}
            onClose={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
            onConfirm={confirmModal.onConfirm}
            title={confirmModal.title}
            message={confirmModal.message}
            confirmText={confirmModal.confirmText}
            cancelText={confirmModal.cancelText}
            type={confirmModal.type}
          />
        )}

        {yenModal === "opening" && yenSummary && <YenOpeningModal key="yen-opening" totalSaldo={yenSummary.totalSaldo} todayRate={todayRate} onSubmit={handleOpening} onClose={() => setYenModal(null)} />}
        {yenModal === "exchange" && yenSummary && <YenExchangeModal key="yen-exchange" summary={yenSummary} onSubmit={handleExchange} onClose={() => setYenModal(null)} />}
        {returning && <CapitalReturnModal key="capital-return" advance={returning} yenOpen={yenOpen} onClose={() => setReturning(null)} onCompleted={retry} />}
        {showHistory && <LedgerHistoryModal key="ledger-history" onClose={() => setShowHistory(false)} onRestored={retry} />}
        {showShare && <LedgerShareModal key="ledger-share" filters={reportFilters} onClose={() => setShowShare(false)} />}
      </AnimatePresence>
    </div>
  );
}
