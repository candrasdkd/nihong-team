import type { FieldValue, Timestamp } from "firebase/firestore";
import type { CustomerPricingDefaults, OrderPricing } from "./utils/orderPricing";

/**
 * Nilai waktu di dokumen Firestore: Timestamp saat dibaca, serverTimestamp() (FieldValue)
 * saat ditulis, atau angka/tanggal pada data lama. Tampilkan lewat parseSafeDate/formatDate.
 */
export type FirestoreTime = Timestamp | FieldValue | Date | number | string | null;

export type OrderStatus =
  | "Belum Membayar"
  | "DP Terbayar"
  | "Selesai";

export type TabId =
  | "home"
  | "orders"
  | "customers"
  | "cash"
  | "jastipers"
  | "schedules"
  | "preorders"
  | "inbox"
  | "menu"
  | string;

export interface Order {
  idPelanggan?: string;
  id?: string;
  no: string;
  namaBarang: string;
  kategori?: string;
  tanggal: string;
  namaPelanggan: string;
  revision?: number;
  jumlahKg: number;
  totalHarga?: number;
  status?: OrderStatus;
  tipeNominal?: string;
  imageUrl?: string | string[];
  dpNominal?: number;
  dpTanggal?: string;
  dpMetode?: string;
  dpCatatan?: string;
  pelunasanNominal?: number;
  pelunasanTanggal?: string;
  pelunasanMetode?: string;
  pelunasanCatatan?: string;
  /** Rincian kalkulator harga; null/absen untuk pesanan yang diisi manual. */
  pricing?: OrderPricing | null;
  /** Jadwal keberangkatan asal pesanan (diisi saat booking dipindah ke pesanan). */
  idJadwal?: string;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

export type Customer = {
  id?: string;
  nama: string;
  alamat?: string;
  telpon?: string;
  alamatPengirimanIndonesia?: IndonesiaDeliveryAddress;
  alamatPengirimanJepang?: JapanDeliveryAddress;
  /** Kebiasaan harga terakhir pelanggan, dipakai sebagai isian awal kalkulator. */
  pricingDefaults?: CustomerPricingDefaults;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
};

export type DeliveryCountry = "indonesia" | "japan";

export interface IndonesiaDeliveryAddress {
  namaPenerima: string;
  alamatPenerima: string;
  kodePos: string;
  noHp: string;
}

export interface JapanDeliveryAddress {
  namaPenerima: string;
  alamatPenerimaRomaji: string;
  alamatPenerimaKanji: string;
  /** Field lama yang tetap dibaca saat migrasi data alamat Jepang. */
  namaPenerimaRomaji?: string;
  alamatPenerima?: string;
  kodePos: string;
  noHpAktif: string;
  jamPenerimaPaket: string;
}
export type SubscribeOpts = {
  q?: string; // (belum diimplementasi server-side; gunakan client-side jika perlu)
  status?: string;
  fromInput?: string; // yyyy-MM-dd (inklusif, 00:00)
  toInput?: string; // yyyy-MM-dd (inklusif, 23:59:59)
  sort?: "asc" | "desc"; // default 'desc'
  limit?: number | null; // default 250; null explicitly requests the complete result
};
// ===== Type Definitions =====
/**
 * Pesanan seperti yang dipakai UI dan dikirim form pesanan: Order + rincian harga.
 * Total (kgCeil, totalPembayaran, totalKeuntungan) ikut terbaca dari Firestore, tetapi
 * saat menyimpan selalu dihitung ulang oleh ordersFirebase (computeDerived).
 */
export type ExtendedOrder = Order &
  Partial<{
    pengiriman: string;
    catatan: string;
    hargaJastip: number;
    hargaJastipMarkup: number;
    hargaOngkir: number;
    hargaOngkirMarkup: number;
    tipeNominal: string;
    kgCeil: number;
    totalPembayaran: number;
    totalKeuntungan: number;
    /** Hanya ada di sebagian pesanan lama; pesanan baru tidak menyimpannya (invoice menampilkannya jika ada). */
    namaJastiper: string;
  }>;

export type OrderDoc = {
  revision?: number;
  id: string;
  no: string;
  tanggal: string; // format dianjurkan: 'yyyy-MM-dd' agar range query & sorting valid
  idPelanggan: string;
  namaPelanggan: string;
  namaBarang: string;
  kategori?: string;
  pengiriman?: string;
  jumlahKg: number;
  kgCeil: number;
  hargaJastip: number;
  hargaJastipMarkup: number;
  hargaOngkir: number;
  hargaOngkirMarkup: number;
  totalPembayaran: number;
  totalKeuntungan: number;
  status: OrderStatus;
  tipeNominal?: string;
  catatan?: string;
  /** Satu URL (data lama) atau beberapa foto. */
  imageUrl?: string | string[];
  dpNominal?: number;
  dpTanggal?: string;
  dpMetode?: string;
  dpCatatan?: string;
  pelunasanNominal?: number;
  pelunasanTanggal?: string;
  pelunasanMetode?: string;
  pelunasanCatatan?: string;
  pricing?: OrderPricing | null;
  idJadwal?: string;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
};

export type PeriodType = "30d" | "3m" | "12m";

export type Option = { label: string; value: string };

export interface AppSettings {
  jastipYenPerKg?: number;
  unitPriceIdr?: number; // legacy fallbacks / future global master unit price
  /** Tarif bagasi standar per kg (yen) dan kurs tetap untuk kalkulator harga pesanan. */
  tarifJepangIndo?: number;
  tarifIndoJepang?: number;
  kursTetap?: number;
  updatedAt?: string;
}

// ===== Jastiper Types =====
export interface Jastiper {
  id: string;
  nama: string;
  noTelpon: string;
  alamat: string;
  shareLocationUrl?: string;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

// ===== Departure Schedule Types =====
export type ScheduleStatus = "Open" | "Closed";

export interface DepartureSchedule {
  id: string;
  idJastiper: string;
  namaJastiper: string;
  rute: string;
  tanggalBerangkat: string;   // YYYY-MM-DD
  tanggalLastDrop: string;    // YYYY-MM-DD (batas akhir konsumen titip barang)
  slotBeratKg: number;        // Kapasitas berat total tersedia
  beratTerpakai: number;      // Akumulasi dari Pre Order aktif
  status: ScheduleStatus;
  catatan?: string;
  hargaFeeJastiper?: number;   // Fee Jastiper per Kg
  /** Kurs yen yang dipakai jastiper trip ini; kosong/0 = ikut kurs hari ini. */
  kursJastiper?: number;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

// ===== Pre Order Types =====
export interface PreOrderItem {
  namaBarang: string;
  kategori?: string;
  catatan?: string;
  checked?: boolean;
}

export type PreOrderStatus = "Pending" | "Selesai";

export interface PreOrder {
  id: string;
  idJadwal: string;
  namaJastiper: string;
  rute: string;
  tanggalBerangkat: string;
  idPelanggan: string;
  namaPelanggan: string;
  noTelponPelanggan?: string;
  pic?: string;
  items: PreOrderItem[];
  totalKg: number;
  status: PreOrderStatus;
  catatan?: string;
  nihongStoreOrderId?: string;
  nihongStoreOrderNo?: string;
  convertedOrderId?: string;
  deliveryAddressShareToken?: string;
  deliveryAddressShareCreatedAt?: FirestoreTime;
  productShareToken?: string;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

// ===== NihongStore Inbox Types =====
export type NihongStoreOrderStatus = "inbox" | "assigned" | "rejected";

export interface NihongStoreItem {
  namaBarang: string;
  kodeBarang?: string;
  warna?: string;
  ukuran?: string;
  jumlah: number;
  hargaYen?: number;
  hargaIdr?: number;
  beratKg?: number;
  imageUrl?: string;
  url?: string;
  catatan?: string;
  status?: string;
}

export interface NihongStoreOrder {
  id: string;
  no: string;
  namaPelanggan: string;
  noTelponPelanggan: string;
  alamatPelanggan?: string;
  idPelanggan?: string;
  items: NihongStoreItem[];
  totalKg: number;
  totalEstimasiHargaIdr?: number;
  totalEstimasiHargaYen?: number;
  catatan?: string;
  status: NihongStoreOrderStatus;
  displayStatus?: string;
  paymentStatus?: string;
  assignedScheduleId?: string;
  assignedScheduleRoute?: string;
  assignedScheduleDate?: string;
  assignedPreOrderId?: string;
  assignedOrderId?: string;
  timeline?: Array<{ status: string; note: string; at: string }>;
  source?: string;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}
