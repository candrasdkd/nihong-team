import { useEffect, useMemo, useRef, useState } from "react";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import { errorCode } from "../utils/errors";
import {
  fetchLedger,
  getLedgerPage,
  readLedgerSummary,
  subscribeLedgerSummary,
  createLedgerEntries,
  updateLedgerEntry,
  deleteLedgerEntry,
  voidLedgerEntries,
  recalculateLedgerSummary,
  createYenExchange,
  setYenOpening,
  ensureYenSummary,
  YEN_EXCHANGE_CATEGORY,
  YEN_OPENING_CATEGORY,
  type YenExchangeInput,
  type YenOpeningInput,
  type LedgerEntry,
  type LedgerSummary,
  type LedgerUpsert,
} from "../services/ledgerFirebase";
import { filterLedger, visibleSelectedIds } from "../utils/ledger";
import { hasYenSummary, sumYen } from "../utils/ledgerWallet";
import { MONTHS_ID_SHORT } from "../utils/format";
import type { ShowToast } from "./useAdminOutlet";

const knownCategories = ["Belanja", "Keuntungan Bulanan", "Lainnya", "Operasional", "Pengembalian Modal", "Refund", YEN_OPENING_CATEGORY, "Tiket Pesawat", YEN_EXCHANGE_CATEGORY];

/** Firestore memberi kode failed-precondition jika index gabungan untuk filter ini belum dibuat. */
function ledgerLoadError(err: unknown, fallback: string): string {
  if (errorCode(err) === "failed-precondition") {
    return "Filter ini butuh index Firestore yang belum dibuat. Lihat firestore/LEDGER_SETUP.md bagian Index, atau hapus filter tipe/kategori.";
  }
  return fallback;
}
export const LEDGER_PAGE_SIZE = 15;

