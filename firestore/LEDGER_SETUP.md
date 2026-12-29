# Aturan akses Buku Kas

Aturan Buku Kas kini bagian dari aturan lengkap `firestore.rules`. Panduan pemasangan dan daftar admin (`admins/<UID>`, bukan lagi `ledger_admins`) ada di `RULES_SETUP.md`.

Ringkasnya: admin bisa membaca, membuat, dan mengubah `ledger`, `capitalAdvances`, `metadata/ledger_summary`, dan `ledger_audit`, tetapi tidak bisa menghapus permanen (audit juga tidak bisa diubah). Laporan publik `ledger_reports/<token>` hanya bisa di-`get` satu per satu selama belum dicabut dan belum kedaluwarsa; isinya tidak bisa diperluas, dan pencabutan bersifat permanen.

## Mengaktifkan laporan publik

Pasang `firestore.rules` lebih dulu (lihat `RULES_SETUP.md`), lalu set `VITE_ENABLE_PUBLIC_LEDGER_REPORTS=true` dan build/deploy aplikasi.

Tanpa flag tersebut, halaman laporan tidak membaca Firestore dan tombol pembuatan link tidak aktif. Link lama `?share_ledger=true` / `?share_ledger=1` selalu ditolak.

## Index Firestore untuk filter

Tabel kas selalu mengurutkan `tanggal` menurun. Filter **tipe** dan/atau **kategori** (dengan atau tanpa rentang tanggal) membutuhkan composite index pada koleksi `ledger`. Tanpa index, Firestore menolak query dengan kode `failed-precondition` dan aplikasi menampilkan pesan bahwa index belum dibuat.

| # | Field 1 | Field 2 | Field 3 |
|---|---------|---------|---------|
| 1 | `tipe` ↑ | `tanggal` ↓ | |
| 2 | `kategori` ↑ | `tanggal` ↓ | |
| 3 | `tipe` ↑ | `kategori` ↑ | `tanggal` ↓ |

Definisinya ada di `ledger.indexes.json` (format Firebase CLI). File ini fragmen, **bukan** daftar index lengkap proyek. Pilih salah satu cara:

- **Console (paling aman):** Firebase Console → Firestore → Indexes → Composite → *Create index*, koleksi `ledger`, scope *Collection*, isi field sesuai tabel. Atau buka link yang dicetak di console browser saat filter gagal; link itu langsung mengisi form index yang tepat.
- **CLI:** jalankan `firebase firestore:indexes > firestore.indexes.json` untuk mengambil index produksi yang ada, gabungkan entri dari `ledger.indexes.json`, lalu `firebase deploy --only firestore:indexes`. Jangan deploy fragmen ini sendirian: CLI menawarkan menghapus index yang tidak tercantum di file.

Index butuh beberapa menit untuk dibangun. Statusnya terlihat di halaman Indexes; filter langsung berfungsi setelah status *Enabled*.

## Perilaku data

- Laporan publik membaca satu dokumen `ledger_reports/<48 karakter heksadesimal acak>`. Isinya salinan tanggal, tipe, kategori, keterangan, dan nominal sesuai filter saat dibuat, dengan pilihan kedaluwarsa 1/7/30 hari. Catatan internal, rekening, saldo global, dan riwayat admin tidak disalin.
- Penerima tidak bisa memperluas cakupan dengan mengganti query tanggal/kategori pada URL. Perubahan kas sesudah link dibuat tidak mengubah salinan lama; buat laporan baru untuk versi terbaru.
- Pencabutan bersifat permanen. File Excel/salinan yang sudah diunduh penerima tidak dapat ditarik kembali.
- Pembatalan transaksi menyimpan `voidedAt` dan mengeluarkannya dari saldo. Pemulihan melalui Riwayat mengembalikannya ke saldo. Audit mencatat aktor, waktu, dan data sebelum/sesudah secara atomik. Riwayat baru tersedia sejak fitur ini digunakan; aktivitas lama tidak direkonstruksi.
- Saldo ditampilkan untuk keseluruhan kas. Form dan ekspor mencatat metode pembayaran tanpa kolom rekening.
- Hubungan modal lama dicari melalui `ledgerEntryIdKeluar` / `ledgerEntryIdMasuk` dan dilengkapi saat diperbarui. Modal yatim atau nominal yang sudah tidak cocok ditolak saat pengembalian; tidak dibuatkan pemasukan otomatis. Selaraskan transaksi asal melalui edit setelah memeriksa catatan yang benar.
- Pengembalian sebagian menyimpan `returnedAmount`. Membatalkan pengembalian membuka kembali sisa modal. Modal tidak bisa dibatalkan selama masih ada pengembalian aktif, kecuali seluruh pengembalian itu ikut dipilih dalam satu batch.
- Pembatalan massal maksimal 100 transaksi dan seluruhnya atomik. Pilihan dibersihkan saat filter berubah. Tabel kas membaca 15 dokumen per halaman dari Firestore. Ringkasan global memakai `metadata/ledger_summary`; pencarian teks bebas, ekspor, pembuatan link laporan, dan daftar transaksi dibatalkan di Riwayat membaca data lengkap hanya saat fitur itu digunakan. Grafik dan total filter server-side mengikuti transaksi yang sudah dimuat sampai semua halaman dibuka.
- Jika dokumen ringkasan belum tersedia, angka dari halaman yang sedang dimuat ditandai dan pengguna dapat menjalankan sinkronisasi saldo untuk menghitung ulang seluruh ledger.

