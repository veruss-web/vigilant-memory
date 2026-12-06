# MIEFLOW V3 — Laporan Engineering

Versi 0.2.0 → 0.3.0. Dokumen ini mencatat apa yang diubah, bagaimana diverifikasi, angka sebelum dan sesudah, regresi yang ditemukan selama pengerjaan, dan **apa yang belum bisa dibuktikan**.
Bukti visual ada di [`docs/v3-evidence/`](v3-evidence/).

## 1. Ringkasan

| Area | Hasil |
|---|---|
| Pesanan Pelanggan di Kasir | Selesai: panel dua-tab di kolom kanan (desktop), drawer (tablet), sheet (HP); daftar, filter, pencarian, detail, "Proses di kasir", badge dan penanda "Baru masuk" |
| Navigasi | Selesai: bottom bar + "Lainnya" (HP), rail + overlay (tablet), sidebar bergrup yang bisa diciutkan (desktop) |
| Foto produk full-bleed | Selesai di semua kartu produk (Kasir, Produk, Overview, Inventory); foto mengisi 100% bingkai (diukur 1,00; thumbnail Inventory 0,95–0,97 hanya karena border 1 px pada bingkai) |
| Performa interaksi data besar | Perbaikan besar (ketukan Kasir 7,0 s → 0,25 s pada CPU 4x lebih lambat) |
| Frame scroll / "60 FPS" | **Tidak dapat dibuktikan di sini** dan tidak membaik secara terukur (lihat 5.3) |
| Logika bisnis, DB, RLS, pembayaran, stok | **Tidak diubah** (file kritis byte-identik, lihat 3) |

## 2. Lingkungan dan metode (jujur tentang batasnya)

Sandbox tidak punya akses internet: `npm install`, `next build`, ESLint, dan Lighthouse **tidak bisa dijalankan**. Yang tersedia dan dipakai:

- **Unit test** bawaan proyek (`node scripts/run-tests.mjs`).
- **Typecheck parsial**: `tsc --strict` dengan shim tipe minimal (React, Next, Lucide tidak terpasang). Hasil dibandingkan dengan proyek asli yang diperiksa dengan shim yang sama: 31 error shim di kedua sisi, **0 error baru**.
- **Harness render nyata di Chromium** (Playwright): komponen `Dashboard` asli dibundel dengan esbuild, dengan Supabase, ikon, dan framer-motion di-stub dan data mock deterministik. CSS yang dimuat adalah urutan `app/layout.tsx` yang sebenarnya. Keterbatasan: font DM Sans/Manrope tidak dimuat (font cadangan), ikon berupa placeholder, Supabase adalah mock (bukan server nyata), rendering software tanpa GPU.
- **Pengukuran performa** di Chromium headless dengan `Emulation.setCPUThrottlingRate` (4x dan 1x), pada data yang sama untuk versi asli dan baru. Angkanya **relatif**, bukan FPS perangkat.
- Harness TIDAK disertakan di ZIP (bergantung pada path sandbox).

## 3. Perlindungan proyek (aturan mutlak)

Byte-identik dengan 0.2.0: `app/globals.css` (15.435 baris), `app/dark-theme.generated.css`, `supabase/schema.sql`, migrasi 001–004 (termasuk `create_sale` dan `adjust_product_stock`), `lib/pos.ts` (hitungan keranjang/kembalian), `lib/payments.ts`, `lib/auth.ts`, `lib/supabase.ts`, `lib/inventory.ts`, `lib/analytics.ts`, `lib/overview.ts`, layar Inventory dan Kategori, dan `components/auth/login.tsx`.
Tidak ada perubahan skema, RLS, perhitungan harga/diskon/pajak/stok, validasi checkout, atau autentikasi. Satu-satunya file SQL baru (`005_realtime_customers.sql`) opsional, idempoten, dan hanya menambah `customers` ke publikasi realtime; tidak mengubah data atau kebijakan.
Backup/checkpoint: ZIP asli yang Anda unggah tetap sebagai baseline (tidak ada repo Git di dalamnya).

## 4. Yang dibangun

### 4.1 Pesanan Pelanggan (Kasir)
Tidak ada tabel pesanan pelanggan terpisah di sistem ini. Pesanan pelanggan adalah (a) target di catatan pelanggan ("Mie Level 3 10") yang dilacak terhadap penjualan selesai, dan (b) baris `orders` dengan status asli `pending` atau `cancelled`. Panel ini memakai keduanya; tidak ada tabel atau status baru.

