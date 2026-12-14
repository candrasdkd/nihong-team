export function normalizeWhatsAppPhone(value?: string) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  return digits;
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
