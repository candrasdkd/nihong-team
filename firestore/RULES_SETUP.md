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
| Tanpa login, lewat link produk `?products=<token>` | Baca link dan satu booking-nya. Hanya bisa mengubah daftar barang (`items`) selama booking masih `Pending`. |
| Tanpa login, lewat link alamat `?delivery=<token>` | Baca link, satu booking, dan satu pelanggan. Hanya bisa mengisi field alamat sesuai negara link, satu kali. |
| Tanpa login, lewat laporan kas `?share_ledger=<token>` | Baca satu laporan yang belum dicabut dan belum kedaluwarsa. |

Tanpa login, koleksi tidak bisa dibaca sekaligus (tidak ada list/query). Koleksi yang tidak disebut di aturan ditolak.

Koleksi `ledger_admins` dari fragmen lama `ledger.rules` tidak dipakai lagi. Buku Kas kini memakai daftar `admins` yang sama.

## Keterbatasan yang diketahui

- Tanpa login, satu booking (yang punya link aktif) atau satu pelanggan bisa dibaca **jika ID dokumennya diketahui**. ID itu acak dan hanya terlihat oleh pemegang link, tetapi yang terbaca adalah seluruh dokumen. Untuk menutup ini sepenuhnya, halaman publik perlu dipindah ke Cloud Functions.
- Aturan tidak bisa memeriksa isi daftar barang satu per satu. Jadi larangan mengubah barang yang sudah `checked` tetap hanya dijaga oleh aplikasi. Yang dijamin aturan: dari link produk hanya `items` yang bisa berubah, bukan harga, status, atau field lain.

## Langkah pemasangan (urutan penting)

> Jika aturan dipasang **sebelum** daftar admin dibuat, semua admin langsung kehilangan akses ke aplikasi.

1. **Catat UID setiap admin.** Firebase Console → Authentication → Users → kolom *User UID*.
2. **Buat daftar admin.** Firebase Console → Firestore → *Start collection* `admins`. Untuk setiap admin, buat dokumen dengan **Document ID = UID** dan field `active` (boolean) = `true`.
3. **Pasang aturan.** Pilih salah satu cara:
   - **Console:** Firestore → Rules, ganti seluruh isi dengan `firestore/firestore.rules`, lalu *Publish*.
   - **CLI:** `firebase deploy --only firestore:rules --project <project-id-produksi>`. File `firebase.json` di repo sudah menunjuk ke `firestore/firestore.rules`.
4. **Cek aplikasi.** Login sebagai admin, buka Pesanan, Booking, Pelanggan, dan Buku Kas. Buka juga satu link produk dan satu link alamat di jendela private (tanpa login).
5. **Kalau ada yang rusak,** buka Firestore → Rules → tab riwayat versi dan kembalikan versi sebelumnya, lalu laporkan halaman mana yang gagal.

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

## Proyek NihongStore

Pesanan katalog NihongStore memakai project Firebase **terpisah**, dengan aturannya sendiri. Aturan itu tidak tercakup di sini dan perlu diperiksa tersendiri.
