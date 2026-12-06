# MIEFLOW — Laporan Upgrade (v0.4.0)

Dasar pekerjaan: `mieflow_sidebar_bawah.zip` (v0.3.0). Proyek **dilanjutkan, bukan dibangun ulang**. Tidak ada migrasi database, tidak ada data yang dihapus, RLS tidak disentuh.
Laporan lain: [`MIEFLOW_TEST_REPORT.md`](MIEFLOW_TEST_REPORT.md) · [`MIEFLOW_PRINTER_REPORT.md`](MIEFLOW_PRINTER_REPORT.md) · [`MIEFLOW_CHANGELOG.md`](MIEFLOW_CHANGELOG.md). Bukti visual: `docs/evidence-v4/`.

## 1. Ringkasan jujur

| Bagian | Status |
| --- | --- |
| 1. Tombol **Kosongkan** | **Selesai dan terbukti** di browser (Chromium) pada kode nyata dengan Supabase tiruan. Tiga cacat ditemukan dan diperbaiki (lihat 3). Belum diuji pada Supabase Anda sendiri. |
| 2. Redesign halaman **Kategori** | **Selesai**: 3 tampilan (Kategori · Semua Menu · Persediaan), ringkasan nyata, detail menu, desain responsif HP / tablet / desktop, mode gelap. |
| 3. **Inventory → Kategori** | **Selesai**: item Inventory hilang dari navigasi; semua fungsi stok dipindahkan (tabel di 5). |
| 4–5. Printer & notifikasi | Printer: **diaudit, diperbaiki sebagian, diuji dengan stub; tidak diuji pada printer fisik; Bluetooth/USB langsung TIDAK diimplementasikan** (alasan di laporan printer). Notifikasi stok: terhubung ke Persediaan. |
| 6. Database | **Tanpa perubahan** (alasan di 8). |
| 7. Tambah Produk | Tidak didesain ulang; dua perubahan kecil (teks petunjuk, penjaga menu nonaktif). |
| 9. Pengujian | Unit test **164/164** lulus (sebelumnya 137). 183 pemeriksaan browser lulus. **`npm run typecheck`, `lint`, dan `build` TIDAK dijalankan** (tidak ada `node_modules` dan jaringan di lingkungan kerja); gantinya typecheck `tsc --strict` dengan shim tipe, hasil dibandingkan dengan kode asli. |

**Sebelum rilis, jalankan di mesin Anda:** `npm ci && npm run typecheck && npm run lint && npm test && npm run build`, lalu uji manual daftar di `docs/OPERATIONS.md` terhadap Supabase asli (terutama Kosongkan dan Persediaan).

## 2. Hasil audit (Fase 1)

- **Halaman Kategori asli**: `components/screens/categories.tsx` (130 baris): kartu kategori + cari + tambah/ubah/hapus. Tabel `categories` hanya punya `name` dan `color`.
- **Halaman Inventory asli**: `components/screens/inventory.tsx` (158 baris): KPI, donut kesehatan stok, daftar "Perlu perhatian", filter status/kategori/urutan, stepper ±1, +10, hapus produk; penulisan stok dengan *compare-and-swap* + baris `stock_movements`.
- **Sistem stok**: `products.stock` adalah satu-satunya sumber. Kasir memesan stok saat item masuk keranjang lewat RPC `adjust_product_stock` (mencatat `cart reservation` / `cart release`); `create_sale` tidak lagi mengurangi stok (sudah dipesan). Tidak ada kolom satuan; ada kolom `cost` (default 0) yang tidak dipakai UI.
- **RPC / trigger / RLS**: `adjust_product_stock` (SECURITY DEFINER, mengunci baris, hanya produk **aktif**, tidak boleh negatif), `create_sale`, trigger penjaga, RLS per `owner_id` pada semua tabel. Tidak ada yang perlu diubah.
- **Navigasi**: `lib/nav-mode.ts` + `lib/navigation.ts` + `sidebar.tsx` + `mobile-nav.tsx`; `Inventory` ada di grup *Katalog* dan menu "Lainnya" HP.
- **Tombol Kosongkan**: `components/pos/ticket.tsx` (UI, konfirmasi dua ketukan) dan `clearOrder` di `components/screens/pos.tsx`.

## 3. Bug Kosongkan: akar masalah dan perbaikan

Direproduksi di Chromium pada **kode asli** (`tools/browser-harness/repro_kosongkan.py`), bukan ditebak:

