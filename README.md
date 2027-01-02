# 📦 Nihong Jastip — Workspace & Management Dashboard

Aplikasi workspace dan dashboard operasional terpadu untuk tim **Nihong Jastip** (Jasa Titip Jepang - Indonesia). Dirancang untuk mempercepat alur kerja dari monitoring pesanan, pembukuan kas, jadwal handcarry, pencarian jastiper, hingga portal mandiri untuk pelanggan.

---

## 🚀 Fitur Utama

### 1. 📊 Dashboard & Monitoring Finansial
- Ringkasan statistik performa bulanan, omzet, dan total beban kargo jastip.
- Monitoring status pesanan aktif dan pelacakan pembayaran.
- Grafik analitik transaksi dan kurs Yen real-time.

### 2. 📝 Manajemen Pesanan
- Status pembayaran dipilih di form pesanan: *Belum Membayar*, *DP Terbayar*, atau *Selesai*. Nominal DP dan pelunasan tidak dicatat; *Selesai* berarti lunas di invoice dan ringkasan trip.
- Kalkulator fee jastip otomatis (rate dasar, markup, estimasi berat kg).
- Generator Invoice resmi siap cetak (PDF & Gambar) dan template tagihan WhatsApp sekali klik.

### 3. 📅 Jadwal Handcarry & Booking
- Manajemen jadwal keberangkatan jastiper rute **Indonesia ⇄ Jepang**.
- Batas maksimal kapasitas bagasi (*slot kg*) dan pemantauan sisa muatan kargo.
- Sistem auto-close otomatis untuk jadwal yang telah kadaluarsa.
- Cetak label stiker pengiriman massal format A4 dua kolom untuk efisiensi packing.

### 4. 🔗 Portal Publik Pelanggan (Tanpa Login)
Aplikasi menyediakan portal mandiri yang dapat diakses langsung oleh pelanggan via link unik terenkripsi (*token 48-karakter*) tanpa memerlukan login:

- **Daftar & Revisi Produk Booking (`/?products=<token>`)**:
  - Pelanggan dapat mengecek daftar barang titipan mereka secara transparan.
  - Menampilkan progres belanja real-time (*Sudah Dibelanjakan* vs *Menunggu Belanja*).
  - Menampilkan tanggal keberangkatan jadwal dengan nama bulan lengkap bahasa Indonesia (contoh: `25 September 2026`).
  - Pelanggan dapat menambah atau mengoreksi nama barang yang **belum dibelanjakan**.
  - Barang yang sudah dibeli (*status checked*) otomatis terkunci untuk menjaga akurasi operasional.
- **Form Alamat Pengiriman Domestik (`/?delivery=<token>`)**:
  - Pengisian alamat kirim mandiri untuk rute domestik Indonesia maupun Jepang (Romaji, Kanji, Kode Pos, dan pilihan jam pengantaran Yamato).
  - Tautan sekali pakai (*single-use*) dengan perlindungan penulisan ulang.
- **Laporan Kas Bersama (`/?share_ledger=<token>`)**:
  - Salinan laporan dengan cakupan tetap, token acak 48 karakter, kedaluwarsa, dan pencabutan akses.
  - Perlu aktivasi setelah aturan akses Firestore dipasang; lihat [panduan Buku Kas](firestore/LEDGER_SETUP.md). Link publik lama tidak lagi berlaku.

### 5. 💰 Pembukuan Kas (Ledger)
- Pencatatan arus kas operasional (pemasukan & pengeluaran).
- Saldo kas keseluruhan dan ekspor lengkap sesuai filter.
- Modal belanja dengan pengembalian sebagian serta sinkronisasi transaksi asal.
- Pembatalan dan pemulihan transaksi dengan riwayat sebelum/sesudah.
- Sinkronisasi saldo yang memeriksa perubahan bersamaan dan tanggal kalender lokal.

---

## 📁 Struktur Folder

