import React, { useEffect, useMemo, useState } from "react";
import { Customer, ExtendedOrder, OrderStatus } from "../../types";
import { resolveOrderCustomer } from "../../utils/orders";
import { todayStr } from "../../utils/date";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { formatCurrency } from "../../utils/format";
import SearchableSelect from "../ui/SearchableSelect";
import { RupiahInput } from "../ui/RupiahInput";
import { ORDER_STATUSES } from "../../utils/constants";
import { Calculator, Loader2, Plane, ShoppingBag, StickyNote, Tag, Trash2, X } from "lucide-react";
import { compressImage } from "../../utils/image";
import { addCustomer, updateCustomer } from "../../services/customersFirebase";
import { CustomerFormModal } from "../Customer/CustomerFormModal";
import { OrderPriceCalculator } from "./OrderPriceCalculator";
import { AddItemButton, FORM_FIELD, FORM_LABEL, FormSection, MISSING_COST_FIELD, MissingItemCostNote, RouteField, SectionIcon, Segmented, type SegmentOption } from "./OrderFormFields";
import { useSettings } from "../../context/settingsContext";
import { useExchangeRate } from "../../hooks/useExchangeRate";
import {
  buildOrderPricing,
  computeManualPricing,
  computePricing,
  editableItemCost,
  needsPriceCheck,
  normalizeRoute,
  pricingDefaultsFrom,
  ceilKg,
  pricingInputError,
  standardsForSavedOrder,
  type CustomerPricingDefaults,
  type PricingInput,
  type PricingItem,
} from "../../utils/orderPricing";
import { errorMessage } from "../../utils/errors";

/** Warna status sama dengan lencana status di daftar pesanan. */
const STATUS_ACTIVE: Record<OrderStatus, string> = {
  "Belum Membayar": "bg-amber-100 text-amber-800",
  "DP Terbayar": "bg-sky-100 text-brand-navyLight",
  Selesai: "bg-emerald-100 text-emerald-800",
};
const STATUS_OPTIONS: SegmentOption<OrderStatus>[] = ORDER_STATUSES.map((value) => ({
  value,
  label: value === "Belum Membayar" ? "Belum Bayar" : value,
  activeClass: STATUS_ACTIVE[value],
}));

/** Data awal saat form dibuka dari booking (pindah booking ke pesanan). */
export interface OrderFormPrefill {
  idPelanggan: string;
  namaPelanggan: string;
  namaBarang: string[];
  jumlahKg: number;
  pengiriman: string;
  tanggal?: string;
  catatan?: string;
  /** Fee jastiper per kg dari jadwal (rupiah). */
  tarifModalIdr?: number;
  /** Kurs jastiper dari jadwal; 0 = ikut kurs hari ini. */
  kursJastiper?: number;
}

type PriceMode = "kalkulator" | "manual";
type CalcState = Omit<PricingInput, "arah" | "beratTimbang" | "kursTagih" | "kursModal">;

const DEFAULT_CALC: CalcState = {
  tarifMode: "standar",
  tarifCustomYen: 0,
  pembulatan: 0.5,
  barang: [{ nama: "", harga: 0, mataUang: "JPY" }],
  kursMode: "hariIni",
  tarifModal: 0,
  tarifModalMataUang: "IDR",
};

function calcFromDefaults(base: CalcState, d?: CustomerPricingDefaults): CalcState {
  if (!d) return base;
  return {
    ...base,
    pembulatan: d.pembulatan ?? base.pembulatan,
    kursMode: d.kursMode ?? base.kursMode,
    tarifMode: d.tarifMode ?? base.tarifMode,
    tarifCustomYen: d.tarifCustomYen ?? base.tarifCustomYen,
    tarifCustomMataUang: d.tarifCustomMataUang ?? base.tarifCustomMataUang,
    tarifCustomRupiah: d.tarifCustomRupiah ?? base.tarifCustomRupiah,
    tarifModal: base.tarifModal || d.tarifModal || 0,
    tarifModalMataUang: base.tarifModal ? base.tarifModalMataUang : d.tarifModalMataUang ?? base.tarifModalMataUang,
  };
}

