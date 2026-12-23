import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LockKeyhole,
  MapPin,
  PackageCheck,
  Save,
} from "lucide-react";
import {
  DeliveryCountry,
  IndonesiaDeliveryAddress,
  JapanDeliveryAddress,
} from "../types";
import {
  getPublicDeliveryAddressLink,
  PublicDeliveryAddressLinkError,
  submitPublicDeliveryAddress,
} from "../services/deliveryAddressFirebase";
import {
  cleanIndonesiaDeliveryAddress,
  cleanJapanDeliveryAddress,
  formatJapanPostalCode,
  getIndonesiaDeliveryAddress,
  getJapanDeliveryAddress,
  JapanDeliveryAddressErrors,
  validateJapanDeliveryAddress,
} from "../utils/deliveryAddress";
import {
  IndonesiaDeliveryAddressFields,
  JapanDeliveryAddressFields,
} from "../components/Customer/DeliveryAddressFields";
import { errorCode, errorMessage } from "../utils/errors";

type LoadState = "loading" | "ready" | "invalid" | "used" | "error";

function ReadOnlyField({
  label,
  value,
  wide = false,
}: {
  label: string;
  value?: string;
  wide?: boolean;
}) {
  return (
    <div className={`rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left ${wide ? "sm:col-span-2" : ""}`}>
      <dt className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-400">
        {label}
      </dt>
      <dd className="mt-1.5 whitespace-pre-wrap break-words text-sm font-bold leading-relaxed text-slate-800">
        {value || "-"}
      </dd>
    </div>
  );
}

function CompletedView({
  customerName,
  country,
  route,
  indonesiaAddress,
  japanAddress,
}: {
  customerName: string;
  country: DeliveryCountry;
  route: string;
  indonesiaAddress: IndonesiaDeliveryAddress;
  japanAddress: JapanDeliveryAddress;
}) {
  const destinationLabel = country === "japan" ? "Jepang" : "Indonesia";

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-brand-mist px-4 py-4 sm:py-6">
      <motion.main
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-2xl shadow-emerald-200/40"
      >
        <div className="border-b border-emerald-100 bg-emerald-50/70 px-4 py-5 text-center sm:px-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 ring-8 ring-emerald-50">
            <CheckCircle2 className="h-8 w-8" strokeWidth={2.5} />
          </div>
          <h1 className="mt-4 text-2xl font-black text-slate-900">Alamat Berhasil Dikirim</h1>
          <p className="mt-2 text-sm font-medium leading-relaxed text-slate-500">
            Data pengiriman domestik ke {destinationLabel} sudah tersimpan.
          </p>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">
              Data yang dikirim
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-500">
              {customerName ? `${customerName} · ` : ""}{route || destinationLabel}
            </p>
          </div>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {country === "japan" ? (
              <>
                <ReadOnlyField label="Nama Penerima" value={japanAddress.namaPenerima} wide />
                <ReadOnlyField label="Alamat Penerima (Romaji)" value={japanAddress.alamatPenerimaRomaji} wide />
                {japanAddress.alamatPenerimaKanji && (
                  <ReadOnlyField label="Alamat Penerima (Kanji)" value={japanAddress.alamatPenerimaKanji} wide />
                )}
                <ReadOnlyField label="Kode Pos" value={formatJapanPostalCode(japanAddress.kodePos)} />
                <ReadOnlyField label="No. HP Aktif" value={japanAddress.noHpAktif} />
                <ReadOnlyField label="Jam Penerima Paket" value={japanAddress.jamPenerimaPaket} wide />
              </>
            ) : (
              <>
                <ReadOnlyField label="Nama Penerima" value={indonesiaAddress.namaPenerima} wide />
                <ReadOnlyField label="Alamat Penerima" value={indonesiaAddress.alamatPenerima} wide />
                <ReadOnlyField label="Kode Pos" value={indonesiaAddress.kodePos} />
                <ReadOnlyField label="No. HP" value={indonesiaAddress.noHp} />
              </>
            )}
          </dl>

          <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold leading-relaxed text-slate-500">
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Data ini hanya dapat dilihat dan tidak bisa diubah lagi. Jika ada kesalahan, hubungi admin untuk meminta link baru.
            </p>
          </div>
        </div>
      </motion.main>
    </div>
  );
}