```text
/
├─ public/               # Asset statis dan file manifest PWA
├─ src/
│  ├─ assets/            # Gambar dan logo resmi Nihong
│  ├─ components/        # Komponen UI, satu folder per domain
│  │  ├─ Order/          # Form pesanan, kalkulator harga, invoice, WhatsApp
│  │  ├─ PreOrder/       # Booking, pindah ke pesanan, share produk
│  │  ├─ Schedule/ Ledger/ Capital/ Customer/ Jastiper/ ...
│  │  ├─ layout/         # Kerangka aplikasi (Sidebar, BottomTabBar, prompt PWA)
│  │  └─ ui/             # Komponen primitif (Button, Modal, Toast, dll.)
│  ├─ context/           # AuthContext & SettingsContext
│  ├─ hooks/             # Custom React hooks (realtime listeners & queries)
│  ├─ pages/             # Halaman rute aplikasi
│  │  ├─ DashboardPage.tsx
│  │  ├─ OrdersPage.tsx
│  │  ├─ PreOrdersPage.tsx
│  │  ├─ SchedulesPage.tsx
│  │  ├─ SharedBookingProductsPage.tsx   # Portal publik produk booking
│  │  ├─ SharedDeliveryAddressPage.tsx   # Portal publik alamat pengiriman
│  │  └─ SharedLedgerPage.tsx            # Laporan kas bersama
│  ├─ services/          # Layanan interaksi Firebase Firestore
│  ├─ utils/             # Helper format tanggal, kalkulasi mata uang, validasi
│  ├─ types.ts           # Definisi TypeScript global
│  ├─ App.tsx            # Pendeteksi link publik; aplikasi admin dimuat terpisah
│  ├─ AdminApp.tsx       # Rute aplikasi admin (wajib login)
│  └─ main.tsx           # Entry point aplikasi
├─ tests/                # Test suite otomatis (Node test runner)
├─ tailwind.config.js    # Konfigurasi token warna & desain Nihong
└─ vite.config.ts        # Konfigurasi bundler Vite & PWA
```

---

## 🔧 Teknologi Utama

- **Framework**: React 18 + TypeScript + Vite
- **Styling**: TailwindCSS (Custom tokens `brand.navy`, `brand.orange`, `surface.base`)
- **Animasi**: Framer Motion
- **Database & Auth**: Firebase Firestore & Firebase Authentication
- **Ikon**: Lucide React
- **Ekspor & Cetak**: html-to-image, jsPDF, XLSX

---

## 📦 Instalasi & Menjalankan Lokal

Pastikan Node.js (v18+) dan Yarn telah terinstal:

```bash
# Clone repository
git clone https://github.com/candrasdkd/nihong-team.git
cd nihong-team

# Install dependencies
yarn install

# Jalankan server development
yarn dev
```

---

## 🧪 Pengujian (Testing) & Build

Jalankan rangkaian tes otomatis dan verifikasi tipe data:

```bash
# Menjalankan seluruh test suite unit & integrasi
node --test tests/*.mjs

# Aturan akses Firestore di emulator (butuh Java 21+)
yarn test:rules

# Build production & pemeriksaan tipe TypeScript
yarn build
```

---

## 🚀 Panduan Konfigurasi Deployment

Aplikasi siap dideploy ke platform modern seperti **Vercel**, **Cloudflare**, atau **Firebase Hosting**.

Untuk memastikan link share publik (`/?products=...`, `/?delivery=...`) selalu menggunakan domain produksi resmi meskipun di-generate dari mesin lokal, konfigurasikan environment variable berikut:

```bash
VITE_PUBLIC_APP_URL=https://nihong-jastip.example.com
```

*Catatan: Jika variabel ini kosong, sistem secara otomatis memakai `window.location.origin` yang aktif.*

---

## 📜 Lisensi

Hak Cipta © 2025-2026 **NihongTeam**. Seluruh hak cipta dilindungi.
