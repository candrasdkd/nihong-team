import { internationalPhoneDigits } from "./phone";

/** Nomor untuk wa.me: angka saja dengan kode negara, tanpa "+". */
export function normalizeWhatsAppPhone(value?: string) {
  return internationalPhoneDigits(value);
}

/** Buka chat WhatsApp (wa.me) dengan pesan opsional. */
export function openWhatsApp(rawNumber?: string, message?: string) {
  const wa = normalizeWhatsAppPhone(rawNumber);
  if (!wa) {
    alert("Nomor telepon tidak valid atau kosong.");
    return;
  }
  const url = `https://wa.me/${wa}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
  window.open(url, "_blank", "noopener,noreferrer");
}