function describeDefaults(d: CustomerPricingDefaults): string {
  const parts = [
    d.tarifMode === "custom" && d.tarifCustomMataUang === "IDR" && d.tarifCustomRupiah
      ? `tarif custom Rp ${d.tarifCustomRupiah.toLocaleString("id-ID")}`
      : d.tarifMode === "custom" && d.tarifCustomYen
        ? `tarif custom ¥${d.tarifCustomYen.toLocaleString("id-ID")}`
        : "tarif standar",
    d.pembulatan === 0 ? "berat tidak dibulatkan" : d.pembulatan === 1 ? "dibulatkan ke 1 kg" : "dibulatkan ke ½ kg",
    d.kursMode === "tetap" ? "kurs tetap" : d.kursMode === "custom" && d.kursCustom ? `kurs Rp ${d.kursCustom.toLocaleString("id-ID")}` : "kurs hari ini",
  ];
  return `Mengikuti pesanan terakhir pelanggan ini: ${parts.join(", ")}.`;
}

const num = (v: unknown) => {
  const n = parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
};

/** Field dari versi awal aplikasi yang mungkin masih ada di dokumen pesanan lama. */
type LegacyOrderFields = { currency?: string; hargaJastipManual?: number };

export function OrderFormModal({
  customers,
  initial,
  onClose,
  onSubmit,
  prefill,
  title,
  submitLabel,
}: {
  customers: Customer[];
  initial?: ExtendedOrder;
  onClose: () => void;
  onSubmit: (order: ExtendedOrder) => void | Promise<void>;
  prefill?: OrderFormPrefill;
  title?: string;
  submitLabel?: string;
}) {
  const legacy = initial as (ExtendedOrder & LegacyOrderFields) | undefined;
  const { pricingStandards: currentStandards } = useSettings();
  const { rate: liveRate, updatedAt: liveRateAt } = useExchangeRate();
  const savedPricing = initial?.pricing || null;
  // Pesanan lama tetap memakai kurs tetap dan tarif standar saat disimpan.
  const pricingStandards = useMemo(
    () => standardsForSavedOrder(currentStandards, savedPricing),
    [currentStandards, savedPricing]
  );
  const [loading, setLoading] = useState(false);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [tempCustomerName, setTempCustomerName] = useState("");

  const [error, setError] = useState("");
  const [photoError, setPhotoError] = useState("");

  // State Mata Uang
  const [currency, setCurrency] = useState<"IDR" | "JPY">(() => {
    const saved = legacy?.currency || initial?.tipeNominal;
    return saved === "JPY" ? "JPY" : "IDR";
  });

  // State Form Utama
  const [no] = useState(initial?.no || `ORD-${new Date().getTime()}`);
  const [tanggal, setTanggal] = useState(initial?.tanggal || prefill?.tanggal || todayStr());
  const [namaPelanggan, setNamaPelanggan] = useState(initial?.namaPelanggan || prefill?.namaPelanggan || "");
  const [idPelanggan, setIdPelanggan] = useState(() => initial?.idPelanggan || prefill?.idPelanggan || (initial ? resolveOrderCustomer(initial, customers)?.id : "") || "");
  const [jumlahKg, setJumlahKg] = useState<number>(initial?.jumlahKg ?? prefill?.jumlahKg ?? 1);
  const [jumlahKgStr, setJumlahKgStr] = useState<string>(() =>
    initial?.jumlahKg != null ? String(initial.jumlahKg) : prefill ? String(prefill.jumlahKg) : "1"
  );

  const handleKgChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow digits, dot, comma
    const cleaned = raw.replace(/[^0-9.,]/g, "");

    // Keep only the first dot or comma separator
    let separatorFound = false;
    let result = "";
    for (const char of cleaned) {
      if (char === "." || char === ",") {
        if (!separatorFound) {
          result += char;
          separatorFound = true;
        }
      } else {
        result += char;
      }
    }

    setJumlahKgStr(result);
    const normalized = result.replace(",", ".");
    const parsed = parseFloat(normalized);
    setJumlahKg(Number.isFinite(parsed) ? parsed : 0);
  };

  const handleKgBlur = () => {
    if (!jumlahKgStr || jumlahKgStr === "." || jumlahKgStr === ",") {
      setJumlahKgStr("0");
      setJumlahKg(0);
    } else {
      const normalized = jumlahKgStr.replace(",", ".");
      const parsed = parseFloat(normalized);
      const valid = Number.isFinite(parsed) ? parsed : 0;
      setJumlahKg(valid);
      setJumlahKgStr(String(valid));
    }
  };

  const [pengiriman, setPengiriman] = useState<string>(() => {
    const raw = initial?.pengiriman || prefill?.pengiriman || "INDO - JEPANG";
    const route = normalizeRoute(raw);
    return route === "Lainnya" ? raw : route;
  });

  const [routeOption, setRouteOption] = useState<"INDO - JEPANG" | "JEPANG - INDO" | "Lainnya">(() =>
    normalizeRoute(initial?.pengiriman || prefill?.pengiriman || "INDO - JEPANG")
  );

  const handleRouteChange = (option: "INDO - JEPANG" | "JEPANG - INDO" | "Lainnya") => {
    setRouteOption(option);
    if (option === "Lainnya") {
      if (pengiriman === "INDO - JEPANG" || pengiriman === "JEPANG - INDO") {
        setPengiriman("");
      }
    } else {
      setPengiriman(option);
    }
  };

  const [catatan, setCatatan] = useState<string>(initial?.catatan || prefill?.catatan || "");
  const [status, setStatus] = useState<OrderStatus>(initial?.status || "Belum Membayar");
  // Setelah nominal dibayar dicatat, updateOrder selalu menghitung status dari nominal itu.
  const paymentRecorded = Number(initial?.dpNominal) > 0 || Number(initial?.pelunasanNominal) > 0;
  const [imageUrls, setImageUrls] = useState<string[]>(() => {
    const saved = initial?.imageUrl;
    if (Array.isArray(saved)) return saved;
    return saved ? [saved] : [];
  });
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // State Harga
  const [hargaJastipManual, setHargaJastipManual] = useState<number>(
    editableItemCost(legacy?.hargaJastipManual ?? initial?.hargaJastip, initial?.hargaJastipMarkup)
  );
  const [hargaJastipMarkup, setHargaJastipMarkup] = useState<number>(
    Number(initial?.hargaJastipMarkup ?? 0)
  );
  const [hargaOngkir, setHargaOngkir] = useState<number>(
    initial?.hargaOngkir ?? 0
  );
  const [hargaOngkirMarkup, setHargaOngkirMarkup] = useState<number>(
    Number(initial?.hargaOngkirMarkup ?? 0)
  );

  // Multiple Item Names State
  const [namaBarangList, setNamaBarangList] = useState<string[]>(() => {
    if (initial?.namaBarang) {
      return initial.namaBarang.split(", ").map((s) => s.trim());
    }
    if (prefill?.namaBarang.length) return [...prefill.namaBarang];
    return [""];
  });

  // ===== Kalkulator harga =====
  // Pesanan lama yang belum punya rincian tetap dibuka dalam mode manual agar angkanya tidak berubah.
  // Pesanan tanpa harga (Rp 0, mis. hasil pindah otomatis booking) langsung dibuka di kalkulator.
  const [priceMode, setPriceMode] = useState<PriceMode>(
    initial?.id && !savedPricing && !needsPriceCheck(initial) ? "manual" : "kalkulator"
  );
  const initialCustomer = customers.find((c) => c.id === idPelanggan);
  const [calc, setCalc] = useState<CalcState>(() => {
    if (savedPricing) {
      return {
        tarifMode: savedPricing.tarifMode,
        tarifCustomYen: savedPricing.tarifCustomYen,
        tarifCustomMataUang: savedPricing.tarifCustomMataUang ?? "JPY",
        tarifCustomRupiah: savedPricing.tarifCustomRupiah ?? 0,
        pembulatan: savedPricing.pembulatan,
        barang: savedPricing.barang.length ? savedPricing.barang.map((b) => ({ ...b })) : [{ nama: "", harga: 0, mataUang: "JPY" }],
        kursMode: savedPricing.kursMode,
        tarifModal: savedPricing.tarifModal,
        tarifModalMataUang: savedPricing.tarifModalMataUang,
        kursJastiperMode: savedPricing.kursJastiperMode ?? "hariIni",
      };
    }
    const names = initial?.namaBarang
      ? initial.namaBarang.split(/, |\n/).map((s) => s.trim()).filter(Boolean)
      : prefill?.namaBarang.filter(Boolean) || [];
    const base: CalcState = {
      ...DEFAULT_CALC,
      barang: names.length ? names.map((nama) => ({ nama, harga: 0, mataUang: "JPY" as const })) : DEFAULT_CALC.barang,
      tarifModal: prefill?.tarifModalIdr || 0,
      tarifModalMataUang: "IDR",
      kursJastiperMode: (prefill?.kursJastiper || 0) > 0 ? "custom" : "hariIni",
    };
    return calcFromDefaults(base, initial?.id ? undefined : initialCustomer?.pricingDefaults);
  });
  const [kursCustom, setKursCustom] = useState<number>(() =>
    savedPricing?.kursMode === "custom" ? savedPricing.kursTagih : initialCustomer?.pricingDefaults?.kursCustom || 0
  );
  const [kursJastiperCustom, setKursJastiperCustom] = useState<number>(() =>
    savedPricing?.kursJastiperMode === "custom" ? savedPricing.kursModal : prefill?.kursJastiper || 0
  );
  const [habitText, setHabitText] = useState<string | undefined>(() =>
    savedPricing?.otomatis
      ? "Biaya bagasi dihitung otomatis saat jadwal ditutup. Isi harga barang jika ada, lalu simpan."
      : !initial?.id && initialCustomer?.pricingDefaults ? describeDefaults(initialCustomer.pricingDefaults) : undefined
  );

  const hasLiveRate = liveRate !== null && liveRateAt !== null;
  // Pesanan yang sudah tersimpan memakai kurs saat itu, supaya total tidak bergeser saat diedit.
  const todayRate = savedPricing?.kursMode === "hariIni" ? savedPricing.kursTagih : hasLiveRate ? liveRate : null;
  const kursTagih =
    calc.kursMode === "hariIni" ? todayRate || 0 : calc.kursMode === "tetap" ? pricingStandards.kursTetap : kursCustom;
  // Kurs jastiper "hari ini": pesanan tersimpan memakai kurs saat disimpan.
  const jastiperTodayRate =
    savedPricing?.kursModal && savedPricing.kursJastiperMode !== "custom"
      ? savedPricing.kursModal
      : hasLiveRate ? (liveRate as number) : null;
  const kursModal = calc.kursJastiperMode === "custom" ? kursJastiperCustom : jastiperTodayRate || kursTagih;

  const pricingInput: PricingInput = useMemo(
    () => ({ ...calc, arah: routeOption, beratTimbang: jumlahKg, kursTagih, kursModal }),
    [calc, routeOption, jumlahKg, kursTagih, kursModal]
  );
  const pricingResult = useMemo(() => computePricing(pricingInput, pricingStandards), [pricingInput, pricingStandards]);

  const patchCalc = (patch: Partial<PricingInput>) => {
    const { arah, beratTimbang, kursTagih: _k, kursModal: _m, ...rest } = patch;
    if (arah) handleRouteChange(arah);
    if (beratTimbang !== undefined) {
      setJumlahKg(beratTimbang);
      setJumlahKgStr(String(beratTimbang));
    }
    if (Object.keys(rest).length) setCalc((prev) => ({ ...prev, ...rest }));
  };

  const switchPriceMode = (mode: PriceMode) => {
    if (mode === priceMode) return;
    if (mode === "manual") {
      const names = calc.barang.map((b) => b.nama.trim()).filter(Boolean);
      setNamaBarangList(names.length ? names : [""]);
    } else {
      const names = namaBarangList.map((n) => n.trim()).filter(Boolean);
      setCalc((prev) => {
        const kept = new Map(prev.barang.map((b) => [b.nama.trim(), b] as const));
        const barang: PricingItem[] = names.map((nama) => kept.get(nama) || { nama, harga: 0, mataUang: "JPY" });
        return { ...prev, barang: barang.length ? barang : DEFAULT_CALC.barang };
      });
    }
    setPriceMode(mode);
  };

  const applyCustomerDefaults = (customer?: Customer) => {
    if (savedPricing) return;
    const d = customer?.pricingDefaults;
    setHabitText(d ? describeDefaults(d) : undefined);
    if (!d) return;
    setCalc((prev) => calcFromDefaults(prev, d));
    if (d.kursMode === "custom" && d.kursCustom) setKursCustom(d.kursCustom);
  };
  const [autoFocusIndex, setAutoFocusIndex] = useState<number | null>(null);

  // Item name helper methods
  const handleNameChange = (idx: number, val: string) => {
    setNamaBarangList((prev) => prev.map((item, i) => (i === idx ? val : item)));
  };

  const addNameField = () => {
    setNamaBarangList((prev) => [...prev, ""]);
  };

  const removeNameField = (idx: number) => {
    setNamaBarangList((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, idx: number) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (namaBarangList[idx].trim()) {
        addNameField();
        setAutoFocusIndex(namaBarangList.length);
      }
    }
  };

  // Memoized Calculations
  const manualPricing = useMemo(
    () => computeManualPricing({ modalBarang: hargaJastipManual, tagihBarang: hargaJastipMarkup, modalBagasi: hargaOngkir, tagihBagasi: hargaOngkirMarkup }),
    [hargaJastipManual, hargaJastipMarkup, hargaOngkir, hargaOngkirMarkup]
  );

  const effectiveProfit = priceMode === "kalkulator" ? pricingResult.untung : manualPricing.untung;
  const profitNegative = Number.isFinite(effectiveProfit) && effectiveProfit < 0;

  const customerEmpty = useMemo(
    () => !String(namaPelanggan || "").trim(),
    [namaPelanggan]
  );

  // Pesan kesalahan hilang begitu isian yang diperiksa berubah.
  useEffect(() => {
    setError("");
  }, [idPelanggan, pricingInput, namaBarangList, pengiriman, priceMode]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setPhotoError("");
    try {
      const compressedBlob = await compressImage(file);
      const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
      const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

      if (!cloudName || !uploadPreset || cloudName === "your_cloud_name") {
        setPhotoError("Konfigurasi Cloudinary belum lengkap di .env");
        return;
      }

      const formData = new FormData();
      formData.append("file", compressedBlob, file.name);
      formData.append("upload_preset", uploadPreset);

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await res.json();
      if (data.secure_url) {
        setImageUrls((prev) => [...prev, data.secure_url]);
      } else if (data.error) {
        setPhotoError(`Foto gagal diunggah: ${data.error.message}`);
      }
    } catch (err) {
      console.error("Upload error:", err);
      setPhotoError("Foto gagal diunggah. Periksa koneksi, lalu coba lagi.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddCustomer = async (initialName: string) => {
    setTempCustomerName(initialName);
    setCustomerModalOpen(true);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError("");

    if (customerEmpty || !idPelanggan) {
      setError("Pilih pelanggan terlebih dahulu.");
      return;
    }

    const useCalc = priceMode === "kalkulator";
    const filteredNames = (useCalc ? calc.barang.map((b) => b.nama) : namaBarangList)
      .map((n) => n.trim())
      .filter((n) => n !== "");
    if (filteredNames.length === 0) {
      setError("Isi minimal satu nama barang.");
      return;
    }
    if (useCalc) {
      const pricingError = pricingInputError(pricingInput, pricingStandards);
      if (pricingError) {
        setError(pricingError);
        return;
      }
      if (routeOption === "Lainnya" && !pengiriman.trim()) {
        setError("Isi nama rute untuk rute lain.");
        return;
      }
    }

    setLoading(true);
    try {
      const combinedNamaBarang = filteredNames.join(", ");

      const priced = useCalc
        ? {
            hargaJastip: pricingResult.hargaJastip,
            hargaJastipMarkup: pricingResult.hargaJastipMarkup,
            hargaOngkir: pricingResult.hargaOngkir,
            hargaOngkirMarkup: pricingResult.hargaOngkirMarkup,
            totalPembayaran: pricingResult.total,
            totalKeuntungan: pricingResult.untung,
            tipeNominal: "IDR",
            pricing: buildOrderPricing(pricingInput, pricingResult),
          }
        : {
            hargaJastip: manualPricing.hargaJastip,
            hargaJastipMarkup: manualPricing.hargaJastipMarkup,
            hargaOngkir: manualPricing.hargaOngkir,
            hargaOngkirMarkup: manualPricing.hargaOngkirMarkup,
            totalPembayaran: manualPricing.total,
            totalKeuntungan: manualPricing.untung,
            tipeNominal: currency,
            pricing: null,
          };

      const payload: ExtendedOrder = {
        id: initial?.id || crypto.randomUUID(),
        no,
        namaBarang: combinedNamaBarang,
        kategori: "",
        tanggal,
        namaPelanggan,
        idPelanggan,
        jumlahKg: num(jumlahKg),
        totalHarga: manualPricing.hargaOngkir,
        status,
        pengiriman: pengiriman || "",
        catatan: catatan || "",
        ...priced,
        kgCeil: ceilKg(jumlahKg),
        imageUrl: imageUrls,
        dpNominal: initial?.dpNominal ?? 0,
        dpTanggal: initial?.dpTanggal ?? "",
        dpMetode: initial?.dpMetode ?? "",
        dpCatatan: initial?.dpCatatan ?? "",
        pelunasanNominal: initial?.pelunasanNominal ?? 0,
        pelunasanTanggal: initial?.pelunasanTanggal ?? "",
        pelunasanMetode: initial?.pelunasanMetode ?? "",
        pelunasanCatatan: initial?.pelunasanCatatan ?? "",
        ...(initial?.idJadwal ? { idJadwal: initial.idJadwal } : {}),
      };
      await Promise.resolve(onSubmit(payload));
      if (useCalc && idPelanggan) {
        // Simpan kebiasaan harga pelanggan; gagal di sini tidak membatalkan pesanan.
        updateCustomer(idPelanggan, { pricingDefaults: pricingDefaultsFrom(pricingInput) }).catch((err) =>
          console.warn("Gagal menyimpan kebiasaan harga pelanggan:", err)
        );
      }
    } catch (err) {
      setError(`Gagal menyimpan: ${errorMessage(err) || err}`);
    } finally {
      setLoading(false);
    }
  }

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

  const isCalculator = priceMode === "kalkulator";
  // Tagihan nol karena kurs atau tarif belum diisi bukan rugi: sebutkan dulu isian yang kurang.
  const missingInput = profitNegative && isCalculator ? pricingInputError(pricingInput, pricingStandards) : null;
  const lossText = profitNegative
    ? missingInput || `Rugi ${formatCurrency(Math.abs(effectiveProfit), isCalculator ? "IDR" : currency)}. ${isCalculator ? "Periksa modal, harga tagih, atau tarif jastiper." : "Harga tagih harus sama atau lebih besar dari modal."}`
    : "";
  const footerMessage = lossText || error;
  const manualProfitStyle = profitNegative
    ? { box: "border-rose-200 bg-rose-50", text: "text-rose-700" }
    : manualPricing.modalBarangKosong || manualPricing.modalBagasiKosong
      ? { box: "border-amber-200 bg-amber-50", text: "text-amber-700" }
      : { box: "border-emerald-200 bg-emerald-50", text: "text-emerald-700" };

  return (
    <Modal
      onClose={loading ? () => {} : onClose}
      title={title || (initial ? `Edit pesanan #${no}` : "Tambah pesanan")}
      size="2xl"
      footer={
        <div className="space-y-2">
          {footerMessage && <p role="alert" className="text-sm text-rose-700">{footerMessage}</p>}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="flex w-full items-baseline justify-between gap-2 text-sm text-slate-600 sm:w-auto sm:justify-start">
              Total tagihan
              <strong className="text-lg font-bold tabular-nums text-brand-navy">
                {isCalculator ? formatCurrency(pricingResult.total, "IDR") : formatCurrency(manualPricing.total, currency)}
              </strong>
            </p>
            <div className="flex w-full gap-2 sm:w-auto">
              <Button variant="ghost" onClick={onClose} disabled={loading} className="font-semibold sm:h-10">Batal</Button>
              <Button
                type="submit"
                form="order-form"
                variant="primary"
                isLoading={loading}
                disabled={profitNegative || isUploading}
                className="flex-1 font-semibold sm:h-10 sm:flex-none"
              >
                {loading ? "Menyimpan..." : submitLabel || (initial ? "Simpan perubahan" : "Simpan pesanan")}
              </Button>
            </div>
          </div>
        </div>
      }
    >
      <form id="order-form" onSubmit={submit}>
        <fieldset disabled={loading} className={`min-w-0 space-y-5 ${loading ? "opacity-70" : ""}`}>
          <div className="space-y-4">
            <div>
              <span className={FORM_LABEL}>Pelanggan</span>
              <SearchableSelect
                value={idPelanggan}
                onChange={id => {
                  const customer = customers.find(item => item.id === id);
                  setIdPelanggan(id);
                  setNamaPelanggan(customer?.nama || "");
                  applyCustomerDefaults(customer);
                }}
                options={customerOptions}
                disabled={loading}
                onAddOption={handleAddCustomer}
                placeholder="Cari atau pilih pelanggan"
                buttonClassName="!bg-white !px-3 !text-base sm:!text-sm"
              />
            </div>

            <div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
                <label className="min-w-0">
                  <span className={FORM_LABEL}>Tanggal</span>
                  <input
                    type="date"
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    required
                    style={{ WebkitAppearance: "none", appearance: "none" }}
                    className={FORM_FIELD}
                  />
                </label>
                <div className="min-w-0">
                  <span className={FORM_LABEL}>Status</span>
                  <Segmented<OrderStatus>
                    aria-label="Status"
                    value={status}
                    onChange={setStatus}
                    disabled={paymentRecorded}
                    options={STATUS_OPTIONS}
                  />
                </div>
              </div>
              {paymentRecorded && <p className="mt-1.5 text-xs text-slate-500">Status mengikuti pembayaran yang sudah dicatat.</p>}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex items-center gap-2.5">
                <SectionIcon icon={Calculator} tone="navy" />
                <h4 className="text-sm font-semibold text-brand-navy">Cara isi harga</h4>
              </div>
              <Segmented<PriceMode>
                aria-label="Cara isi harga"
                value={priceMode}
                onChange={switchPriceMode}
                options={[
                  { value: "kalkulator", label: "Kalkulator" },
                  { value: "manual", label: "Manual" },
                ]}
                className="w-full sm:w-60"
              />
            </div>
            {isCalculator && habitText && <p className="mt-2 text-xs leading-relaxed text-slate-500">{habitText}</p>}
          </div>

          {isCalculator ? (
            <OrderPriceCalculator
              value={pricingInput}
              onChange={patchCalc}
              result={pricingResult}
              standards={pricingStandards}
              todayRate={todayRate}
              kursCustom={kursCustom}
              onKursCustomChange={setKursCustom}
              jastiperTodayRate={jastiperTodayRate}
              kursJastiperCustom={kursJastiperCustom}
              onKursJastiperCustomChange={setKursJastiperCustom}
              customRouteText={pengiriman}
              onCustomRouteTextChange={setPengiriman}
            />
          ) : (
            <>
              <FormSection title="Barang" icon={ShoppingBag} tone="orange">
                <div className="space-y-2">
                  {namaBarangList.map((name, index) => (
                    <div key={index} className="flex items-center gap-1">
                      <input
                        value={name}
                        onChange={(e) => handleNameChange(index, e.target.value)}
                        onKeyDown={(e) => handleNameKeyDown(e, index)}
                        autoFocus={index === autoFocusIndex}
                        required
                        aria-label={`Nama barang ${index + 1}`}
                        placeholder={namaBarangList.length > 1 ? `Barang ${index + 1}` : "Nama barang"}
                        className={FORM_FIELD}
                      />
                      {namaBarangList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeNameField(index)}
                          aria-label={`Hapus barang ${index + 1}`}
                          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-input text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <AddItemButton onClick={addNameField} />
              </FormSection>

              <FormSection title="Bagasi" icon={Plane} tone="sky">
                <div className="space-y-4">
                  <RouteField value={routeOption} onChange={handleRouteChange} customText={pengiriman} onCustomTextChange={setPengiriman} />
                  <label className="block">
                    <span className={FORM_LABEL}>Berat (kg)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      data-keyboard-type="numeric"
                      value={jumlahKgStr.replace(".", ",")}
                      onChange={handleKgChange}
                      onBlur={handleKgBlur}
                      required
                      placeholder="0,0"
                      className={`${FORM_FIELD} sm:max-w-[200px]`}
                    />
                    <span className="mt-1.5 block text-xs text-slate-500">Dibulatkan jadi {ceilKg(jumlahKg).toLocaleString("id-ID")} kg</span>
                  </label>
                </div>
              </FormSection>

              <FormSection
                title="Harga"
                icon={Tag}
                tone="amber"
                action={
                  <Segmented<"IDR" | "JPY">
                    aria-label="Mata uang"
                    value={currency}
                    onChange={setCurrency}
                    options={[
                      { value: "IDR", label: "Rupiah" },
                      { value: "JPY", label: "Yen" },
                    ]}
                    className="w-40"
                  />
                }
              >
                <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-sm">
                  <span />
                  <span className="text-xs text-slate-500">Modal</span>
                  <span className="text-xs text-slate-500">Harga tagih</span>
                  <span className="text-slate-700">Barang</span>
                  <RupiahInput aria-label="Modal barang" currency={currency} value={hargaJastipManual} onChange={setHargaJastipManual} className={manualPricing.modalBarangKosong ? MISSING_COST_FIELD : FORM_FIELD} />
                  <RupiahInput aria-label="Harga tagih barang" currency={currency} value={hargaJastipMarkup} onChange={setHargaJastipMarkup} className={FORM_FIELD} />
                  {manualPricing.modalBarangKosong && <MissingItemCostNote className="col-span-2 col-start-2" />}
                  <span className="text-slate-700">Bagasi</span>
                  <RupiahInput aria-label="Modal bagasi" currency={currency} value={hargaOngkir} onChange={setHargaOngkir} className={manualPricing.modalBagasiKosong ? MISSING_COST_FIELD : FORM_FIELD} />
                  <RupiahInput aria-label="Harga tagih bagasi" currency={currency} value={hargaOngkirMarkup} onChange={setHargaOngkirMarkup} className={FORM_FIELD} />
                  {manualPricing.modalBagasiKosong && <p className="col-span-2 col-start-2 text-xs leading-5 text-amber-700">Modal bagasi belum diisi, jadi profit bisa terlihat lebih besar.</p>}
                </div>
                <p className={`mt-4 flex min-h-12 items-center justify-between gap-4 rounded-input border px-4 text-sm font-semibold text-brand-navy ${manualProfitStyle.box}`}>
                  Profit
                  <span className={`text-base font-bold tabular-nums ${manualProfitStyle.text}`}>
                    {profitNegative ? "−" : ""}{formatCurrency(Math.abs(manualPricing.untung), currency)}
                  </span>
                </p>
              </FormSection>
            </>
          )}

          <FormSection title="Catatan dan foto" icon={StickyNote} tone="navy" hint="Opsional">
            <div className="space-y-3">
              <textarea
                rows={2}
                aria-label="Catatan"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Contoh: minta bubble wrap tambahan"
                className={`${FORM_FIELD} !h-auto min-h-20 resize-y py-2.5`}
              />
              <div className="flex flex-wrap items-center gap-2">
                {imageUrls.map((url, idx) => (
                  <div key={idx} className="relative h-20 w-20 overflow-hidden rounded-input border border-surface-border bg-slate-50">
                    <img src={url} alt={`Foto ${idx + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Hapus foto ${idx + 1}`}
                      className="absolute right-0 top-0 flex h-11 w-11 items-start justify-end p-1"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/70 text-white"><X className="h-3.5 w-3.5" aria-hidden /></span>
                    </button>
                  </div>
                ))}
                {imageUrls.length < 3 && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="flex h-20 w-20 items-center justify-center rounded-input border border-surface-border bg-white text-sm font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900"
                  >
                    {isUploading ? <Loader2 className="h-5 w-5 animate-spin" aria-label="Mengunggah foto" /> : "+ Foto"}
                  </button>
                )}
                {imageUrls.length === 0 && <span className="text-xs text-slate-500">Maksimal 3 foto</span>}
              </div>
              {photoError && <p role="alert" className="text-sm text-rose-700">{photoError}</p>}
            </div>
          </FormSection>
        </fieldset>
      </form>

      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="image/*"
        onChange={handleFileUpload}
        onClick={(e) => {
          (e.target as HTMLInputElement).value = "";
        }}
      />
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
            setNamaPelanggan(newCust.nama);
            setIdPelanggan(newCust.id || "");
            setCustomerModalOpen(false);
          }}
        />
      )}
    </Modal>
  );
}