## Dompet rupiah dan yen

Kas dibagi dua dompet. Logikanya ada di `src/utils/ledgerWallet.ts` (disalin apa adanya ke `src/helpers/ledgerWallet.ts` di aplikasi HP).

- `jumlah` tetap berarti pengaruh ke total kas dalam rupiah. Transaksi yen menambah field `arahYen`, `jumlahYen`, `nilaiYen` (nilai rupiah saat dicatat), `kurs`, dan `jenis`. Transaksi tanpa `jumlahYen` adalah transaksi rupiah, jadi data lama tidak perlu dimigrasi.
- Dompet rupiah tidak disimpan: nilainya `totalSaldo − yenNilai`. Kedua dompet karena itu selalu berjumlah total kas.
- `metadata/ledger_summary` menyimpan `yenSaldo`, `yenNilai`, `yenTransaksi`, serta `yenMasuk` dan `yenKeluar` (total pemasukan/pengeluaran yen tanpa tukar dan saldo awal). Jika field ini belum ada (ringkasan lama, atau disinkronkan aplikasi versi lama), `ensureYenSummary` melengkapinya dari transaksi yen saja tanpa mengubah total kas.
- Kurs dikunci saat dicatat. Yen masuk memakai kurs yang diisi; yen keluar memakai kurs rata-rata dompet. Kurs hari ini di panel Dompet hanya informasi.
- `jenis: "tukar"` memindahkan uang antar dompet dalam satu dokumen. `jumlah`-nya 0 saat membeli yen, atau sebesar untung/rugi kurs saat menjual yen. `jenis: "saldo_awal"` hanya bisa menjadi transaksi yen pertama. Catat untung bulanan yang belum masuk kas sebelum mengisinya; saldo bank sudah memuat uang itu, jadi mencatatnya belakangan membuatnya terhitung dua kali. Keduanya tidak bisa diedit; batalkan lalu catat ulang.
- Modal belanja dilacak dalam mata uang saat keluar. `capitalAdvances` tetap menyimpan nilai rupiahnya (`jumlah`, `returnedAmount`) dan menambah `jumlahYen`; bagian yen yang sudah kembali dihitung dari perbandingan `returnedAmount` dengan `jumlah`. Catatan modal dari rilis pertama dompet yen belum punya `jumlahYen`; aplikasi melengkapinya dari pengeluaran asalnya saat dibaca.
- Pengembalian modal bisa masuk dompet rupiah atau yen. Yen yang kembali ke dompet yen memakai kurs saat keluar, jadi total kas kembali seperti semula. Bila mata uangnya berbeda, `jumlah` adalah uang yang diterima dan `modalKembali` nilai rupiah modal yang lunas; selisihnya ikut mengubah kas. Jumlah atau dompet modal yen tidak bisa diubah selama masih ada pengembalian aktif.
- Untung bulanan pesanan yen dicatat sebagai yen ke dompet yen, terpisah dari untung pesanan rupiah. Keduanya disimpan dalam satu transaksi Firestore.
- Yen masuk yang sudah dipakai tidak bisa dibatalkan sebelum transaksi yen sesudahnya dibatalkan, supaya dompet tidak minus.
- Tukar yen tanpa selisih tidak muncul di filter Pemasukan/Pengeluaran dan tidak disalin ke laporan publik.
- Web dan aplikasi HP perlu diperbarui bersamaan. Versi lama tetap menghitung total kas dengan benar, tetapi mengubah atau membatalkan transaksi yen dari versi lama membuat saldo dompet meleset sampai Sinkronisasi Saldo ditekan di versi baru; transaksi yang nominalnya diubah dari versi lama harus dibatalkan dan dicatat ulang.

## Verifikasi lokal

`node --test tests/ledger-*.test.mjs` menjalankan modul layanan asli dengan penyimpanan Firestore dalam memori yang memodelkan transaksi, konflik baca, dan retry. Tes ini memeriksa integritas data, bukan enforcement rules Firestore. Pengujian emulator/rules gabungan tetap diperlukan sebelum aktivasi publik.