export function SharedDeliveryAddressPage({ shareToken }: { shareToken: string }) {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [customerName, setCustomerName] = useState("");
  const [country, setCountry] = useState<DeliveryCountry>("indonesia");
  const [route, setRoute] = useState("");
  const [indonesiaAddress, setIndonesiaAddress] = useState<IndonesiaDeliveryAddress>(
    getIndonesiaDeliveryAddress(),
  );
  const [japanAddress, setJapanAddress] = useState<JapanDeliveryAddress>(
    getJapanDeliveryAddress(),
  );
  const [japanErrors, setJapanErrors] = useState<JapanDeliveryAddressErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadState("loading");

    getPublicDeliveryAddressLink(shareToken)
      .then((result) => {
        if (!active) return;
        if (result.status === "invalid") {
          setLoadState(result.status);
          return;
        }

        setCustomerName(result.customerName);
        setCountry(result.link.country);
        setRoute(result.link.route);
        // Setelah dikirim tampilkan kiriman pelanggan; sebelum itu alamat yang sudah tersimpan.
        const address = result.status === "used" ? result.link.submittedAddress : result.link.savedAddress;
        if (result.link.country === "japan") {
          setJapanAddress(getJapanDeliveryAddress({
            nama: result.customerName,
            alamatPengirimanJepang: address as JapanDeliveryAddress | undefined,
          }));
        } else {
          setIndonesiaAddress(getIndonesiaDeliveryAddress({
            nama: result.customerName,
            alamatPengirimanIndonesia: address as IndonesiaDeliveryAddress | undefined,
          }));
        }
        setLoadState(result.status === "used" ? "used" : "ready");
      })
      .catch((error) => {
        console.error("Gagal membuka form alamat publik:", error);
        if (active) setLoadState("error");
      });

    return () => {
      active = false;
    };
  }, [shareToken]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);

    if (country === "japan") {
      const validationErrors = validateJapanDeliveryAddress(japanAddress);
      if (Object.keys(validationErrors).length > 0) {
        setJapanErrors(validationErrors);
        setMessage("Periksa kembali data yang ditandai sebelum mengirim alamat.");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (country === "japan") {
        const cleanedAddress = cleanJapanDeliveryAddress(japanAddress);
        await submitPublicDeliveryAddress(
          shareToken,
          "japan",
          cleanedAddress,
        );
        setJapanAddress(cleanedAddress);
      } else {
        const cleanedAddress = cleanIndonesiaDeliveryAddress(indonesiaAddress);
        await submitPublicDeliveryAddress(
          shareToken,
          "indonesia",
          cleanedAddress,
        );
        setIndonesiaAddress(cleanedAddress);
      }
      setLoadState("used");
    } catch (error) {
      if (error instanceof PublicDeliveryAddressLinkError) {
        setLoadState(errorCode(error) === "used" ? "used" : "invalid");
      } else {
        setMessage(errorMessage(error) || "Alamat belum berhasil disimpan. Silakan coba lagi.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loadState === "loading") {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-brand-navy" />
          <p className="text-sm font-bold text-slate-500">Membuka form alamat pengiriman...</p>
        </div>
      </div>
    );
  }

  if (loadState === "used") {
    return (
      <CompletedView
        customerName={customerName}
        country={country}
        route={route}
        indonesiaAddress={indonesiaAddress}
        japanAddress={japanAddress}
      />
    );
  }

  if (loadState !== "ready") {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-5 text-center shadow-xl shadow-slate-200/60">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-black text-slate-800">Link Tidak Berlaku</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            {loadState === "invalid"
              ? "Link ini tidak valid atau sudah digantikan dengan link yang baru. Hubungi admin untuk meminta link terbaru."
              : "Terjadi kendala saat memuat form. Periksa koneksi lalu coba buka ulang link ini."}
          </p>
        </div>
      </div>
    );
  }

  const destinationLabel = country === "japan" ? "Jepang" : "Indonesia";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-brand-mist/60 px-4 py-4 sm:py-6">
      <motion.main
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-300/40"
      >
        <header className="bg-gradient-to-br from-slate-900 via-slate-800 to-brand-navyDark px-4 py-4 text-white sm:px-5">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
              <PackageCheck className="h-6 w-6 text-brand-navy/20" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-brand-navy/20">
                Form Penerima
              </p>
              <h1 className="mt-1 text-xl font-black sm:text-2xl">
                Pengiriman Domestik di {destinationLabel}
              </h1>
              <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-white/65">
                <MapPin className="h-3.5 w-3.5" />
                Tujuan otomatis mengikuti rute {route}
              </p>
            </div>
          </div>
        </header>

        <div className="border-b border-brand-navy/10 bg-brand-mist/70 px-4 py-3 sm:px-5">
          <div className="flex items-start gap-2 text-xs leading-relaxed text-brand-navyDark">
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Halo{customerName && <> <strong>{customerName}</strong></>}. Periksa kembali sebelum menyimpan karena form hanya dapat dikirim satu kali.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-5">
          {country === "japan" ? (
            <JapanDeliveryAddressFields
              value={japanAddress}
              onChange={(value) => {
                setJapanAddress(value);
                setJapanErrors({});
                setMessage(null);
              }}
              disabled={submitting}
              errors={japanErrors}
            />
          ) : (
            <IndonesiaDeliveryAddressFields
              value={indonesiaAddress}
              onChange={(value) => { setIndonesiaAddress(value); setMessage(null); }}
              disabled={submitting}
            />
          )}

          {message && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          <div className="flex justify-end border-t border-slate-100 pt-5">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-navy px-4 text-sm font-extrabold text-white shadow-lg shadow-brand-navy/20 transition hover:bg-brand-navyLight disabled:cursor-wait disabled:opacity-60 sm:w-auto"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {submitting ? "Menyimpan..." : "Kirim Alamat Sekali"}
            </button>
          </div>
        </form>
      </motion.main>
    </div>
  );
}