| # | Cacat (kode asli) | Bukti terukur | Perbaikan |
| - | --- | --- | --- |
| 1 | Ketukan pertama membuat tombol menjadi kapsul merah **tanpa teks**. Tombol memakai class global `.danger` yang di `globals.css` berisi `color: var(--danger) !important`; aturan itu mengalahkan `.ks-tool.danger.armed { color:#fff }` → merah di atas merah. Kasir tidak tahu harus mengetuk lagi; setelah 3 detik tombol kembali normal, "pesanan tidak terhapus". | warna teks `rgb(229,72,77)` = warna latar `rgb(229,72,77)` (`docs/evidence-v4/kosongkan-sebelum.png` vs `kosongkan-sesudah.png`) | Class diganti `ks-clear` / `is-armed` + aturan di `app/kasir-menu.css` memakai token `.ks-page`. Tidak ada class global yang bisa menjangkaunya. |
| 2 | Penambahan yang **ditolak** database lalu "Kosongkan" → stok yang tidak pernah diambil ikut dikembalikan. | stok awal 40 menjadi **41** | `StockLedger` (`lib/reservation.ts`) mencatat hanya yang dikonfirmasi database; pengembalian dibatasi ke catatan itu saat benar-benar dijalankan (setelah semua panggilan sebelumnya untuk produk itu selesai). Berlaku juga untuk tombol "−" per baris. Ledger hidup di `Dashboard` (seperti keranjang) sehingga pindah halaman tidak menghilangkannya. |
| 3 | Jika pengembalian stok ditolak server, baris kembali ke keranjang dengan pesan generik dari server. | 1 baris muncul kembali, banner "Koneksi putus", tanpa penjelasan akibatnya | Pesan jelas: berapa menu yang belum terhapus, nama menunya, kenapa ditampilkan lagi, apa yang harus dilakukan. Pesan sukses **hanya** muncul setelah stok terkonfirmasi. |

Perilaku sesudah perbaikan: item, kuantitas, subtotal/total/jumlah item, catatan, uang diterima, dan pelanggan terpilih dikosongkan seketika; stok dikembalikan **sekali**; pesanan baru bisa langsung diisi; tombol nonaktif saat pembayaran berjalan; pesanan yang sudah dibayar dan riwayat transaksi tidak tersentuh. Penjaga tambahan: menu yang sedang ada di pesanan tidak bisa dinonaktifkan (RPC hanya menerima produk aktif, sehingga stoknya tidak bisa lagi dikembalikan).

## 4. Halaman Kategori

Satu header saja: judul, deskripsi, dan tombol utama milik `Dashboard`; tombol **Tambah** kini kontekstual ("Tambah kategori" di tab Kategori, "Tambah menu" di tab lain). Di dalam halaman: baris ringkas + 5 kartu angka (dari data nyata, bisa diketuk sebagai pintasan) + tab + satu pencarian dan satu set filter yang **tetap** saat berpindah tab, saat membuka form produk, dan saat meninggalkan halaman (state `catalogView` di `Dashboard`).

- **Kategori**: kartu per kategori (jumlah menu, aktif, stok, nilai stok, perlu perhatian, bar kesehatan stok, contoh menu), "Tanpa kategori" bila ada, kartu "Kategori baru", cari, urut (Terbanyak / A–Z / Terbaru), "Lihat menu" melompat ke Semua Menu yang sudah terfilter.
- **Semua Menu**: tabel (lebar) atau kartu (sempit) dengan foto, nama, kategori, harga jual, modal, margin, stok + satuan, status stok, saklar tersedia, edit, detail; filter kategori/status, urut (nama, stok, harga, margin, terbaru), 40 baris per halaman.
- **Persediaan**: kesehatan stok (+ % aman), total stok, nilai persediaan (harga jual) dan nilai modal (hanya menu yang punya modal), "Perlu perhatian", daftar stok semua menu dengan ±1, +10, Sesuaikan, Riwayat.
- **Detail menu** (drawer di desktop, bottom sheet di HP): identitas, foto, harga, modal (bisa diisi di sini), margin, stok, nilai stok, saklar ketersediaan, Sesuaikan stok, Edit menu (memakai form produk yang sudah ada), Hapus, dan tab **Riwayat stok** dari `stock_movements` (filter Semua / Penyesuaian / Kasir, loading, kosong, gagal-muat dengan tombol muat ulang).
- **Dialog Sesuaikan stok**: Tambah / Kurangi / Atur ke, alasan, catatan, pratinjau "sebelum → sesudah", angka negatif tidak mungkin, pengurangan butuh konfirmasi kedua yang mengulang perubahannya.
- **Hapus kategori**: tanpa menu → konfirmasi biasa; berisi menu → dialog khusus: pindahkan menu ke kategori lain atau jadikan tanpa kategori. Menu tidak pernah ikut terhapus.
- Desain: satu skala tipografi (11/12/13/14/16/22/24), radius 10/12/16, garis halus, bayangan hanya pada drawer/dialog, satu warna aksen + tiga warna status. Semua class berawalan `cg-`.

## 5. Inventory → Kategori (pemetaan fungsi)

