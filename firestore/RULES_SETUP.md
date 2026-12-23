# Aturan akses Firestore (database utama)

`firestore.rules` adalah aturan **lengkap** untuk database utama Nihong Jastip. Aturan ini menggantikan aturan lama yang membuka seluruh database:

```
match /{document=**} { allow read, write: if true; }
```

Dengan aturan lama, siapa pun yang tahu project ID (selalu terlihat di JavaScript situs) bisa membaca, mengubah, dan menghapus semua data tanpa login.

## Siapa boleh apa

| Pengguna | Akses |
|---|---|
| Admin: akun Firebase Auth yang punya dokumen `admins/<UID>` berisi `{ active: true }` | Semua data operasional. Buku Kas tidak bisa dihapus permanen (pembatalan = revisi). |
| Akun login yang tidak ada di `admins`, atau `active: false` | Tidak ada akses, selain membaca status admin miliknya sendiri. |
| Tanpa login, lewat link produk `?products=<token>` | Baca link dan satu booking-nya. Hanya bisa mengubah daftar barang (`items`) selama booking masih `Pending`. Barang yang sudah dibeli terkunci. |
| Tanpa login, lewat link alamat `?delivery=<token>` | Baca link dan satu booking. Data pelanggan tidak bisa dibaca. Hanya bisa mengisi field alamat sesuai negara link, satu kali, selama link belum diganti. |
| Tanpa login, lewat laporan kas `?share_ledger=<token>` | Baca satu laporan yang belum dicabut dan belum kedaluwarsa. |

Tanpa login, koleksi tidak bisa dibaca sekaligus (tidak ada list/query). Koleksi yang tidak disebut di aturan ditolak.

Koleksi `ledger_admins` dari fragmen lama `ledger.rules` tidak dipakai lagi. Buku Kas kini memakai daftar `admins` yang sama.

## Keterbatasan yang diketahui

- Tanpa login, satu booking (yang punya link aktif) bisa dibaca **jika ID dokumennya diketahui**. ID itu acak dan hanya terlihat oleh pemegang link, tetapi yang terbaca adalah seluruh dokumen booking. Untuk menutup ini sepenuhnya, halaman publik perlu dipindah ke Cloud Functions.
- Barang yang sudah `checked` dijaga aturan: tidak bisa dihapus, diganti nama, dilepas centangnya, atau ditambahkan lewat link produk. Pengecualiannya, jika ada dua baris yang isinya persis sama, aturan tidak bisa membedakan keduanya.
- Karena batas ekspresi Firestore, satu kali simpan dari link produk dibatasi 40 barang lama diubah atau dihapus, 100 perubahan, dan 100 barang total. Angkanya sama dengan `src/utils/bookingProducts.ts`; ubah keduanya bersamaan.
- Link alamat yang dibuat dari aplikasi mobile, atau sebelum perubahan ini, tidak punya salinan alamat tersimpan. Formnya tetap bisa dipakai, tetapi kosong.

## Langkah pemasangan (urutan penting)

> Jika aturan dipasang **sebelum** daftar admin dibuat, semua admin langsung kehilangan akses ke aplikasi.

1. **Catat UID setiap admin.** Firebase Console → Authentication → Users → kolom *User UID*.
2. **Buat daftar admin.** Firebase Console → Firestore → *Start collection* `admins`. Untuk setiap admin, buat dokumen dengan **Document ID = UID** dan field `active` (boolean) = `true`.
3. **Deploy web lebih dulu.** Halaman alamat versi lama masih membaca data pelanggan, dan aturan ini menolaknya. Pastikan versi web terbaru sudah aktif sebelum lanjut.
4. **Pasang aturan.** Pilih salah satu cara:
   - **Console:** Firestore → Rules, ganti seluruh isi dengan `firestore/firestore.rules`, lalu *Publish*.
   - **CLI:** `firebase deploy --only firestore:rules --project <project-id-produksi>`. File `firebase.json` di repo sudah menunjuk ke `firestore/firestore.rules`.
5. **Cek aplikasi.** Login sebagai admin, buka Pesanan, Booking, Pelanggan, dan Buku Kas. Di jendela private (tanpa login), buka satu link produk dan **simpan satu perubahan**, lalu buka satu link alamat.
6. **Kalau ada yang rusak,** buka Firestore → Rules → tab riwayat versi dan kembalikan versi sebelumnya, lalu laporkan halaman mana yang gagal.

Menonaktifkan admin: ubah `active` menjadi `false` di dokumen `admins/<UID>`. Akses langsung tertutup tanpa perlu menghapus akunnya.

## Menguji aturan secara lokal

```bash
yarn test:rules
```

Perintah ini menjalankan emulator Firestore (butuh Java 21 ke atas) dan tes di `tests/rules/`. Tidak ada data produksi yang disentuh; project-nya `demo-nihong`.

Jika Java default masih versi lama, arahkan `JAVA_HOME` ke JDK 21+ hanya untuk perintah ini, misalnya:

```bash
JAVA_HOME=$(/usr/libexec/java_home -v 21+) yarn test:rules
```