export function useLedger({ showToast }: { showToast: ShowToast }) {
  const params = useMemo(() => new URLSearchParams(typeof window !== "undefined" ? window.location.search : ""), []);

  // ===== Filters =====
  const [q, setQ] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | "Masuk" | "Keluar">(() => {
    const type = params.get("type");
    return type === "Masuk" || type === "Keluar" ? type : "";
  });
  const [categoryFilter, setCategoryFilter] = useState<string>(params.get("category") || "");

  const defaultFrom = "";
  const defaultTo = "";

  const [dateFrom, setDateFrom] = useState<string>(params.get("from") || defaultFrom);
  const [dateTo, setDateTo] = useState<string>(params.get("to") || defaultTo);

  // ===== Data =====
  const [rows, setRows] = useState<LedgerEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Muat ulang setelah simpan/batal. `keep` = jumlah baris yang sedang dimuat,
  // supaya daftar tidak kembali ke halaman pertama. Hanya berlaku selama filter
  // dan pencarian masih sama dengan saat muat ulang diminta.
  const [reload, setReload] = useState<{ key: number; keep: number; scope: string }>({ key: 0, keep: 0, scope: "" });
  const [globalSummary, setGlobalSummary] = useState<LedgerSummary | null>(null);
  const [syncingSummary, setSyncingSummary] = useState(false);
  const [renderLimit, setRenderLimit] = useState(LEDGER_PAGE_SIZE);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const pageCursor = useRef<QueryDocumentSnapshot<DocumentData> | undefined>(undefined);
  const loadingMoreRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => filterLedger(rows, {
    q, type: typeFilter, category: categoryFilter, from: dateFrom, to: dateTo,
  }), [rows, q, typeFilter, categoryFilter, dateFrom, dateTo]);

  const displayedRows = useMemo(() => {
    return filtered.slice(0, renderLimit);
  }, [filtered, renderLimit]);

  // Reset limits when filters change
  useEffect(() => {
    setRenderLimit(LEDGER_PAGE_SIZE);
    setSelectedIds(new Set());
  }, [q, typeFilter, categoryFilter, dateFrom, dateTo]);

  const isFiltered = typeFilter !== "" || categoryFilter !== "" || dateFrom !== "" || dateTo !== "";

  useEffect(() => {
    const timeout = window.setTimeout(() => setSearchTerm(q.trim()), 350);
    return () => window.clearTimeout(timeout);
  }, [q]);

  const loadScope = [searchTerm, typeFilter, categoryFilter, dateFrom, dateTo].join("\u0000");
  const refresh = () => setReload((prev) => ({ key: prev.key + 1, keep: renderLimit, scope: loadScope }));

  const pageParams = {
    from: dateFrom || undefined,
    to: dateTo || undefined,
    type: typeFilter || undefined,
    category: categoryFilter || undefined,
  };

  async function loadMore() {
    if (loadingMoreRef.current || !hasMore || q.trim() || searchTerm || !pageCursor.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const page = await getLedgerPage(pageParams, pageCursor.current, LEDGER_PAGE_SIZE);
      pageCursor.current = page.cursor;
      setRows((previous) => {
        const existingIds = new Set(previous.map((row) => row.id));
        return [...previous, ...page.rows.filter((row) => !existingIds.has(row.id))];
      });
      setRenderLimit((previous) => previous + LEDGER_PAGE_SIZE);
      setHasMore(page.hasMore);
      setError(null);
    } catch (err) {
      console.error("Gagal memuat transaksi kas berikutnya:", err);
      setError(ledgerLoadError(err, "Transaksi berikutnya gagal dimuat. Periksa koneksi atau akses akun, lalu coba lagi."));
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    const handleScroll = () => {
      if (loading || window.innerHeight + window.scrollY < document.documentElement.scrollHeight - 150) return;
      if (q.trim() || searchTerm) {
        setRenderLimit(previous => Math.min(previous + LEDGER_PAGE_SIZE, Math.max(LEDGER_PAGE_SIZE, filtered.length)));
      } else {
        void loadMore();
      }
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, [loading, filtered.length, hasMore, q, searchTerm, dateFrom, dateTo, typeFilter, categoryFilter]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const keep = reload.keep > 0 && reload.scope === loadScope
      ? Math.max(LEDGER_PAGE_SIZE, reload.keep)
      : 0;
    if (!keep) {
      setHasMore(false);
      setRows([]);
      setRenderLimit(LEDGER_PAGE_SIZE);
    }
    pageCursor.current = undefined;
    loadingMoreRef.current = false;

    const params = {
      from: dateFrom || undefined,
      to: dateTo || undefined,
      type: typeFilter || undefined,
      category: categoryFilter || undefined,
    };

    // Firestore Standard cannot query substring text. Keep the existing exact search behavior,
    // but run the complete read only after the user enters a search term.
    const load = searchTerm
      ? fetchLedger(params).then((allRows) => ({ rows: filterLedger(allRows, { ...params, q: searchTerm }), hasMore: false, cursor: undefined }))
      : getLedgerPage(params, undefined, keep || LEDGER_PAGE_SIZE);

    load.then((page) => {
      if (cancelled) return;
      setRows(page.rows);
      setHasMore(page.hasMore);
      pageCursor.current = page.cursor;
      setLoading(false);
    }).catch((err: unknown) => {
      if (cancelled) return;
      console.error("Gagal memuat transaksi kas:", err);
      setError(ledgerLoadError(err, "Data kas gagal dimuat. Periksa koneksi atau akses akun, lalu coba lagi."));
      setRows([]);
      setHasMore(false);
      setLoading(false);
    });

    return () => { cancelled = true; };
  }, [reload, searchTerm, typeFilter, categoryFilter, dateFrom, dateTo]);

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeLedgerSummary((summary) => {
      if (!cancelled) setGlobalSummary(summary);
    }, (err) => {
      console.error("Gagal mendengarkan ringkasan kas:", err);
    });

    readLedgerSummary().then((summary) => {
      if (!cancelled) setGlobalSummary(summary);
    }).catch((err) => {
      console.error("Gagal memuat ringkasan kas:", err);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Ringkasan lama, atau yang baru disinkronkan aplikasi versi lama, belum punya saldo yen.
  // Lengkapi sekali dari transaksi yen saja; hasilnya datang lewat listener di atas.
  const yenSummary = hasYenSummary(globalSummary) ? globalSummary : null;
  const completingYen = useRef(false);
  const needsYenSummary = globalSummary !== null && !yenSummary;
  useEffect(() => {
    if (!needsYenSummary || completingYen.current) return;
    completingYen.current = true;
    ensureYenSummary()
      .then(() => { completingYen.current = false; })
      // Jangan dicoba terus-menerus; tombol Sinkronisasi Saldo tetap bisa melengkapinya.
      .catch((err) => console.error("Gagal menyiapkan saldo yen:", err));
  }, [needsYenSummary]);

  async function handleRecalculate() {
    setSyncingSummary(true);
    try {
      await recalculateLedgerSummary();
      refresh();
      setError(null);
      showToast("Saldo kas berhasil disinkronisasi ulang", "success");
    } catch (err) {
      console.error("Gagal melakukan sinkronisasi:", err);
      showToast("Gagal melakukan sinkronisasi saldo", "error");
    } finally {
      setSyncingSummary(false);
    }
  }

  const categories = useMemo(() => {
    const set = new Set<string>(knownCategories);
    rows.forEach((r) => !r.voidedAt && r.kategori && set.add(r.kategori));
    return Array.from(set).sort();
  }, [rows]);

  // ===== Summary =====
  const filteredYen = useMemo(() => sumYen(filtered), [filtered]);
  const { totalMasuk, totalKeluar, saldo } = useMemo(() => {
    let masuk = 0,
      keluar = 0;
    for (const r of filtered) {
      if (r.tipe === "Masuk") masuk += Number(r.jumlah || 0);
      else keluar += Number(r.jumlah || 0);
    }
    return { totalMasuk: masuk, totalKeluar: keluar, saldo: masuk - keluar };
  }, [filtered]);

  // ===== Selection Logic =====
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Hanya transaksi yang tampil. Saat mencari, hasil di luar yang tampil tidak
  // ikut terpilih, supaya pembatalan massal tidak mengenai baris yang belum dilihat.
  const allDisplayedSelected = displayedRows.length > 0 && displayedRows.every(r => selectedIds.has(r.id));
  const toggleSelectAll = () => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      displayedRows.forEach(r => allDisplayedSelected ? next.delete(r.id) : next.add(r.id));
      return next;
    });
  };

  const { selectedTotalMasuk, selectedTotalKeluar, selectedCount } = useMemo(() => {
    let masuk = 0, keluar = 0, count = 0;
    for (const r of filtered) {
      if (selectedIds.has(r.id)) {
        count++;
        if (r.tipe === "Masuk") masuk += Number(r.jumlah || 0);
        else keluar += Number(r.jumlah || 0);
      }
    }
    return {
      selectedTotalMasuk: masuk,
      selectedTotalKeluar: keluar,
      selectedCount: count
    };
  }, [filtered, selectedIds]);

  // ===== Group transactions by date =====
  const groupedTransactions = useMemo(() => {
    const groups: { [date: string]: LedgerEntry[] } = {};
    displayedRows.forEach(r => {
      const date = r.tanggal;
      if (!groups[date]) {
        groups[date] = [];
      }
      groups[date].push(r);
    });
    return Object.keys(groups)
      .sort((a, b) => b.localeCompare(a))
      .map(date => ({
        date,
        items: groups[date]
      }));
  }, [displayedRows]);

  // ===== Smart Chart Grouping =====
  const chartData = useMemo(() => {
    const uniqueDates = new Set(filtered.map(r => r.tanggal));
    const groupByMonth = uniqueDates.size > 31;

    const map = new Map<string, { label: string; masuk: number; keluar: number; dateKey: string }>();

    filtered.forEach(r => {
      let key = r.tanggal;
      let label = r.tanggal;
      if (groupByMonth) {
        const match = r.tanggal.match(/^(\d{4})-(\d{2})/);
        key = match ? `${match[1]}-${match[2]}` : r.tanggal;
        if (match) {
          const mIdx = Number(match[2]) - 1;
          label = `${MONTHS_ID_SHORT[mIdx]} ${match[1].slice(2)}`;
        }
      } else {
        const match = r.tanggal.match(/^\d{4}-(\d{2})-(\d{2})/);
        if (match) {
          const mIdx = Number(match[1]) - 1;
          label = `${Number(match[2])} ${MONTHS_ID_SHORT[mIdx]}`;
        }
      }

      if (!map.has(key)) {
        map.set(key, { label, masuk: 0, keluar: 0, dateKey: key });
      }
      const item = map.get(key)!;
      if (r.tipe === "Masuk") {
        item.masuk += Number(r.jumlah || 0);
      } else {
        item.keluar += Number(r.jumlah || 0);
      }
    });

    return Array.from(map.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [filtered]);

  // ===== Category Breakdown =====
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { kategori: string; total: number; tipe: "Masuk" | "Keluar" }>();
    filtered.forEach(r => {
      const cat = r.kategori || "Lainnya";
      const key = `${r.tipe}-${cat}`;
      if (!map.has(key)) {
        map.set(key, { kategori: cat, total: 0, tipe: r.tipe });
      }
      map.get(key)!.total += Number(r.jumlah || 0);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filtered]);

  // ===== CRUD modal state =====
  const [showForm, setShowForm] = useState<{
    open: boolean;
    editing?: LedgerEntry | null;
  }>({ open: false, editing: null });
  const [showFilter, setShowFilter] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    type?: "danger" | "warning" | "info";
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {},
  });

  function handleDelete(id: string, title = "Batalkan Transaksi", note = "") {
    setConfirmModal({
      isOpen: true, title, type: "warning", confirmText: "Batalkan Transaksi", cancelText: "Kembali",
      message: note + "Transaksi dikeluarkan dari saldo, tetapi tetap tersimpan dan bisa dipulihkan melalui Riwayat.",
      onConfirm: async () => {
        try { await deleteLedgerEntry(id); refresh(); }
        catch (error) { showToast(error instanceof Error ? error.message : "Pembatalan gagal.", "error"); throw error; }
      },
    });
  }

  async function handleBulkDelete() {
    // Freeze precisely the selection shown by the UI at confirmation time.
    const ids = visibleSelectedIds(filtered, selectedIds);
    if (!ids.length) return;
    setConfirmModal({
      isOpen: true, title: "Batalkan Transaksi Terpilih", type: "warning", confirmText: "Batalkan Transaksi", cancelText: "Kembali",
      message: `Batalkan ${ids.length} transaksi terpilih? Seluruh perubahan disimpan bersamaan dan dapat dipulihkan melalui Riwayat.`,
      onConfirm: async () => {
        try { await voidLedgerEntries(ids); setSelectedIds(new Set()); refresh(); }
        catch (error) { showToast(error instanceof Error ? error.message : "Pembatalan gagal.", "error"); throw error; }
      },
    });
  }

  async function handleSubmitForm(values: LedgerUpsert[], opts?: { trackAsCapital?: boolean }) {
    if (showForm.editing?.id) await updateLedgerEntry(showForm.editing.id, values[0], { ...opts, expectedRevision: showForm.editing.revision || 0 });
    else await createLedgerEntries(values, opts);
    refresh();
  }

  async function handleExchange(input: YenExchangeInput) {
    await createYenExchange(input);
    refresh();
    showToast("Penukaran yen tercatat", "success");
  }
  async function handleOpening(input: YenOpeningInput) {
    await setYenOpening(input);
    refresh();
    showToast("Dompet yen sudah terisi", "success");
  }
  function openEntry(row: LedgerEntry) {
    if (row.jenis) handleDelete(row.id, row.jenis === "tukar" ? "Batalkan Tukar Yen?" : "Batalkan Saldo Awal Yen?", "Tukar yen dan saldo awal tidak bisa diedit; batalkan lalu catat ulang. ");
    else setShowForm({ open: true, editing: row });
  }

  async function fetchAllFilteredLedger() {
    const allRows = await fetchLedger({
      from: dateFrom || undefined,
      to: dateTo || undefined,
      type: typeFilter || undefined,
      category: categoryFilter || undefined,
    });
    return filterLedger(allRows, { q, type: typeFilter, category: categoryFilter, from: dateFrom, to: dateTo });
  }

  const filterCount = [
    typeFilter,
    categoryFilter,
    dateFrom !== defaultFrom,
    dateTo !== defaultTo,
  ].filter(Boolean).length;

  return {
    error, retry: refresh,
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
    isFiltered,
    rows,
    setRows,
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
    displayedRows,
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
  };
}
