# MIEFLOW — Changelog v0.4.0

Ringkasan perubahan (laporan lengkap: [`MIEFLOW_UPGRADE_REPORT.md`](MIEFLOW_UPGRADE_REPORT.md)). Tidak ada migrasi database.

## Diperbaiki
- **Kosongkan (Kasir)**: label tombol tidak terlihat setelah ketukan pertama (class global `.danger` dengan `!important` menimpa warna → merah di atas merah). Class diganti `ks-clear` / `is-armed` (`app/kasir-menu.css`, `components/pos/ticket.tsx`).
- **Stok bertambah sendiri** (40 → 41) bila penambahan ditolak database lalu pesanan dikosongkan, atau item dikurangi dengan "−": pengembalian kini dibatasi pada stok yang benar-benar dikonfirmasi database (`lib/reservation.ts` → `StockLedger`, dipakai `pos.tsx`; ledger hidup di `Dashboard` sehingga pindah halaman tidak menghilangkannya).
- Kosongkan sekarang mengosongkan juga catatan, uang diterima, dan pelanggan; pesan sukses hanya setelah stok terkonfirmasi; bila pengembalian stok gagal, baris ditampilkan lagi dengan penjelasan; tombol nonaktif saat pembayaran berjalan.
- Menu yang sedang ada di pesanan Kasir tidak bisa dinonaktifkan (RPC `adjust_product_stock` hanya menerima produk aktif, sehingga stoknya tidak bisa dikembalikan). Berlaku dari Kategori dan dari form produk.

## Ditambahkan
- **Kategori sebagai pusat katalog** (`components/catalog/`, `lib/catalog.ts`, `app/catalog.css`): tab **Kategori**, **Semua Menu**, **Persediaan**; ringkasan nyata; pencarian dan filter yang bertahan antar tab/halaman; detail menu (drawer / bottom sheet) dengan harga, modal, margin, stok, saklar ketersediaan, edit, hapus; **riwayat stok** per menu; dialog **Sesuaikan stok** (Tambah / Kurangi / Atur ke, alasan, catatan, pratinjau sebelum → sesudah, konfirmasi pengurangan); **hapus kategori yang punya menu** dengan pilihan pindahkan / tanpa kategori; modal harga (kolom `products.cost` yang sudah ada) untuk menghitung margin.
- **Pengaturan › Printer** (`components/screens/printer-settings.tsx`, `lib/printer.ts`, `app/printer.css`): ukuran kertas yang diingat, cetak otomatis (opsional, bawaan mati), pratinjau + cetak uji, laporan jujur kemampuan browser. `components/pos/receipt-paper.tsx` dipakai bersama oleh lembar struk dan pratinjau.
- Notifikasi stok → tombol **Kelola stok**; pintasan Overview → Persediaan; tombol **Tambah** di header kini kontekstual ("Tambah kategori" / "Tambah menu").
- `tools/browser-harness/` (alat verifikasi, bukan bagian aplikasi), `docs/evidence-v4/`, 27 unit test baru.

## Diubah
- **Inventory tidak lagi menjadi halaman**: dihapus dari `Page`, `nav`, grup *Katalog*, menu "Lainnya"; `categories.tsx` dan `inventory.tsx` dihapus setelah semua fungsinya dipindahkan. Notifikasi stok berlabel Kategori (baris lama berhalaman `Inventory` tetap dikenali).
- Alasan penyesuaian stok manual kini `manual adjustment: <alasan> - <catatan>` (awalan lama dipertahankan).
- Ukuran kertas struk tidak lagi kembali ke 80 mm setiap struk dibuka.
- `printReceipt()` dipecah menjadi `buildPrintDocument()` (murni) + pemanggil; perilaku cetak manual sama.
- Dokumentasi (`README`, `docs/ARCHITECTURE|DATABASE|DEPLOYMENT|OPERATIONS`) disesuaikan; versi 0.4.0.

## Tidak diubah (sengaja)
Skema database, RLS, RPC, trigger, form Tambah/Ubah Produk (selain teks petunjuk dan penjaga di atas), alur pembayaran, Pesanan Pelanggan, navigasi selain penghapusan Inventory.

## Diketahui / belum
Form produk masih menulis stok tanpa baris riwayat; CSS lama `.ct-*` / `.iv-*` masih ada di `globals.css` (tidak terpakai); Bluetooth/USB langsung tidak diimplementasikan; `typecheck`/`lint`/`build` belum dijalankan di lingkungan pengerjaan (lihat laporan pengujian).