- Status: Baru / Diproses / Selesai (turunan progres penjualan), Menunggu konfirmasi (`pending`), Dibatalkan (`cancelled`, 14 hari terakhir). "Siap diambil" **tidak ditampilkan** karena tidak ada di skema (`orders.status` hanya `pending/completed/cancelled`).
- Kartu: nomor (nomor order asli; untuk target dipakai kode turunan `PL-XXXX` dari ID pelanggan karena target tidak punya nomor di database), nama, waktu, ringkasan menu, jumlah item, total (target = estimasi harga menu saat ini, ditandai "est."), status pesanan, status pembayaran, bar progres.
- Detail: identitas pelanggan, rincian menu (qty, harga satuan, terjual/dipesan, subtotal), diskon (order DB), total, metode pembayaran (order DB), catatan, transaksi terkait. **Pajak tidak ditampilkan**: sistem tidak menyimpan pajak.
- Tindakan: hanya yang didukung backend. "Proses di kasir" untuk target; "Pakai pelanggan ini" untuk pelanggan di daftar kasir. Order `pending/cancelled` hanya bisa dilihat (tidak ada RPC untuk mengubah statusnya; membuatnya berarti mengubah logika transaksi, yang dilarang).
- Realtime: order/order_items sudah realtime di kode lama; pelanggan ditambahkan ke channel katalog yang sama (satu langganan per tabel, dibersihkan saat unmount) dan disegarkan saat tab kembali aktif, sehingga bekerja juga tanpa migrasi 005.
- Keselamatan: tidak boleh mencampur dua pelanggan di satu keranjang; menu stok 0 atau tidak ada di katalog tidak bisa dimuat (alasan ditampilkan); memuat bersifat sekali per keranjang; setelah memuat panel **tidak** otomatis pindah ke keranjang karena ketukan ganda akan menekan Bayar (E-Wallet/ATM tidak butuh input) — ini cacat rancangan awal saya sendiri yang ditemukan sebelum pengujian.

### 4.2 Navigasi
`data-nav` pada `<main class="shell">` (`lib/nav-mode.ts`) adalah satu-satunya sumber kebenaran: `bottom` (≤767), `rail`/`overlay` (768–1024), `full`/`rail` (≥1025). Geometri diganti lewat variabel `--mie-sidebar-width` yang sudah dibaca aturan lama, dan `app/shell.css` satu atribut lebih spesifik daripada aturan `!important` lama, sehingga `globals.css` tidak disentuh. Semua halaman lama tetap terjangkau (diuji).

### 4.3 Foto full-bleed
Akar masalah: Kasir memakai `object-fit: contain` (celah berwarna), sedangkan Produk dan Overview memakai `cover` tetapi `<img>` setinggi 1,16–2,06x bingkai (bingkai hanya punya `aspect-ratio`, `height: 100%` tidak ter-resolve), sehingga foto terpotong dari atas. Kini `position:absolute; inset:0; object-fit:cover` di semua bingkai. Konsekuensi yang disengaja: foto yang sangat tinggi atau sangat lebar terpotong simetris di tengah (ini kompromi yang melekat pada full-bleed; sebelumnya Kasir menampilkan foto utuh dengan celah).

### 4.4 Lain-lain
Pengaturan bertab; katalog Produk berpaginasi (24/halaman); status Riwayat Transaksi jujur; urutan notifikasi benar; avatar akun; emoji kategori; `aria-label`.

## 5. Hasil pengukuran

### 5.1 Data uji
Mock stres: 300 menu, 400 pelanggan (target pesanan), 1.042 order, 3.022 item. Versi asli dan baru: data, browser, viewport 1440x900 sama.

### 5.2 Interaksi (median; Chromium headless, rendering software)

| Metrik | Asli, CPU 4x | Baru, CPU 4x | Asli, 1x | Baru, 1x |
|---|---:|---:|---:|---:|
| Render awal (data besar) | 15.095 ms | 1.988 ms | 1.877 ms | 385 ms |
| Ketukan menu di Kasir → frame berikut | 7.020 ms | 253 ms | 957 ms | 65 ms |
| Ketukan menu di Kasir (p95) | 7.826 ms | 346 ms | 1.047 ms | 115 ms |
| Ketik di pencarian transaksi (per ketukan) | 1.760 ms | 116 ms | 216 ms | 21 ms |
| Membuka layar Pelanggan | tidak andal* | tidak andal* | 3.812 ms | 224 ms |
| Mikro-benchmark `isCustomerOrderComplete` x400 (Node) | — | — | 394 ms | 4,8 ms |

