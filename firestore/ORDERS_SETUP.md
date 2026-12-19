# Index Firestore untuk daftar Pesanan

Halaman Pesanan memfilter `status` lalu mengurutkan menurut tanggal, profit, tagihan, atau nama pelanggan, naik maupun turun (`getOrdersPage` dan `fetchOrders` di `src/services/ordersFirebase.ts`). Gabungan filter `status` dengan urutan membutuhkan composite index pada koleksi `orders`. Tanpa index, Firestore menolak query dengan kode `failed-precondition` dan halaman menampilkan "Pesanan gagal dimuat".

| # | Field 1 | Field 2 |
|---|---------|---------|
| 1–2 | `status` ↑ | `tanggal` ↓ / ↑ |
| 3–4 | `status` ↑ | `totalKeuntungan` ↓ / ↑ |
| 5–6 | `status` ↑ | `totalPembayaran` ↓ / ↑ |
| 7–8 | `status` ↑ | `namaPelanggan` ↓ / ↑ |

Rentang tanggal memakai index `status` + `tanggal` yang sama. Filter mata uang dan rentang tanggal pada urutan selain tanggal disaring di aplikasi, jadi tidak butuh index tambahan. Query tanpa filter status memakai index satu-field bawaan.

Definisinya ada di `orders.indexes.json` (format Firebase CLI). Daftar ini **diturunkan dari query di kode**, bukan diekspor dari proyek produksi; cocokkan dengan halaman Indexes di Firebase Console dan buat yang belum ada.

File ini fragmen, **bukan** daftar index lengkap proyek. Cara memasangnya sama dengan `ledger.indexes.json` (lihat `LEDGER_SETUP.md`): buat lewat Console, atau gabungkan ke hasil `firebase firestore:indexes` sebelum `firebase deploy --only firestore:indexes`. Jangan deploy fragmen ini sendirian: CLI menawarkan menghapus index yang tidak tercantum di file.
