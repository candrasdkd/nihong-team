/**
 * Digit nomor dengan kode negara (tanpa "+"), dipakai untuk wa.me dan tampilan.
 * - Diawali "+" atau "00": kode negara sudah tertulis, dibiarkan.
 * - 070/080/090 dengan 11 angka: ponsel Jepang (+81).
 * - Diawali 0 lainnya, atau 8xx tanpa 0: nomor Indonesia (+62).
 */
export function internationalPhoneDigits(raw?: string) {
  const value = String(raw || "").trim();
  const digits = value.replace(/\D/g, "");
  if (value.startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  if (/^0[789]0\d{8}$/.test(digits)) return `81${digits.slice(1)}`;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  // 81 + 70/80/90 + 8 angka adalah ponsel Jepang tanpa "+"; 8xx lainnya ponsel Indonesia tanpa 0.
  if (/^81[789]0\d{8}$/.test(digits)) return digits;
  if (/^8\d{8,11}$/.test(digits)) return `62${digits}`;
  return digits;
}

function groupSubscriber(digits: string, prefixLength: number) {
  const prefix = digits.slice(0, prefixLength);
  const rest = digits.slice(prefixLength);
  if (!rest) return prefix;
  if (rest.length <= 4) return `${prefix}-${rest}`;
  if (rest.length <= 8) {
    return `${prefix}-${rest.slice(0, -4)}-${rest.slice(-4)}`;
  }
  return `${prefix}-${rest.slice(0, 4)}-${rest.slice(4, 8)}-${rest.slice(8)}`;
}

/** Format nomor untuk tampilan tanpa mengubah nilai asli yang tersimpan. */
export function formatPhoneDisplay(raw?: string) {
  const value = raw?.trim() ?? "";
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";

  const full = internationalPhoneDigits(value);
  if (full.startsWith("62") && (digits.startsWith("0") || full.length >= 10)) {
    return `+62 ${groupSubscriber(full.slice(2), 3)}`;
  }
  if (full.startsWith("81") && full.length >= 10) {
    return `+81 ${groupSubscriber(full.slice(2), 2)}`;
  }

  const grouped = digits.match(/.{1,4}/g)?.join("-") ?? digits;
  return value.startsWith("+") ? `+${grouped}` : grouped;
}