\* Pada run 4x, waktu buka halaman (55–130 ms untuk semua halaman, di versi asli maupun baru) tidak konsisten dengan run 1x dan saya tidak memahami penyebabnya; kemungkinannya halaman yang dimuat lazy dirender setelah dua frame yang saya ukur. Karena itu hanya run 1x yang dipakai untuk baris ini.
Penyebab terbesar versi lama: `pendingKasirCustomers` dihitung ulang pada **setiap perubahan stok** (yaitu tiap ketukan "+") dengan pemindaian bersarang pelanggan x order x item, ditambah ~30 RegExp baru per pemanggilan `normalizeProductName`.

### 5.3 Scroll / frame pacing (hasil negatif yang dilaporkan apa adanya)
Grid Kasir 300 menu, scroll terprogram 3 detik, CPU 4x: asli 142–153 frame, baru 136–140 frame (median frame 15,5–16,1 ms vs 16,0–17,4 ms); tanpa throttle p95 20,8 ms vs 23,2 ms. Selisih kecil, tetapi arahnya sedikit lebih buruk: foto `cover` mengisi lebih banyak piksel untuk di-raster. `content-visibility` dicoba pada kartu dan **dihapus** karena tidak menunjukkan manfaat (138 vs 140 frame). **Target 60 FPS stabil pada perangkat nyata tidak dapat dinyatakan tercapai**: tidak ada GPU/perangkat fisik di sandbox, dan pengukuran di atas hanya relatif.

### 5.4 Kebocoran
40 putaran (8 halaman, panel dibuka/ditutup, sidebar diciutkan/dibuka; 320+ perpindahan halaman): node DOM 693 → 693, listener 237 → 237, handler realtime 5 → 5 (satu per tabel). Heap +1 MB setelah GC (dalam batas cache lazy-chunk).

## 6. Hasil pengujian

| Suite | Hasil |
|---|---|
| Unit test proyek | **137/137** (104 lama + 33 baru: ekuivalensi `customers` vs implementasi lama pada 5.000 frasa acak dan 12 toko acak, model pesanan pelanggan, mode navigasi, pencarian transaksi, urutan notifikasi) |
| Typecheck parsial | 0 error baru |
| Audit render, 12 viewport (320x568 … 2560x1440) x 9 halaman | 108/108 tanpa overflow horizontal, tanpa error konsol |
| Panel + semua halaman di 16 lebar (termasuk 700, 900, 1100, 1279 di antara breakpoint) | 208 pemeriksaan, 0 masalah (overflow, panel/detail di dalam layar, bar aksi terlihat, target sentuh ≥32 px) |
| Fungsional end-to-end (Chromium, mock) | **28/28**: hitungan/filter/pencarian dibandingkan dengan oracle independen; detail cocok dengan DB; muat ke keranjang; stok berkurang tepat sebesar qty; ketukan ganda → satu reservasi dan **tidak ada penjualan**; checkout mengirim pelanggan, metode, dan item persis; stok tidak dikurangi dua kali; progres kartu berubah setelah penjualan; pelanggan baru muncul sekali (dua event), badge, dibersihkan saat panel ditinggalkan; aturan pemblokiran |
| Navigasi | **29/29**: HP, tablet, desktop, accordion, persistensi, resize langsung, Escape, backdrop, tooltip keyboard, localStorage diblokir |
| Mode gelap | diperiksa visual pada panel, detail, HP, sheet; hanya token tema yang dipakai |

## 7. Regresi dan kesalahan yang ditemukan selama pengerjaan (dan diperbaiki)

1. **Ketukan ganda bisa menekan Bayar** (rancangan awal pindah otomatis ke keranjang) → panel tetap di tempat, tombol berubah menjadi "Lihat keranjang"; diuji.
2. Kelas global `.open` (`height: 38px !important`) bocor ke sidebar overlay tablet → kelas dihapus, mode lewat `data-nav`; dicatat di arsitektur.
3. Variabel `idx` ter-*shadow* oleh parameter `map` di layar Pelanggan (akan mengirim nomor urut sebagai indeks) → diganti nama sebelum dijalankan.
4. `navBadges` dipakai sebelum `freshOrderKeys` didefinisikan (TDZ) → dipindah.
5. Label tab terpotong di 390 px → label pendek dengan nama aksesibel tetap lengkap.
6. Tooltip rail menempel setelah klik → hanya untuk mouse hover dan fokus keyboard.
7. `content-visibility` tidak terbukti bermanfaat → dihapus.
8. Dua kegagalan uji ternyata data/ekspektasi tes yang salah (target "ambil jam 5" memang terbaca sebagai target oleh `parseCustomerTargets`; teks `uppercase` pada `innerText`), bukan bug aplikasi; tes diperbaiki, perilaku aplikasi tidak diubah.

