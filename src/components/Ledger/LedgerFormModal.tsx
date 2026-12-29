// src/components/Ledger/LedgerFormModal.tsx

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { Button } from "../ui/Button";
import type { LedgerEntry, LedgerUpsert } from "../../services/ledgerFirebase";
import { RupiahInput } from "../ui/RupiahInput";
import { calculateProfitFromOrders } from "../../services/ordersReport";
import { formatLedgerDate } from "../../utils/ledger";
import { todayStr } from "../../utils/date";
import { endOfMonth, startOfMonth, toInputDate } from "../../utils/date";
import { formatIDR } from "../../utils/format";
import {
  entryWallet, formatYenAmount, formatYenRate, profitEntries, subtractYen, valueYenEntry, yenChange, type Wallet, type YenBalance,
} from "../../utils/ledgerWallet";
import { DecimalInput } from "../Order/OrderPriceCalculator";
import {
  Loader2,
  X,
} from "lucide-react";

export function LedgerFormModal({
  initial,
  onClose: closeModal,
  onSubmit,
  onVoid,
  yen = null,
  todayRate = null,
}: {
  initial?: LedgerEntry;
  /** Isi dompet yen; null atau belum pernah diisi = pilihan yen tidak ditampilkan. */
  yen?: YenBalance | null;
  todayRate?: number | null;
  onClose: () => void;
  /** Untung bulanan bisa berisi dua transaksi (rupiah dan yen); selain itu selalu satu. */
  onSubmit: (values: LedgerUpsert[], opts?: { trackAsCapital?: boolean }) => Promise<void> | void;
  /** Saat mengedit: membuka konfirmasi pembatalan transaksi ini. */
  onVoid?: () => void;
}) {
  const [tanggal, setTanggal] = useState<string>(
    initial?.tanggal || todayStr()
  );
  const [tipe, setTipe] = useState<"Masuk" | "Keluar">(
    initial?.tipe || "Masuk",
  );
  const [kategori, setKategori] = useState<string>(initial?.kategori || "");
  const [keterangan, setKeterangan] = useState<string>(
    initial?.keterangan || "",
  );
  const [metode, setMetode] = useState<string>(
    initial ? (initial.metode || "") : "Transfer"
  );
  const [jumlah, setJumlah] = useState<number>(initial?.jumlah || 0);
  const [dompet, setDompet] = useState<Wallet>(entryWallet(initial));
  const [jumlahYen, setJumlahYen] = useState<number>(Number(initial?.jumlahYen || 0));
  // null = belum disentuh, ikut kurs hari ini.
  const [kursInput, setKursInput] = useState<number | null>(initial?.tipe === "Masuk" && initial.kurs ? initial.kurs : null);
  const [catatan, setCatatan] = useState<string>(initial?.catatan || "");
  const [submitting, setSubmitting] = useState(false);
  const [trackAsCapital, setTrackAsCapital] = useState(initial?.capitalRole === "expense");
  const [error, setError] = useState("");
  const onClose = () => { if (!submitting) closeModal(); };

  // Keuntungan calculator
  const [profitCalcFrom, setProfitCalcFrom] = useState("");
  const [profitCalcTo, setProfitCalcTo] = useState("");
  const [isCalculating, setIsCalculating] = useState(false);
  const [calcError, setCalcError] = useState("");
  const [calcResult, setCalcResult] = useState<{
    from: string; to: string; profitIdr: number; profitJpy: number; jpyCount: number;
  } | null>(null);
  // Bagian untung yang dicatat; bisa dimatikan bila sudah pernah dicatat.
  const [saveIdr, setSaveIdr] = useState(true);
  const [saveJpy, setSaveJpy] = useState(true);

  // Pintasan periode kalkulator: bulan berjalan dan bulan sebelumnya (tanggal lokal).
  const calcPresets = (() => {
    const today = new Date();
    const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    return [
      { label: "Bulan ini", from: toInputDate(startOfMonth(today)), to: toInputDate(endOfMonth(today)) },
      { label: "Bulan lalu", from: toInputDate(startOfMonth(lastMonth)), to: toInputDate(endOfMonth(lastMonth)) },
    ];
  })();
  const setCalcPeriod = (from: string, to: string) => {
    setProfitCalcFrom(from);
    setProfitCalcTo(to);
    setCalcError("");
  };

  const isMonthlyProfitCategory =
    tipe === "Masuk" && kategori === "Keuntungan Bulanan";

  const yenOpen = yen !== null && yen.yenTransaksi > 0;
  // Untung bulanan baru dibagi otomatis: untung pesanan rupiah ke dompet rupiah, pesanan yen ke dompet yen.
  // Saat mengedit, dompetnya tetap dan hanya untung dengan mata uang itu yang dihitung ulang.
  const isNewProfit = isMonthlyProfitCategory && !initial;
  const canUseYen = (yenOpen || dompet === "JPY") && !isMonthlyProfitCategory;
  const isYen = dompet === "JPY" && !isNewProfit;
  const kurs = kursInput ?? todayRate ?? 0;
  const profit = {
    idr: isNewProfit && calcResult && saveIdr ? Math.max(0, calcResult.profitIdr) : 0,
    jpy: isNewProfit && calcResult && saveJpy && yenOpen ? Math.max(0, calcResult.profitJpy) : 0,
  };
  const profitRows = calcResult ? [
    {
      key: "idr", title: "Pesanan Rupiah", amount: formatIDR(calcResult.profitIdr), checked: saveIdr, onToggle: setSaveIdr,
      show: !initial || !isYen,
      problem: calcResult.profitIdr <= 0 ? "Tidak ada untung untuk dicatat" : "", hint: "Masuk dompet rupiah",
    },
    {
      key: "jpy", title: `Pesanan Yen (${calcResult.jpyCount})`, amount: formatYenAmount(calcResult.profitJpy), checked: saveJpy, onToggle: setSaveJpy,
      show: calcResult.jpyCount > 0 && (!initial || isYen),
      problem: calcResult.profitJpy <= 0 ? "Tidak ada untung untuk dicatat" : !yenOpen && !isYen ? "Isi saldo awal dompet yen dulu supaya bisa dicatat" : "",
      hint: kurs > 0 ? `Masuk dompet yen, senilai ${formatIDR(calcResult.profitJpy * kurs)}` : "Masuk dompet yen",
    },
  ].filter(row => row.show) : [];
  const profitOnlyYen = profit.jpy > 0 && profit.idr <= 0;
  const yenPreview = (() => {
    if (!isYen || !yen || jumlahYen <= 0 || (tipe === "Masuk" && kurs <= 0)) return null;
    // Saat mengedit, yen dari transaksi ini dikembalikan dulu ke dompet sebelum dihitung ulang.
    const available = subtractYen(yen, yenChange(initial));
    try {
      const sameAmount = entryWallet(initial) === "JPY" && initial?.tipe === tipe && initial.jumlahYen === jumlahYen && (tipe === "Keluar" || initial.kurs === kurs);
      const amount = valueYenEntry({ tipe, jumlahYen, kurs }, available);
      return { jumlah: sameAmount && initial ? initial.jumlah : amount.jumlah, kurs: sameAmount && initial?.kurs ? initial.kurs : amount.kurs, problem: "" };
    } catch (error) { return { jumlah: 0, kurs: 0, problem: error instanceof Error ? error.message : "Periksa lagi jumlah yen." }; }
  })();

  const panelRef = useRef<HTMLDivElement>(null);
  const isSmall =
    typeof window !== "undefined" ? window.innerWidth < 768 : true;

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!panelRef.current) return;
      const target = e.target as Node;
      if (!panelRef.current.contains(target)) onClose();
    }
    if (!isSmall) {
      document.addEventListener("mousedown", onDown);
      return () => document.removeEventListener("mousedown", onDown);
    }
  }, [onClose, isSmall]);

  async function handleCalculateProfit() {
    if (!profitCalcFrom || !profitCalcTo) {
      setCalcError("Pilih rentang tanggal kalkulasi terlebih dahulu.");
      return;
    }
    if (profitCalcFrom > profitCalcTo) {
      setCalcError("Tanggal awal tidak boleh melebihi tanggal akhir.");
      return;
    }
    setIsCalculating(true);
    setCalcError("");
    try {
      const from = profitCalcFrom, to = profitCalcTo;
      // Profit pesanan Yen tersimpan dalam yen, jadi dicatat ke dompet yen dan tidak dijumlahkan ke Rupiah.
      const result = await calculateProfitFromOrders(from, to);
      // Nominal kas harus rupiah bulat, dan kolomnya terkunci untuk kategori ini.
      const profitIdr = Math.round(result.profitIdr), profitJpy = Math.round(result.profitJpy);
      if (isYen) setJumlahYen(profitJpy);
      else setJumlah(profitIdr);
      // Keterangan mata uang untuk transaksi baru ditambahkan saat disimpan (profitEntries).
      const label = initial && result.jpyCount > 0 ? ` (pesanan ${isYen ? "Yen" : "Rupiah"})` : "";
      setKeterangan(`Laba bersih periode ${formatLedgerDate(from)} - ${formatLedgerDate(to)}${label}`);
      setCalcResult({ from, to, ...result, profitIdr, profitJpy });
    } catch (error) {
      console.error("Gagal menghitung keuntungan:", error);
      setCalcError("Keuntungan gagal dihitung. Periksa koneksi, lalu coba lagi.");
    } finally {
      setIsCalculating(false);
    }
  }

  async function handleSubmit() {
    if (submitting) return;
    setError("");
    if (!tanggal) {
      setError("Tanggal wajib diisi.");
      return;
    }
    if (isMonthlyProfitCategory && !keterangan) {
      setError("Keterangan wajib diisi. Silakan hitung keuntungan terlebih dahulu.");
      return;
    }
    if (isYen && (jumlahYen <= 0 || (tipe === "Masuk" && kurs <= 0))) {
      setError(tipe === "Masuk" ? "Isi jumlah yen dan kursnya terlebih dahulu." : "Isi jumlah yen terlebih dahulu.");
      return;
    }
    if (isNewProfit) {
      if (!calcResult) { setError("Hitung keuntungannya terlebih dahulu."); return; }
      if (profit.idr <= 0 && profit.jpy <= 0) { setError("Belum ada untung yang dipilih untuk dicatat."); return; }
      if (profit.jpy > 0 && kurs <= 0) { setError("Isi kurs yen terlebih dahulu."); return; }
    } else if (!isYen && (!Number.isSafeInteger(jumlah) || jumlah <= 0)) {
      setError("Jumlah tidak valid atau nol. Jika ini adalah keuntungan bulanan, pastikan Anda sudah menghitungnya.");
      return;
    }

    setSubmitting(true);
    try {
      const val: LedgerUpsert = {
        tanggal,
        tipe,
        kategori: kategori || null,
        keterangan: keterangan || null,
        metode: metode || null,
        // Untuk yen, layanan menghitung nilai rupiahnya dari saldo dompet terbaru.
        jumlah: Number(isYen ? yenPreview?.jumlah || 0 : jumlah),
        dompet: isYen ? "JPY" : "IDR",
        ...(isYen ? { jumlahYen, kurs: tipe === "Masuk" ? kurs : null } : {}),
        catatan: catatan || null,
        createdAt: initial?.createdAt ?? Date.now(),
      };
      await onSubmit(isNewProfit ? profitEntries(val, { ...profit, kurs }, (calcResult?.jpyCount || 0) > 0) : [val], { trackAsCapital });
      closeModal();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Transaksi gagal disimpan. Coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  const isMasuk = tipe === "Masuk";
  const LABEL = "block text-sm font-medium text-slate-700";
  const FIELD = "h-11 w-full rounded-input border border-surface-border bg-white text-sm text-slate-800";

  return (
    <div
      aria-modal="true"
      role="dialog"
      className="fixed inset-0 z-[80] flex items-end md:items-center justify-center p-0 md:p-4 overflow-hidden"
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className={`absolute inset-0 bg-slate-900/40 ${isSmall ? "" : "backdrop-blur-sm"}`}
      />

      {/* Modal Container */}
      <motion.div
        ref={panelRef}
        initial={isSmall ? { y: "100%" } : { opacity: 0, scale: 0.95, y: 20 }}
        animate={isSmall ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
        exit={isSmall ? { y: "100%" } : { opacity: 0, scale: 0.95, y: 20 }}
        transition={
          isSmall
            ? { type: "tween", ease: "easeOut", duration: 0.25 }
            : { type: "spring", stiffness: 350, damping: 28 }
        }
        className="relative flex h-[88vh] max-h-[88vh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl bg-surface-card shadow-2xl md:h-auto md:w-[520px] md:rounded-card"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 py-2 pl-5 pr-2">
          <h2 className="text-base font-semibold text-slate-900">{initial ? "Edit transaksi" : "Tambah transaksi"}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-input text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto px-5 py-5">

          <div className="space-y-4">
            <div role="group" aria-label="Tipe transaksi" className="flex rounded-input bg-slate-100 p-1">
              {(["Masuk", "Keluar"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={tipe === value}
                  disabled={value === "Masuk" && !!initial?.capitalAdvanceId}
                  onClick={() => {
                    setTipe(value);
                    if (value === "Masuk") setTrackAsCapital(false);
                    setKategori("");
                  }}
                  className={`min-h-10 flex-1 rounded-lg text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${tipe === value ? "bg-white text-brand-navy shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
                >
                  {value === "Masuk" ? "Pemasukan" : "Pengeluaran"}
                </button>
              ))}
            </div>

            {canUseYen && (
              <div className="space-y-1.5">
                <span className={LABEL}>Dompet</span>
                <div role="group" aria-label="Dompet" className="grid grid-cols-2 gap-2">
                  {([["IDR", "Rupiah"], ["JPY", "Yen"]] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={dompet === value}
                      onClick={() => setDompet(value)}
                      className={`min-h-11 rounded-input border text-sm font-semibold transition-colors ${dompet === value ? "border-brand-navy bg-brand-mist text-brand-navy" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <span className={LABEL}>Nominal</span>
              <div className="rounded-input border border-surface-border bg-white px-3 py-1 focus-within:border-brand-navy focus-within:ring-2 focus-within:ring-brand-navy/20">
                <RupiahInput
                  label=""
                  key={profitOnlyYen ? "yen" : "utama"}
                  currency={isYen || profitOnlyYen ? "JPY" : "IDR"}
                  value={isNewProfit ? (profitOnlyYen ? profit.jpy : profit.idr) : isYen ? jumlahYen : jumlah}
                  onChange={isYen ? setJumlahYen : setJumlah}
                  disabled={isMonthlyProfitCategory}
                  className={`w-full !border-0 !bg-transparent !px-0 py-1 !text-2xl font-bold tabular-nums tracking-tight text-slate-900 !shadow-none placeholder:!text-2xl placeholder:text-slate-400 focus:!border-0 focus:!ring-0 ${isMonthlyProfitCategory ? "cursor-not-allowed" : ""}`}
                />
                {profit.idr > 0 && profit.jpy > 0 && (
                  <p className="pb-1.5 text-lg font-bold tabular-nums text-slate-900">+ {formatYenAmount(profit.jpy)}</p>
                )}
              </div>
            </div>
          </div>

          {isYen && (
            <div className="space-y-3 rounded-input bg-surface-base p-4 text-sm text-slate-700">
              {tipe === "Masuk" && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-600">Kurs (rupiah per 1 yen)</p>
                  <DecimalInput ariaLabel="Kurs yen" value={kurs} onChange={setKursInput} placeholder="113,8" className="w-full" />
                </div>
              )}
              {yenPreview?.problem ? (
                <p role="alert" className="text-rose-700">{yenPreview.problem}</p>
              ) : (
                <p aria-live="polite">
                  {yenPreview
                    ? <>Tercatat <strong className="tabular-nums">{formatIDR(yenPreview.jumlah)}</strong>{tipe === "Keluar" && ` (kurs rata-rata ${formatYenRate(yenPreview.kurs)})`}</>
                    : `Isi dompet yen ${formatYenAmount(yen?.yenSaldo || 0)}.`}
                </p>
              )}
            </div>
          )}

          {/* Profit Calculator Section */}
          <AnimatePresence>
            {isMonthlyProfitCategory && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="overflow-hidden"
              >
                <div className="rounded-input bg-surface-base p-4 space-y-3">
                  <p className="text-sm font-semibold text-slate-900">Hitung dari pesanan</p>

                  {/* Pintasan periode */}
                  <div className="flex gap-2" role="group" aria-label="Pintasan periode">
                    {calcPresets.map((preset) => {
                      const active = profitCalcFrom === preset.from && profitCalcTo === preset.to;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setCalcPeriod(preset.from, preset.to)}
                          aria-pressed={active}
                          className={`flex-1 min-h-[44px] rounded-xl border px-3 text-sm font-bold transition-colors ${
                            active
                              ? "border-brand-navy bg-brand-mist text-brand-navy"
                              : "border-surface-border bg-surface-card text-slate-600 hover:border-brand-navy/40"
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-xs font-semibold text-slate-500">Dari tanggal</span>
                      <input
                        type="date"
                        value={profitCalcFrom}
                        onChange={(e) => setCalcPeriod(e.target.value, profitCalcTo)}
                        style={{ WebkitAppearance: "none", appearance: "none" }}
                        className="w-full bg-surface-card border border-surface-border text-slate-800 rounded-xl px-3 h-11 text-base focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy min-h-[44px]"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-semibold text-slate-500">Sampai tanggal</span>
                      <input
                        type="date"
                        value={profitCalcTo}
                        onChange={(e) => setCalcPeriod(profitCalcFrom, e.target.value)}
                        style={{ WebkitAppearance: "none", appearance: "none" }}
                        className="w-full bg-surface-card border border-surface-border text-slate-800 rounded-xl px-3 h-11 text-base focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy min-h-[44px]"
                      />
                    </label>
                  </div>

                  <Button
                    onClick={handleCalculateProfit}
                    disabled={isCalculating}
                    variant="outline"
                    className="w-full bg-surface-card hover:bg-white text-brand-navy border-brand-navy/30 hover:border-brand-navy rounded-xl min-h-[44px] text-sm font-bold transition-all flex items-center justify-center gap-2"
                  >
                    {isCalculating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Menghitung...</span>
                      </>
                    ) : (
                      <span>{calcResult ? "Hitung ulang" : "Hitung keuntungan"}</span>
                    )}
                  </Button>

                  {calcError && (
                    <p role="alert" className="text-sm font-medium text-rose-700">{calcError}</p>
                  )}

                  {/* Rincian hasil */}
                  <AnimatePresence initial={false}>
                    {calcResult && (
                      <motion.div
                        key={`${calcResult.from}-${calcResult.to}`}
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                        role="status"
                        className="rounded-xl border border-surface-border bg-surface-card divide-y divide-surface-border"
                      >
                        <p className="px-3 py-2 text-xs font-semibold text-slate-500">
                          {formatLedgerDate(calcResult.from)} – {formatLedgerDate(calcResult.to)}
                        </p>
                        {profitRows.map(row => {
                          const included = !row.problem && (!!initial || row.checked);
                          return (
                            <label key={row.key} className="flex min-h-11 items-center gap-3 px-3 py-2.5">
                              {!initial && (
                                <input
                                  type="checkbox"
                                  checked={included}
                                  disabled={!!row.problem}
                                  onChange={event => row.onToggle(event.target.checked)}
                                  className="h-5 w-5 shrink-0 rounded border-slate-300 text-brand-navy focus:ring-brand-navy/20"
                                />
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="block text-sm font-bold text-slate-800">{row.title}</span>
                                <span className="block text-xs text-slate-500">{row.problem || (included ? row.hint : "Tidak dicatat")}</span>
                              </span>
                              <span className={`text-sm font-extrabold tabular-nums whitespace-nowrap ${included ? "text-emerald-700" : "text-slate-500"}`}>{row.amount}</span>
                            </label>
                          );
                        })}
                        {profit.jpy > 0 && (
                          <div className="px-3 py-2.5">
                            <p className="mb-1 text-xs font-semibold text-slate-600">Kurs (rupiah per 1 yen)</p>
                            <DecimalInput ariaLabel="Kurs yen" value={kurs} onChange={setKursInput} placeholder="113,8" className="w-full" />
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Tanggal */}
              <div className="space-y-1.5">
                <label htmlFor="ledger-date" className={LABEL}>Tanggal</label>
                <input
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  style={{ WebkitAppearance: "none", appearance: "none" }}
                  id="ledger-date"
                  className={`${FIELD} px-3 focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/20`}
                />
              </div>

              {/* Kategori */}
              <div className="space-y-1.5">
                <label htmlFor="ledger-category" className={LABEL}>Kategori</label>
                <Select
                  id="ledger-category"
                  value={kategori}
                  onChange={(e) => setKategori(e.target.value)}
                  className={FIELD}
                >
                  <option value="">Pilih kategori</option>
                  {tipe === "Masuk" && (
                    <option value="Keuntungan Bulanan">Keuntungan Bulanan</option>
                  )}
                  {tipe === "Keluar" && (
                    <>
                      <option value="Belanja">Belanja</option>
                      <option value="Operasional">Operasional</option>
                      <option value="Tiket Pesawat">Tiket Pesawat</option>
                      <option value="Refund">Refund</option>
                      <option value="Lainnya">Lainnya</option>
                    </>
                  )}
                </Select>
              </div>
            </div>

            {/* Metode dicatat untuk uang masuk maupun keluar. */}
            <div className="space-y-1.5">
              <label htmlFor="ledger-method" className={LABEL}>Metode pembayaran</label>
              <Select
              id="ledger-method"
              value={metode}
              onChange={(e) => setMetode(e.target.value)}
              className={FIELD}
            >
              <option value="">Pilih metode</option>
              <option value="Cash">Cash</option>
              <option value="Transfer">Transfer</option>
              <option value="E-Wallet">E-Wallet</option>
            </Select>
            </div>
            {tipe === "Keluar" && (
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={trackAsCapital}
                  disabled={!!initial?.capitalAdvanceId}
                  onChange={(e) => setTrackAsCapital(e.target.checked)}
                  className="h-5 w-5 shrink-0 rounded border-slate-300 text-brand-navy focus:ring-brand-navy/20"
                />
                <span>Modal belanja, ingatkan sampai uangnya kembali</span>
              </label>
            )}

            {/* Keterangan */}
            <div className="space-y-1.5">
              <label htmlFor="ledger-description" className={LABEL}>Keterangan</label>
              <textarea
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder={isMonthlyProfitCategory ? "Terisi otomatis dari hitungan di atas" : "Contoh: ongkir ke ekspedisi"}
                disabled={isMonthlyProfitCategory}
                rows={2}
                id="ledger-description"
                className={`w-full resize-none rounded-input border border-surface-border bg-white px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/20 ${isMonthlyProfitCategory ? "cursor-not-allowed bg-slate-50 text-slate-500" : ""}`}
              />
            </div>

            {/* Catatan Tambahan */}
            <div className="space-y-1.5">
              <label htmlFor="ledger-note" className={LABEL}>Catatan <span className="font-normal text-slate-500">(opsional)</span></label>
              <Input
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                id="ledger-note"
                className={FIELD}
              />
            </div>
          </div>

        </div>

        {error && <p role="alert" className="px-5 pb-3 text-sm text-rose-700">{error}</p>}
        {initial?.capitalRole === "return" && <p className="px-5 pb-3 text-sm text-brand-navy">Untuk mengoreksi pengembalian modal, batalkan transaksi ini lalu catat ulang.</p>}
        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-3">
          {initial && onVoid ? (
            <Button variant="ghost" onClick={onVoid} disabled={submitting} className="-ml-3.5 !text-rose-700 hover:!bg-rose-50 sm:h-11">
              Batalkan transaksi
            </Button>
          ) : (
            <Button variant="ghost" onClick={onClose} disabled={submitting} className="-ml-3.5 sm:h-11">
              Batal
            </Button>
          )}
          <Button onClick={handleSubmit} disabled={initial?.capitalRole === "return"} isLoading={submitting} className="sm:h-11">
            {submitting ? "Menyimpan..." : initial ? "Simpan perubahan" : isMasuk ? "Simpan pemasukan" : "Simpan pengeluaran"}
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
