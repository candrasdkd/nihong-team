import { useState } from "react";
import { Customer, DepartureSchedule, PreOrder } from "../types";
import {
  buildDeliveryAddressPrintItems,
  DeliveryAddressBatchPrintItem,
  inferDeliveryCountry,
  isDeliveryAddressComplete,
  printDeliveryAddressBatch,
} from "../utils/deliveryAddress";
import { buildPublicUrl } from "../utils/publicUrl";
import { createDeliveryAddressLink } from "../services/deliveryAddressFirebase";
import { createShareToken } from "../utils/shareToken";
import { normalizeWhatsAppPhone } from "../utils/whatsapp";
import { errorMessage } from "../utils/errors";

type ShowToast = (message: string, type: "success" | "error" | "info" | "warning") => void;

/** Link form alamat pengiriman (salin / WhatsApp) dan cetak label alamat per batch. */
export function useBookingDeliveryAddress({
  schedule,
  customers,
  pos,
  selectedIds,
  showToast,
}: {
  schedule: DepartureSchedule;
  customers: Customer[];
  pos: PreOrder[];
  selectedIds: string[];
  showToast?: ShowToast;
}) {
  const [deliveryLinkCopied, setDeliveryLinkCopied] = useState<string | null>(null);
  const [printReview, setPrintReview] = useState<DeliveryAddressBatchPrintItem[] | null>(null);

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
    const shareToken = createShareToken();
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
    } catch (error) {
      if (whatsappWindow && !whatsappWindow.closed) whatsappWindow.close();
      showToast?.(errorMessage(error) || "Gagal membuat link form alamat.", "error");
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

  return {
    deliveryLinkCopied,
    printReview,
    setPrintReview,
    handleDeliveryAddressShare,
    openDeliveryAddressPrint,
    handleDeliveryAddressBatchPrint,
  };
}