| # | Fungsi di spesifikasi | Inventory lama | Sekarang |
| - | --- | --- | --- |
| 1 | Melihat semua stok menu | daftar | Persediaan › Stok semua menu |
| 2 | Menambah stok | +1, +10 | +1, +10, Sesuaikan › Tambah |
| 3 | Mengurangi stok | −1 | −1, Sesuaikan › Kurangi (konfirmasi kedua) |
| 4 | Penyesuaian stok | tidak ada | Sesuaikan › Atur ke (baru) |
| 5 | Stok minimum | `LOW_STOCK = 5` | sama (satu definisi di `lib/inventory.ts`) |
| 6–7 | Peringatan menipis / habis | strip "Perlu perhatian", lencana | sama + kartu angka + lencana tab + notifikasi |
| 8–9 | Riwayat & informasi perubahan | **tidak ada** di UI (hanya ditulis) | tab Riwayat stok di detail menu, alasan dalam bahasa Indonesia |
| 10 | Nilai persediaan | Nilai stok × harga jual | sama + nilai modal bila ada |
| 11 | Satuan stok | "unit" | "unit" (DB tidak punya kolom satuan) |
| 12 | Sinkron dengan pesanan & transaksi | `products.stock` | sama: kolom yang sama, *compare-and-swap* dipertahankan |
| – | Cari, filter status, filter kategori, urut | ya | ya (satu pencarian bersama) |
| – | Urutan baris tidak melompat saat stok berubah | `useFrozenIds` | `useFrozenOrder` (+ tombol "Perbarui urutan"). Beda kecil: strip "Perlu perhatian" bersifat *live*, menu yang sudah aman langsung keluar dari strip. |
| – | Hapus produk dari baris | ya | di detail menu (dengan konfirmasi yang sudah ada) |
| – | Tambah produk | tombol | tombol "Tambah menu" |

Alasan penyesuaian kini ditulis `manual adjustment: <alasan> - <catatan>` (awalan lama dipertahankan agar pembaca lama tetap mengenalnya).

## 6. Hubungan dengan POS

Kategori dan Kasir memakai kolom `products.stock` yang sama. Diuji: stok diubah di Persediaan → Kasir memesan dari angka itu; stok berubah dari perangkat/kasir lain → penulisan manual ditolak, angka diperbarui, pengguna diberi tahu; Kosongkan, "−", pembayaran, pindah halaman: stok tetap konsisten (lihat laporan pengujian).

## 7. Printer dan notifikasi

Ringkas (detail di `MIEFLOW_PRINTER_REPORT.md`): struk dan cetak browser dipertahankan; ukuran kertas 58/80 kini diingat per perangkat; cetak otomatis opsional; halaman **Pengaturan › Printer** dengan pratinjau, cetak uji, dan laporan jujur kemampuan browser. Tidak ada klaim koneksi printer.
Notifikasi stok menipis/habis (sudah ada, diturunkan dari stok nyata sehingga tidak berulang/ganda) kini berlabel Kategori dan punya tombol **Kelola stok** yang membuka Persediaan untuk menu itu; Overview "Stok perlu perhatian" juga membuka Persediaan. Saya sengaja **tidak** menambah notifikasi tersimpan untuk setiap penyesuaian manual: itu akan menggandakan peringatan turunan yang sudah ada.

## 8. Database

Tidak ada migrasi. Yang dipakai ulang: `products.stock`, `products.cost` (ada, default 0), `products.is_active`, `categories`, `stock_movements`, RPC `adjust_product_stock`. Penulisan stok manual tetap *compare-and-swap* + satu baris log (alternatif: RPC baru yang atomik; tidak dipilih agar tidak ada langkah SQL manual dan tidak ada sistem stok kedua). Konsekuensi yang diketahui: jika penulisan log gagal sedangkan stok sudah tersimpan, pengguna diberi tahu "riwayat gagal ditulis" (perilaku lama hanya `console.warn`).

## 9. Tambah Produk

Tidak didesain ulang. Perubahan: teks petunjuk stok ("gunakan Kategori › Persediaan"), dan penjaga: menyimpan produk yang sedang ada di pesanan Kasir sebagai nonaktif ditolak dengan alasan (alasannya sama seperti di 3).

## 10. File

**Diperiksa penuh**: dokumentasi, navigasi, `dashboard.tsx`, `pos.tsx`, `ticket.tsx`, `side-tabs.tsx`, `lib/pos.ts`, `lib/types.ts`, `lib/inventory.ts`, `lib/receipt.ts`, `receipt-sheet.tsx`, `settings.tsx`, `categories.tsx`, `inventory.tsx`, `modal.tsx`, `category-modal.tsx`, `overview.tsx`, `schema.sql`, migrasi `003`, token CSS. **Tidak dibaca baris-per-baris**: `globals.css` (334 KB, hanya bagian yang relevan), layar Orders/Customers/Analytics, `login.tsx`, `customer-orders*`.