## 8. Belum terselesaikan / tidak dapat diverifikasi di sini

- `next build`, ESLint, dan `npm run verify` penuh: **belum dijalankan** (tanpa jaringan). Jalankan di mesin Anda sebelum rilis. Perubahan sengaja memakai pola yang sudah ada di proyek (client component, impor `@/`, tidak ada dependensi baru).
- Lighthouse, LCP/INP/CLS terukur, dan profiling React Profiler/Performance pada **perangkat fisik**: belum ada. Angka di 5.x adalah proksi lokal.
- Supabase nyata: seluruh uji memakai mock. Perilaku RLS pada kueri `customers` yang baru ditambahkan ke refresh (`owner_id = uid`, sama seperti kueri awal) perlu dicoba sekali pada proyek Anda.
- Migrasi 005 belum diterapkan pada database mana pun.
- Font asli tidak dimuat di harness; metrik lebar teks bisa sedikit berbeda.
- `images.unoptimized` dan `<img>` tanpa width/height tidak diubah (bingkai punya rasio tetap sehingga tidak ada layout shift pada kartu; layar lain tidak diaudit CLS).
- Next 13.5.1 masih tertinggal; peningkatan versi di luar lingkup dan berisiko.

## 9. Catatan yang berpotensi memengaruhi integrasi

- Markup `Sidebar` berubah (grup, `data-page`, tombol collapse); pengujian eksternal yang menarget struktur lama perlu disesuaikan. Hamburger tidak lagi dipakai di HP.
- Di HP sidebar tidak dirender; `Keluar` kini juga tampil di sidebar desktop (sebelumnya disembunyikan CSS).
- Kunci `localStorage` baru: `mieflow:nav` (`collapsed`/`expanded`).
- Foto di Kasir kini dipotong (cover) alih-alih ditampilkan utuh.
- `POS` menerima prop baru (`orders`, `ordersLoading`, `freshKeys`, `onOrdersSeen`); `Customer` mendapat `created_at?` opsional.
- Refresh katalog kini juga membaca `customers` (satu kueri tambahan saat fokus kembali); kegagalannya tidak menggagalkan refresh produk/kategori.
- `docs/ARCHITECTURE.md` memuat urutan CSS baru dan jebakan baru.

## 10. Daftar file

Baru (16): `app/media.css`, `app/orders-panel.css`, `app/shell.css`, `components/dashboard/mobile-nav.tsx`, `components/pos/customer-orders-panel.tsx`, `components/pos/side-tabs.tsx`, `lib/customer-orders.ts`, `lib/nav-mode.ts`, `lib/notification-order.ts`, `lib/orders-search.ts`, `supabase/migrations/005_realtime_customers.sql`, `tests/customer-orders.test.mjs`, `tests/customers-index.test.mjs`, `tests/nav-mode.test.mjs`, `tests/notification-order.test.mjs`, `tests/orders-search.test.mjs` (+ `docs/V3-REPORT.md`, `docs/v3-evidence/*`).

Diubah (22): `README.md`, `app/kasir-menu.css`, `app/layout.tsx`, `components/dashboard/dashboard.tsx`, `components/dashboard/global-search.tsx`, `components/dashboard/sidebar.tsx`, `components/pos/ticket.tsx`, `components/screens/customers.tsx`, `components/screens/orders.tsx`, `components/screens/overview.tsx`, `components/screens/pos.tsx`, `components/screens/products.tsx`, `components/screens/settings.tsx`, `components/shared/customer-menu-field.tsx`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/OPERATIONS.md`, `lib/customers.ts`, `lib/types.ts`, `package.json`, `scripts/run-tests.mjs`, `supabase/README.md` (+ `CHANGELOG.md`).

Total: +1.970 / −116 baris (termasuk file baru, tes, dan dokumentasi).

## 11. Cara memverifikasi di mesin Anda

```bash
npm install
npm run verify          # test + typecheck + build (gerbang rilis proyek)
npm run dev             # lalu uji manual: Kasir > Pesanan Pelanggan, HP/tablet/desktop
# opsional, Supabase nyata: jalankan supabase/migrations/005_realtime_customers.sql
```
Uji manual yang paling bernilai di perangkat nyata: scroll grid Kasir di HP kelas menengah (Chrome DevTools > Performance > frame timing), ketukan ganda pada "Proses di kasir", dan pesanan pelanggan baru dari perangkat kedua.
