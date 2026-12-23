import {
  Customer,
  DeliveryCountry,
  IndonesiaDeliveryAddress,
  JapanDeliveryAddress,
} from "../types";

export const JAPAN_DELIVERY_TIME_OPTIONS = [
  { value: "No preference", label: "Tidak ditentukan", japaneseLabel: "指定なし" },
  { value: "Morning (before 12:00)", label: "Pagi (sebelum 12.00)", japaneseLabel: "午前中" },
  { value: "14:00–16:00", label: "14.00–16.00", japaneseLabel: "14時–16時" },
  { value: "16:00–18:00", label: "16.00–18.00", japaneseLabel: "16時–18時" },
  { value: "18:00–20:00", label: "18.00–20.00", japaneseLabel: "18時–20時" },
  { value: "19:00–21:00", label: "19.00–21.00", japaneseLabel: "19時–21時" },
] as const;

// Batas panjang sama dengan validDeliveryAddress di firestore/firestore.rules.
const MAX_NAME_LENGTH = 100;
const MAX_ADDRESS_LENGTH = 500;
const MAX_PHONE_LENGTH = 30;
const NAME_TOO_LONG = `Nama penerima terlalu panjang (maksimal ${MAX_NAME_LENGTH} karakter).`;
const ADDRESS_TOO_LONG = `Alamat penerima terlalu panjang (maksimal ${MAX_ADDRESS_LENGTH} karakter).`;

export function normalizeJapanPostalCode(value?: string) {
  return String(value || "").replace(/\D/g, "").slice(0, 7);
}

export function formatJapanPostalCode(value?: string) {
  const digits = normalizeJapanPostalCode(value);
  return digits.length > 3 ? `${digits.slice(0, 3)}-${digits.slice(3)}` : digits;
}

function normalizeJapanDeliveryTime(value?: string) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (JAPAN_DELIVERY_TIME_OPTIONS.some((option) => option.value === raw)) return raw;

  const normalized = raw.toLocaleLowerCase("id-ID");
  if (/tidak ada|tidak ditentukan|指定なし/.test(normalized)) {
    return "No preference";
  }
  if (/pagi|morning|午前中/.test(normalized)) {
    return "Morning (before 12:00)";
  }

  const hourMatches = normalized.match(/\d{1,2}/g)?.map(Number) || [];
  const matchingRange = JAPAN_DELIVERY_TIME_OPTIONS.find((option) => {
    const optionHours = option.value.match(/\d{1,2}/g)?.map(Number) || [];
    return optionHours.length >= 2
      && hourMatches[0] === optionHours[0]
      && hourMatches[1] === optionHours[1];
  });
  return matchingRange?.value || "";
}

export function inferDeliveryCountry(route?: string): DeliveryCountry {
  const normalized = String(route || "").toLocaleLowerCase("id-ID");
  const indonesiaIndex = Math.max(normalized.lastIndexOf("indonesia"), normalized.lastIndexOf("indo"));
  const japanIndex = Math.max(normalized.lastIndexOf("jepang"), normalized.lastIndexOf("japan"));

  if (indonesiaIndex >= 0 && japanIndex >= 0) {
    return japanIndex > indonesiaIndex ? "japan" : "indonesia";
  }
  if (japanIndex >= 0) return "japan";
  return "indonesia";
}

export function getIndonesiaDeliveryAddress(
  customer?: Customer | null,
): IndonesiaDeliveryAddress {
  const saved = customer?.alamatPengirimanIndonesia;
  return {
    namaPenerima: saved?.namaPenerima || "",
    alamatPenerima: saved?.alamatPenerima || "",
    kodePos: saved?.kodePos || "",
    noHp: saved?.noHp || "",
  };
}

