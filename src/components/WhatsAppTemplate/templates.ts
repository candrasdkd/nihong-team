// Data template pesan WhatsApp untuk halaman Template WA.
import { ArrowLeftRight, Clock, Landmark, Mail, MapPin, MessageCircle, PackageCheck, PackageX, Ruler, ShieldAlert, Truck, CreditCard } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type TemplateId =
  | "yen-payment"
  | "bank-account"
  | "dp-confirmed"
  | "settlement-reminder"
  | "japan-address"
  | "indonesia-address"
  | "tracking-number"
  | "indo-japan"
  | "japan-indo"
  | "yamato-estimate"
  | "letterpack-estimate"
  | "last-drop-reminder"
  | "oversized-item"
  | "cannot-carry"
  | "restricted-items";

export type TemplateCategory = "all" | "ongkir" | "pembayaran" | "alamat" | "aturan";

export interface WhatsAppTemplate {
  id: TemplateId;
  title: string;
  category: TemplateCategory;
  description: string;
  icon: LucideIcon;
  text: string;
  badge?: string;
}

export const TEMPLATES: WhatsAppTemplate[] = [
  // ─── PEMBAYARAN & DP ───
  {
    id: "bank-account",
    category: "pembayaran",
    title: "Informasi nomor rekening",
    description: "Kirim detail rekening BCA dan Mandiri.",
    icon: Landmark,
    badge: "Populer",
    text: `Halo Kak, berikut nomor rekening untuk pembayaran:

*BCA*
0800826764

*MANDIRI*
700012366782

Semua rekening atas nama:
*DIN MIZWAR ULYA SYEKH KHODIR*

Terima kasih! 🙏`,
  },
  {
    id: "dp-confirmed",
    category: "pembayaran",
    title: "Konfirmasi Penerimaan DP",
    description: "Konfirmasi DP telah masuk dan pesanan masuk antrean belanja.",
    icon: CreditCard,
    badge: "Baru",
    text: `Halo Kak [Nama], salam dari Tim *Nihong Jastip*! 🙏🇯🇵

Kami konfirmasikan bahwa DP untuk pesanan Kakak telah kami terima dengan baik. Terima kasih banyak atas pembayarannya! ✨

Pesanan Kakak resmi masuk ke antrean daftar belanja jastiper kami di Jepang. Kami akan kabari kembali saat barang mulai dibelanjakan atau jika ada update dari toko ya Kak. 🛍️`,
  },
  {
    id: "settlement-reminder",
    category: "pembayaran",
    title: "Pengingat Pelunasan Barang Tiba",
    description: "Barang sudah mendarat di Indo, ingatkan pelunasan sebelum kirim ekspedisi.",
    icon: PackageCheck,
    badge: "Penting",
    text: `Halo Kak [Nama]! Kabar gembira dari Tim *Nihong Jastip* 📦🎉

Barang titipan Kakak sudah tiba di Indonesia dan telah selesai melewati pemeriksaan tim kami dengan kondisi aman & lengkap.

Mohon bantuan untuk menyelesaikan sisa pelunasan dan konfirmasi alamat pengiriman lengkap agar paket dapat segera kami serahkan ke pihak ekspedisi kurir lokal hari ini. Terima kasih banyak Kak! 🙏✨`,
  },
  {
    id: "yen-payment",
    category: "pembayaran",
    title: "Pembayaran bukan Yen",
    description: "Penjelasan bahwa pembayaran diterima dalam Rupiah.",
    icon: MessageCircle,
    text: `Mohon maaf, saat ini kami tidak dapat menerima pembayaran menggunakan mata uang Yen (JPY).

Hal ini dikarenakan adanya regulasi dan aturan perbankan/pemerintah Jepang yang sangat ketat terkait transaksi serta lalu lintas pembayaran mata uang Yen.

Untuk kemudahan dan kelancaran transaksi, kami menyarankan pembayaran dilakukan menggunakan Rupiah.

Terima kasih banyak atas pengertian dan kerja samanya.`,
  },

  // ─── ONGKIR & TARIF ───
  {
    id: "yamato-estimate",
    category: "ongkir",
    title: "Estimasi ongkir Yamato · Jepang",
    description: "Hitung otomatis ongkir domestik dari rute dan berat.",
    icon: ArrowLeftRight,
    badge: "Kalkulator",
    text: `Halo Kak! Berikut perkiraan biaya pengiriman domestik Jepang menggunakan Yamato:

📍 Rute: [prefektur asal] → [prefektur tujuan]
⚖️ Berat paket: [berat] kg
📦 Ukuran minimum berdasarkan berat: [ukuran]
🚚 Estimasi ongkir Yamato: *¥[nominal]*

Estimasi ini memakai tarif tunai Yamato dan ukuran minimum berdasarkan berat saja. Ukuran final ditentukan dari dimensi dan berat paket, sehingga ongkir dapat berubah setelah paket diukur. Biaya ini belum termasuk tarif handcarry.`,
  },
  {
    id: "letterpack-estimate",
    category: "ongkir",
    title: "Estimasi Letter Pack · Jepang",
    description: "Tarif tetap Japan Post, divalidasi berdasarkan berat dan ketebalan.",
    icon: Mail,
    badge: "Kalkulator",
    text: `Halo Kak! Berikut perkiraan biaya pengiriman domestik Jepang menggunakan Japan Post Letter Pack:

📮 Jenis: [Letter Pack Light / Letter Pack Plus]
⚖️ Berat paket: [berat] kg
🚚 Ongkir domestik: *¥[nominal]* (tarif tetap seluruh Jepang)

Letter Pack hanya berlaku untuk pengiriman domestik di Jepang dan menggunakan amplop khusus Japan Post. Biaya ini belum termasuk tarif handcarry.`,
  },
  {
    id: "indo-japan",
    category: "ongkir",
    title: "Tarif Indonesia → Jepang",
    description: "Info tarif handcarry ¥1.200 per kg.",
    icon: ArrowLeftRight,
    text: `Halo Kak! Untuk rute Indonesia → Jepang, tarif handcarry saat ini *¥1.200/kg*. Tarif tersebut belum termasuk biaya pengiriman domestik.

Jika ingin menitipkan barang, silakan kirim nama barang atau tautan produk dan perkiraan beratnya ya. Berat akhir akan mengikuti hasil penimbangan.

Terima kasih! 🙏`,
  },
  {
    id: "japan-indo",
    category: "ongkir",
    title: "Tarif Jepang → Indonesia",
    description: "Info tarif handcarry ¥1.400 per kg.",
    icon: ArrowLeftRight,
    text: `Halo Kak! Untuk rute Jepang → Indonesia, tarif handcarry saat ini *¥1.400/kg*. Tarif tersebut belum termasuk biaya pengiriman domestik.

Jika ingin menitipkan barang, silakan kirim nama barang atau tautan produk dan perkiraan beratnya ya. Berat akhir akan mengikuti hasil penimbangan.

Terima kasih! 🙏`,
  },

  // ─── ALAMAT & RESI ───
  {
    id: "tracking-number",
    category: "alamat",
    title: "Pemberitahuan Resi Pengiriman",
    description: "Kirim nomor resi kurir JNE/J&T/Sicepat setelah paket diserahkan.",
    icon: Truck,
    badge: "Baru",
    text: `Halo Kak [Nama]! Paket titipan Kakak sudah resmi dikirimkan via ekspedisi domestik hari ini 🚚📦

📍 Ekspedisi: [JNE / J&T / SiCepat / Lion Parcel]
🔖 Nomor Resi: [Masukkan nomor resi di sini]
🔗 Status pengiriman dapat dicek berkala di web atau aplikasi ekspedisi terkait.

Terima kasih banyak telah berbelanja titip di *Nihong Jastip*! Ditunggu pesanan berikutnya ya Kak 🥰🙏`,
  },
  {
    id: "japan-address",
    category: "alamat",
    title: "Alamat Jepang · Romaji & Kanji",
    description: "Kirim kontak dan alamat Jepang dalam dua format.",
    icon: MapPin,
    text: `Halo Kak, berikut alamat kontak kami di Jepang dalam format Romaji dan Kanji:

Nama: DIN MIZWAR
Telepon: 07084476483
Kode pos: 595-0811

*Alamat Romaji:*
Osaka-fu, Senboku-gun, Tadaoka-cho, Tadaoka-kita 2-13-4

*Alamat Kanji:*
大阪府泉北郡忠岡町忠岡北２－１３－４`,
  },
  {
    id: "indonesia-address",
    category: "alamat",
    title: "Alamat Indonesia · Candra",
    description: "Kirim nama, nomor telepon, dan alamat di Depok.",
    icon: MapPin,
    text: `Halo Kak, berikut alamat di Indonesia:

Nama: Candra
Telepon: 085156775933

Alamat:
Jl. Garuda I, Gg. Acim II No. 58
Kp. Rumbut, RT 011/009
Pasir Gunung Selatan, Kec. Cimanggis
Kota Depok, Jawa Barat 16451
Indonesia`,
  },

  // ─── ATURAN & JADWAL ───
  {
    id: "last-drop-reminder",
    category: "aturan",
    title: "Pengingat Batas Titip (Last Drop)",
    description: "Pengingat penutupan jadwal titipan sebelum jastiper berangkat.",
    icon: Clock,
    badge: "Penting",
    text: `Halo Kak [Nama]! ⏰✈️
Mengingatkan kembali bahwa batas akhir penerimaan titipan (*Last Drop*) untuk jadwal keberangkatan terdekat akan segera ditutup.

Bagi Kakak yang masih ingin menitipkan barang belanjaan atau mengirimkan paket ke alamat kami di Jepang, mohon konfirmasi dan selesaikan detailnya sebelum jadwal ditutup agar kuota bagasi dapat kami amankan. Terima kasih! 🙏`,
  },
  {
    id: "oversized-item",
    category: "aturan",
    title: "Barang besar · tarif satuan",
    description: "Harga dihitung per barang, bukan per kg.",
    icon: Ruler,
    text: `Halo Kak! Untuk barang berukuran besar, tarif handcarry tidak dihitung per kg, melainkan per barang/satuan.

Harganya menyesuaikan ukuran, volume, dan jenis barang. Boleh kirim nama barang, tautan produk, serta ukuran atau dimensinya? Kami cek dulu dan konfirmasi tarif sebelum pesanan diproses.

Terima kasih! 🙏`,
  },
  {
    id: "cannot-carry",
    category: "aturan",
    title: "Barang terlalu besar",
    description: "Info barang bulky yang tidak bisa dibawa.",
    icon: PackageX,
    text: `Mohon maaf Kak, kami belum bisa menerima barang yang terlalu besar atau memakan banyak ruang untuk dibawa Handcarry.

Barang tersebut tidak muat atau tidak memungkinkan dibawa dengan kapasitas bagasi yang tersedia.

Terima kasih atas pengertiannya.`,
  },
  {
    id: "restricted-items",
    category: "aturan",
    title: "Barang terlarang & terbatas",
    description: "Jelaskan barang yang tidak dapat diterima atau perlu dicek dulu.",
    icon: ShieldAlert,
    text: `Halo Kak, demi keamanan dan kepatuhan terhadap aturan, kami tidak menerima narkotika/psikotropika, senjata api dan amunisi, bahan peledak, uang atau kartu palsu, barang palsu yang melanggar merek/hak cipta, materi pornografi ilegal, serta produk dari satwa atau tumbuhan yang dilindungi.

Obat dan suplemen, kosmetik, makanan atau produk hewani, tanaman/biji, serta produk satwa atau tumbuhan tertentu dapat memerlukan izin atau pemeriksaan karantina. Mohon tanyakan nama dan foto produk kepada kami sebelum memesan.

Daftar ini ringkasan umum. Penerimaan barang mengikuti aturan Bea Cukai Jepang dan Indonesia serta ketentuan maskapai. Terima kasih atas pengertiannya.`,
  },
];

export const CATEGORIES: Array<{ id: TemplateCategory; label: string; icon: LucideIcon }> = [
  { id: "all", label: "Semua", icon: MessageCircle },
  { id: "pembayaran", label: "Rekening & DP", icon: Landmark },
  { id: "ongkir", label: "Ongkir & Tarif", icon: ArrowLeftRight },
  { id: "alamat", label: "Alamat & Resi", icon: MapPin },
  { id: "aturan", label: "Aturan & Jadwal", icon: ShieldAlert },
];