**Diubah (22)**: `README.md`, `package.json` (0.4.0), `app/kasir-menu.css`, `app/layout.tsx`, `components/dashboard/dashboard.tsx`, `components/pos/receipt-sheet.tsx`, `components/pos/ticket.tsx`, `components/screens/{overview,pos,product-form,settings}.tsx`, `docs/{ARCHITECTURE,DATABASE,DEPLOYMENT,OPERATIONS}.md`, `lib/{nav-mode,navigation,receipt,types}.ts`, `scripts/run-tests.mjs`, `tests/nav-mode.test.mjs`, `CHANGELOG.md`.
**Dibuat**: `components/catalog/` (11 file), `components/pos/receipt-paper.tsx`, `components/screens/printer-settings.tsx`, `lib/{catalog,reservation,printer}.ts`, `app/{catalog,printer}.css`, `tests/{catalog,reservation,printer}.test.mjs`, `tools/browser-harness/`, `docs/evidence-v4/`, empat laporan ini.
**Dihapus**: `components/screens/categories.tsx`, `components/screens/inventory.tsx` (setelah dipastikan tidak ada impor tersisa dan seluruh fungsinya dipindahkan).

## 11. Masalah yang belum selesai / batasan

1. **Belum diuji pada Supabase asli, printer fisik, Safari, Firefox, atau font asli** (Manrope/DM Sans tidak termuat offline; ikon dan animasi di-stub). Kecocokan lebar teks dengan font asli perlu dicek mata.
2. Akar masalah Kosongkan terukur di harness; saya tidak bisa memastikan apakah di produksi Anda yang terjadi cacat 1 saja atau juga 2/3. Ketiganya sudah ditutup.
3. **Form Tambah/Ubah Produk masih menulis `stock` langsung tanpa baris riwayat** (perilaku lama, tidak diubah sesuai instruksi). Perubahan stok dari form itu tidak muncul di Riwayat stok. Rekomendasi: arahkan penyesuaian stok ke Persediaan sepenuhnya.
4. Riwayat stok mencampur `cart reservation` / `cart release` karena begitulah sistem mencatat penjualan; filter membantu. Tabel tidak menyimpan saldo setelah perubahan, jadi kolom itu tidak ditampilkan.
5. Kategori tidak punya deskripsi/ikon di database; hanya nama dan warna (diatur lewat modal yang sudah ada).
6. Margin dan nilai modal hanya untuk menu yang modalnya diisi (di detail menu). Satuan stok tetap "unit".
7. CSS lama `.ct-*` / `.iv-*` masih ada di `globals.css` (tidak terpakai). Tidak dihapus karena aturan urutan `globals.css` dan file tema turunannya; tidak berbahaya. `compareBy`/`Sort` di `lib/inventory.ts` kini hanya dipakai tes. Teks pemasaran di `login.tsx` ("Inventory lebih mudah dipantau") tidak diubah.
8. Konfirmasi dua ketukan pada Kosongkan dipertahankan dari desain asli (sekarang terbaca jelas).
9. Peringatan keamanan Next.js 13.5.1 yang sudah tercatat di dokumentasi lama tidak termasuk lingkup ini.

## 12. Kriteria kelulusan

| # | Kriteria | Status |
| - | --- | --- |
| 1 | Kosongkan menghapus semua item aktif | ✔ terbukti di harness (18 pemeriksaan); belum di Supabase asli |
| 2 | Kategori premium, modern, rapi | ✔ diverifikasi visual di Chromium (HP/tablet/desktop/gelap); penilaian desain tetap subjektif |
| 3 | Semua kategori dan menu terlihat dari Kategori | ✔ |
| 4 | Semua fitur Inventory ada di Kategori | ✔ (tabel 5) |
| 5 | Inventory hilang dari navigasi | ✔ (sidebar, grup, "Lainnya", tes navigasi) |
| 6 | Sistem stok lama tetap bekerja & terhubung POS | ✔ |
| 7 | Tambah Produk tidak diubah besar | ✔ |
| 8 | Printer & notifikasi diperiksa dan diuji sesuai kemampuan perangkat | ◐ diaudit, dibenahi, diuji dengan stub; **tidak** pada printer fisik; Bluetooth/USB langsung tidak diimplementasikan |
| 9 | Tidak ada data lama terhapus/rusak | ✔ tanpa migrasi; transaksi lama terbukti tidak berubah di harness |
| 10 | Build dan pengujian dijalankan, dilaporkan jujur | ◐ unit test 164/164 dan 183 pemeriksaan browser dijalankan; **typecheck penuh, lint, build Next.js tidak dijalankan** |