export function getJapanDeliveryAddress(
  customer?: Customer | null,
): JapanDeliveryAddress {
  const saved = customer?.alamatPengirimanJepang;
  return {
    namaPenerima: saved?.namaPenerima || saved?.namaPenerimaRomaji || "",
    alamatPenerimaRomaji: saved?.alamatPenerimaRomaji || saved?.alamatPenerima || "",
    alamatPenerimaKanji: saved?.alamatPenerimaKanji || "",
    kodePos: normalizeJapanPostalCode(saved?.kodePos),
    noHpAktif: saved?.noHpAktif || "",
    jamPenerimaPaket: normalizeJapanDeliveryTime(saved?.jamPenerimaPaket),
  };
}

export function cleanIndonesiaDeliveryAddress(
  value: IndonesiaDeliveryAddress,
): IndonesiaDeliveryAddress {
  return {
    namaPenerima: value.namaPenerima.trim(),
    alamatPenerima: value.alamatPenerima.trim(),
    kodePos: value.kodePos.trim(),
    noHp: value.noHp.trim(),
  };
}

/** Pesan kesalahan pertama untuk alamat Indonesia, atau null jika valid. */
export function validateIndonesiaDeliveryAddress(value: IndonesiaDeliveryAddress): string | null {
  const address = cleanIndonesiaDeliveryAddress(value);
  if (!address.namaPenerima) return "Nama penerima wajib diisi.";
  if (address.namaPenerima.length > MAX_NAME_LENGTH) return NAME_TOO_LONG;
  if (!address.alamatPenerima) return "Alamat penerima wajib diisi.";
  if (address.alamatPenerima.length > MAX_ADDRESS_LENGTH) return ADDRESS_TOO_LONG;
  if (!/^\d{5}$/.test(address.kodePos)) return "Kode pos Indonesia harus 5 angka.";
  const phoneDigits = address.noHp.replace(/\D/g, "");
  if (!/^\+?[\d\s()-]+$/.test(address.noHp) || address.noHp.length > MAX_PHONE_LENGTH || phoneDigits.length < 9 || phoneDigits.length > 15) {
    return "Masukkan nomor HP yang valid (9–15 angka).";
  }
  return null;
}

export function cleanJapanDeliveryAddress(
  value: JapanDeliveryAddress,
): JapanDeliveryAddress {
  return {
    namaPenerima: value.namaPenerima.trim(),
    alamatPenerimaRomaji: value.alamatPenerimaRomaji.trim(),
    alamatPenerimaKanji: value.alamatPenerimaKanji.trim(),
    kodePos: normalizeJapanPostalCode(value.kodePos),
    noHpAktif: value.noHpAktif.trim(),
    jamPenerimaPaket: normalizeJapanDeliveryTime(value.jamPenerimaPaket),
  };
}

export type JapanDeliveryAddressErrors = Partial<
  Record<
    | "namaPenerima"
    | "alamatPenerimaRomaji"
    | "alamatPenerimaKanji"
    | "kodePos"
    | "noHpAktif"
    | "jamPenerimaPaket",
    string
  >
>;

export function validateJapanDeliveryAddress(
  value: JapanDeliveryAddress,
): JapanDeliveryAddressErrors {
  const address = cleanJapanDeliveryAddress(value);
  const errors: JapanDeliveryAddressErrors = {};

  if (!address.namaPenerima) {
    errors.namaPenerima = "Nama penerima wajib diisi.";
  } else if (address.namaPenerima.length > MAX_NAME_LENGTH) {
    errors.namaPenerima = NAME_TOO_LONG;
  }
  if (address.alamatPenerimaRomaji.length > MAX_ADDRESS_LENGTH) errors.alamatPenerimaRomaji = ADDRESS_TOO_LONG;
  if (address.alamatPenerimaKanji.length > MAX_ADDRESS_LENGTH) errors.alamatPenerimaKanji = ADDRESS_TOO_LONG;

  if (!address.kodePos) {
    errors.kodePos = "Kode pos wajib diisi.";
  } else if (!/^\d{7}$/.test(address.kodePos)) {
    errors.kodePos = "Kode pos Jepang harus 7 angka, misalnya 123-4567.";
  }
  if (!address.noHpAktif) {
    errors.noHpAktif = "No. HP aktif wajib diisi.";
  } else {
    const phoneDigits = address.noHpAktif.replace(/\D/g, "");
    if (!/^\+?[\d\s()-]+$/.test(address.noHpAktif) || address.noHpAktif.length > MAX_PHONE_LENGTH || phoneDigits.length < 10 || phoneDigits.length > 12) {
      errors.noHpAktif = "Masukkan nomor telepon aktif yang valid (10–12 angka).";
    }
  }
  if (!address.jamPenerimaPaket) {
    errors.jamPenerimaPaket = "Pilih salah satu waktu penerimaan paket.";
  } else if (!JAPAN_DELIVERY_TIME_OPTIONS.some((option) => option.value === address.jamPenerimaPaket)) {
    errors.jamPenerimaPaket = "Pilihan waktu penerimaan paket tidak valid.";
  }

  return errors;
}

export function isDeliveryAddressComplete(
  customer: Customer | null | undefined,
  country: DeliveryCountry,
) {
  if (country === "japan") {
    const address = getJapanDeliveryAddress(customer);
    return Object.keys(
      validateJapanDeliveryAddress(address),
    ).length === 0 && Boolean(address.alamatPenerimaRomaji || address.alamatPenerimaKanji);
  }

  const address = cleanIndonesiaDeliveryAddress(
    getIndonesiaDeliveryAddress(customer),
  );
  return Boolean(
    address.namaPenerima
      && address.alamatPenerima
      && address.kodePos
      && address.noHp,
  );
}

export function formatDeliveryAddress(
  country: "indonesia",
  address: IndonesiaDeliveryAddress,
): string;
export function formatDeliveryAddress(
  country: "japan",
  address: JapanDeliveryAddress,
): string;
export function formatDeliveryAddress(
  country: DeliveryCountry,
  address: IndonesiaDeliveryAddress | JapanDeliveryAddress,
) {
  if (country === "japan") {
    const jp = address as JapanDeliveryAddress;
    return [
      "Domestic Shipping in Japan",
      "",
      "Recipient Form",
      "",
      `•Recipient Name: ${jp.namaPenerima}`,
      `•Recipient Address (Romaji): ${jp.alamatPenerimaRomaji}`,
      `•Recipient Address (Kanji): ${jp.alamatPenerimaKanji}`,
      `•Postal Code: ${formatJapanPostalCode(jp.kodePos)}`,
      `•Active Phone Number: ${jp.noHpAktif}`,
      `•Package Receiving Time: ${jp.jamPenerimaPaket}`,
    ].join("\n");
  }

  const id = address as IndonesiaDeliveryAddress;
  return [
    "pengiriman domestik di Indonesia",
    "",
    "Form Penerima",
    "",
    `•Nama penerima: ${id.namaPenerima}`,
    `•Alamat Penerima : ${id.alamatPenerima}`,
    `•Kode pos : ${id.kodePos}`,
    `•No hp : ${id.noHp}`,
  ].join("\n");
}

export interface DeliveryAddressBatchPrintItem {
  country: DeliveryCountry;
  address: IndonesiaDeliveryAddress | JapanDeliveryAddress;
  bookingLabel: string;
  /** Alamat belum lengkap: label diberi tanda agar tidak ditempel ke paket. */
  incomplete?: boolean;
}

interface PrintableBooking {
  id: string;
  idPelanggan?: string;
  namaPelanggan: string;
  noTelponPelanggan?: string;
  rute?: string;
}

/**
 * Menyusun label cetak dari booking pada batch. Nomor label mengikuti urutan
 * booking di tabel, walaupun yang dicetak hanya booking yang dicentang.
 */
export function buildDeliveryAddressPrintItems(
  bookings: PrintableBooking[],
  customers: Customer[],
  selectedIds: string[] = [],
): DeliveryAddressBatchPrintItem[] {
  const selected = new Set(selectedIds);
  return bookings.flatMap((booking, index) => {
    if (selected.size && !selected.has(booking.id)) return [];
    const customer = customers.find((item) => item.id === booking.idPelanggan) || {
      nama: booking.namaPelanggan,
      telpon: booking.noTelponPelanggan,
    };
    const country = inferDeliveryCountry(booking.rute);
    return [{
      country,
      address: country === "japan"
        ? getJapanDeliveryAddress(customer)
        : getIndonesiaDeliveryAddress(customer),
      bookingLabel: `#${index + 1} · ${booking.namaPelanggan}`,
      incomplete: !isDeliveryAddressComplete(customer, country),
    }];
  });
}

export const LABEL_FIT_MIN = 0.6;
const LABEL_FIT_STEP = 0.05;

/**
 * Mengecilkan huruf satu label sedikit demi sedikit sampai seluruh isian muat,
 * supaya baris terakhir (No. HP, jam terima) tidak terpotong tanpa tanda.
 * Mengembalikan skala akhir.
 */
export function fitLabelCard(card: {
  scrollHeight: number;
  clientHeight: number;
  style: { setProperty(name: string, value: string): void };
}) {
  let fit = 1;
  while (card.scrollHeight > card.clientHeight + 1 && fit > LABEL_FIT_MIN + 1e-9) {
    fit = Math.max(LABEL_FIT_MIN, Math.round((fit - LABEL_FIT_STEP) * 100) / 100);
    card.style.setProperty("--fit", String(fit));
  }
  return fit;
}

function appendPrintField(
  document: Document,
  container: HTMLElement,
  label: string,
  value?: string,
) {
  if (!value) return;
  const row = document.createElement("div");
  row.className = "field";

  const fieldLabel = document.createElement("div");
  fieldLabel.className = "field-label";
  fieldLabel.textContent = label;

  const fieldValue = document.createElement("div");
  fieldValue.className = "field-value";
  fieldValue.textContent = value;

  row.append(fieldLabel, fieldValue);
  container.appendChild(row);
}

export function printDeliveryAddressBatch(
  items: DeliveryAddressBatchPrintItem[],
  batchTitle: string,
) {
  if (!items.length) return false;

  const popup = window.open("", "_blank", "width=1100,height=820");
  if (!popup) return false;
  popup.opener = null;

  popup.document.title = `Label Alamat - ${batchTitle}`;

  const style = popup.document.createElement("style");
  style.textContent = `
    @page { size: A4 portrait; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; color: #0f172a; font-family: Arial, Helvetica, sans-serif; }
    body { background: #eef2f7; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .sheet {
      width: 194mm;
      height: 281mm;
      margin: 8mm auto;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: repeat(4, minmax(0, 1fr));
      gap: 2mm;
      break-after: page;
      page-break-after: always;
    }
    .sheet:last-child { break-after: auto; page-break-after: auto; }
    .label-card {
      position: relative;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      padding: 3.5mm;
      background: #fff;
      border: 0.35mm dashed #64748b;
      border-radius: 2mm;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .cut-mark {
      position: absolute;
      top: 1.2mm;
      left: 1.8mm;
      padding: 0 1mm;
      background: #fff;
      color: #64748b;
      font-size: 7pt;
      line-height: 1;
    }
    .card-topline {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 3mm;
      padding-bottom: 1.4mm;
      border-bottom: 0.25mm solid #cbd5e1;
    }
    .booking-label {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      border-radius: 999px;
      padding: 1mm 2mm;
      background: #0f172a;
      color: #fff;
      font-size: calc(7pt * var(--fit, 1));
      font-weight: 800;
    }
    .incomplete-label {
      flex-shrink: 0;
      border: 0.3mm solid #dc2626;
      border-radius: 999px;
      padding: 0.8mm 1.8mm;
      color: #dc2626;
      font-size: 6.5pt;
      font-weight: 900;
      letter-spacing: 0.03em;
    }
    .card-topline.has-warning { justify-content: space-between; }
    .label-card.is-incomplete { border-color: #dc2626; }
    .label-card.fitting { padding-bottom: 7mm; }
    .empty-address { margin-top: 2mm; color: #dc2626; font-size: 8pt; font-weight: 800; }
    .country-title { margin: calc(1.8mm * var(--fit, 1)) 0 calc(1.5mm * var(--fit, 1)); font-size: calc(9pt * var(--fit, 1)); font-weight: 900; line-height: 1.1; }
    .fields {
      display: flex;
      flex-direction: column;
      gap: calc(0.9mm * var(--fit, 1));
    }
    .field { min-width: 0; }
    .field-label { color: #64748b; font-size: calc(5.5pt * var(--fit, 1)); font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; }
    .field-value {
      margin-top: 0.2mm;
      color: #0f172a;
      font-size: calc(7.7pt * var(--fit, 1));
      font-weight: 700;
      line-height: 1.15;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
      text-transform: uppercase;
    }
    @media print {
      body { background: #fff; }
      .sheet { margin: 0; }
    }
  `;
  popup.document.head.appendChild(style);

  for (let pageStart = 0; pageStart < items.length; pageStart += 8) {
    const sheet = popup.document.createElement("section");
    sheet.className = "sheet";

    items.slice(pageStart, pageStart + 8).forEach((item) => {
      const card = popup.document.createElement("article");
      card.className = "label-card";

      const cutMark = popup.document.createElement("span");
      cutMark.className = "cut-mark";
      cutMark.textContent = "✂ CUT";

      const topLine = popup.document.createElement("div");
      topLine.className = "card-topline";
      const bookingLabel = popup.document.createElement("span");
      bookingLabel.className = "booking-label";
      bookingLabel.textContent = item.bookingLabel;
      if (item.incomplete) {
        card.classList.add("is-incomplete");
        topLine.classList.add("has-warning");
        const warning = popup.document.createElement("span");
        warning.className = "incomplete-label";
        warning.textContent = "ALAMAT BELUM LENGKAP";
        topLine.append(warning);
      }
      topLine.append(bookingLabel);

      const title = popup.document.createElement("h2");
      title.className = "country-title";
      title.textContent = item.country === "japan"
        ? "Domestic Shipping in Japan"
        : "Pengiriman Domestik di Indonesia";

      const fields = popup.document.createElement("div");
      fields.className = `fields fields-${item.country}`;
      if (item.country === "japan") {
        const address = item.address as JapanDeliveryAddress;
        appendPrintField(popup.document, fields, "Recipient Name", address.namaPenerima);
        appendPrintField(popup.document, fields, "Recipient Address (Romaji)", address.alamatPenerimaRomaji);
        appendPrintField(popup.document, fields, "Recipient Address (Kanji)", address.alamatPenerimaKanji);
        appendPrintField(popup.document, fields, "Postal Code", formatJapanPostalCode(address.kodePos));
        appendPrintField(popup.document, fields, "Active Phone Number", address.noHpAktif);
        appendPrintField(popup.document, fields, "Package Receiving Time", address.jamPenerimaPaket);
      } else {
        const address = item.address as IndonesiaDeliveryAddress;
        appendPrintField(popup.document, fields, "Nama Penerima", address.namaPenerima);
        appendPrintField(popup.document, fields, "Alamat Penerima", address.alamatPenerima);
        appendPrintField(popup.document, fields, "Kode Pos", address.kodePos);
        appendPrintField(popup.document, fields, "No. HP", address.noHp);
      }

      if (!fields.childElementCount) {
        const empty = popup.document.createElement("p");
        empty.className = "empty-address";
        empty.textContent = "Alamat belum diisi pelanggan.";
        fields.append(empty);
      }

      card.append(cutMark, topLine, title, fields);
      sheet.appendChild(card);
    });

    popup.document.body.appendChild(sheet);
  }

  // Saat mengukur, ruang bawah label ditambah agar tersisa jarak aman di kertas:
  // hasil print bisa sedikit lebih tinggi daripada tampilan di layar.
  popup.document.querySelectorAll<HTMLElement>(".label-card").forEach((card) => {
    card.classList.add("fitting");
    fitLabelCard(card);
    card.classList.remove("fitting");
  });

  window.setTimeout(() => {
    popup.focus();
    popup.print();
  }, 250);
  return true;
}
