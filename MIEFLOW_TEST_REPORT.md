# MIEFLOW — Laporan Pengujian (v0.4.0)

## 1. Apa yang BENAR-BENAR dijalankan, dan apa yang tidak

Lingkungan kerja **tidak punya `node_modules` dan tidak punya akses jaringan** (`npm install` tidak mungkin). Akibatnya:

| Perintah yang diminta | Status | Penggantinya |
| --- | --- | --- |
| `npm test` | **Dijalankan** (`node scripts/run-tests.mjs`, TypeScript global): **164 lulus / 0 gagal** (kode asli: 137). | – |
| `npm run typecheck` | **TIDAK dijalankan.** | `tsc --strict` dengan shim tipe minimal untuk react / next / lucide / supabase, hasilnya **dibandingkan dengan kode asli**: tidak ada galat baru selain 2 artefak shim yang identik dengan galat yang sudah ada di kode asli (`Property 'data' does not exist on type '{ error?: any }'` juga muncul di `dashboard.tsx` dan `pos.tsx` asli). Ini pemeriksaan pendekatan, **bukan** pengganti `npm run typecheck`. |
| `npm run lint` | **TIDAK dijalankan.** | Pemindaian impor tak terpakai pada file yang saya ubah/buat (1 ditemukan dan dibuang). |
| `npm run build` | **TIDAK dijalankan** (Next.js tidak terpasang). | Seluruh `Dashboard` + semua layar dibundel dengan esbuild dan dijalankan di Chromium (lihat 3). |

Pengujian peramban memakai `tools/browser-harness/`: **kode aplikasi asli** (komponen, logika, CSS) dengan hanya lingkungan luar yang diganti: Supabase → basis data dalam memori (`adjust_product_stock`, `create_sale`, select/update/insert), `framer-motion` / `lucide-react` / `next/dynamic` → stub. Batasan: RLS, trigger, dan kode RPC sungguhan **tidak** teruji; ikon berupa kotak; animasi tidak ada; font sistem (bukan Manrope/DM Sans); React 19 (proyek memakai 18.2); hanya Chromium.

## 2. Ringkasan angka

| Rangkaian | Pemeriksaan | Hasil |
| --- | --- | --- |
| Unit test (`npm test`) | 164 (27 baru: reservasi 10, katalog 12, printer 5) | 164 lulus |
| `verify_kosongkan.py` | 18 | 18 lulus |
| `verify_print.py` | 21 | 21 lulus |
| `verify_catalog.py` | 81 | 81 lulus |
| `verify_responsive.py` | 63 | 63 lulus |

## 3. Bukti tombol Kosongkan (kode asli vs sekarang)

Skenario yang sama dijalankan pada kode asli (`repro_kosongkan.py`) dan kode baru (`verify_kosongkan.py`):

| Skenario | Kode asli | Kode baru |
| --- | --- | --- |
| Ketukan pertama pada Kosongkan | teks `rgb(229,72,77)` di atas latar `rgb(229,72,77)` → label tak terlihat | label "Yakin kosongkan?" terbaca; satu ketukan saja tidak menghapus apa pun |
| Ketukan kedua | keranjang kosong, stok kembali 40/60 | sama (benar) |
| Tambah ditolak database, lalu Kosongkan | stok **41** (seharusnya 40) | stok **40** |
| Pengembalian stok ditolak server | baris muncul lagi, pesan server mentah | baris muncul lagi **dengan penjelasan**; tanpa pesan sukses; ulangi setelah koneksi pulih → kosong, stok 40 |
| Satu produk · lima produk dengan kuantitas berbeda (makanan + minuman) | – | kosong; stok identik dengan sebelum menambah |
| Kosongkan saat reservasi masih berjalan (database lambat) | – | kosong; stok konsisten |
| Pindah ke Overview lalu kembali ke Kasir, lalu Kosongkan | – | stok tetap kembali (ledger tidak hilang) |
| Tambah produk baru setelah dikosongkan | – | bisa langsung; stok benar |
| Pesan sukses | – | hanya setelah stok terkonfirmasi |
| Pesanan dibayar | – | 1 order + itemnya tercipta; stok tetap terpesan (38), tidak dikembalikan; transaksi lama identik (dibandingkan JSON); tombol Kosongkan hilang karena keranjang kosong |

Tangkapan: `docs/evidence-v4/kosongkan-sebelum.png` dan `kosongkan-sesudah.png`.

## 4. Pemetaan ke daftar pengujian di prompt (Bagian 9)

**Kategori**: tambah ✔ · ubah ✔ · hapus kosong ✔ · hapus yang punya menu: pindahkan ke kategori lain ✔ (menu berpindah, tidak ada yang terhapus), jadikan tanpa kategori ✔, batal dengan Escape ✔ · lihat semua ✔ · cari ✔ · jumlah menu per kategori ✔ · "Lihat menu" ✔.
**Menu**: lihat semua (12) ✔ · filter kategori ✔ · filter status (habis/menipis/nonaktif/tersedia) ✔ · pencarian ✔ · urut (harga, stok) ✔ · detail (isi diperiksa) ✔ · edit (membuka form produk yang ada, batal kembali ke Kategori) ✔ · saklar ketersediaan dari daftar dan dari detail ✔ · menu yang ada di pesanan Kasir tidak bisa dinonaktifkan ✔ · isi modal → margin muncul di detail dan tabel ✔ · modal di atas harga jual meminta konfirmasi ✔ · konteks (pencarian + filter) tetap saat pindah tab ✔ · Reset ✔ · keadaan kosong + jalan keluar ✔ · tombol-tombol kartu angka ✔ · panah kiri/kanan antar tab ✔.
**Persediaan**: angka ringkasan sesuai data ✔ · daftar perhatian ✔ · +1 tersimpan dan tercatat di `stock_movements` ✔ · baris tidak melompat ✔ · "−" nonaktif di 0 ✔ · +10 ✔ · Sesuaikan: kurangi melebihi stok ditolak, pratinjau sebelum→sesudah, konfirmasi kedua ✔ · Atur ke (angka sama ditolak, naik langsung tersimpan) ✔ · hanya angka bulat positif yang bisa diketik ✔ · **stok diubah di tempat lain: penulisan ditolak, layar diperbarui, pengguna diberi tahu** ✔ · riwayat: label, filter, muncul seketika setelah penyesuaian, kegagalan muat ditampilkan ✔.
**POS**: tambah ✔ · Kosongkan (bagian 3) ✔ · stok hasil edit di Kategori = stok yang dipesan Kasir ✔ · pembayaran + transaksi lama aman ✔. *Membatalkan pesanan*: di aplikasi ini satu-satunya jalur pembatalan keranjang adalah Kosongkan / "−" (tercakup); pembatalan pesanan pelanggan tidak diubah dan tidak diuji ulang.
**Printer & notifikasi**: bagian 5 laporan printer. Notifikasi: peringatan stok ada; klik → "Kelola stok" → Persediaan terfilter pada menu itu ✔; pintasan Overview ✔; tab, filter, dan halaman tetap setelah mampir ke form produk dan meninggalkan halaman ✔.
**Responsivitas**: bagian 6.

## 5. Printer (ringkas; rinci di laporan printer)

Dengan `window.open` dan iframe di-stub: cetak manual 80 mm dan 58 mm (ukuran halaman `@page` benar) ✔ · ukuran kertas diingat di perangkat ✔ · cetak otomatis default **mati** ✔, saat hidup mencetak tepat **sekali**, tanpa popup ✔, struk yang dibuka lewat "Struk terakhir" **tidak** dicetak lagi ✔ · browser menolak cetak otomatis → pesan gagal + tombol manual tetap ada ✔ · Pengaturan › Printer: pratinjau 80/58, saklar tersimpan, cetak uji lewat frame tersembunyi, kata-kata tidak mengklaim kertas keluar, 4 jalur koneksi, hanya satu yang "Dipakai aplikasi" ✔. **Tidak diuji pada printer fisik.**

## 6. Responsivitas

6 lebar (320, 360, 390, 820, 1100, 1440 px), terang dan gelap (mode gelap sungguhan: kunci tema `mieflow-theme` diisi, kelas `dark` dipastikan aktif), tiga tab, drawer, dan dialog: **tidak ada scroll horizontal**, drawer dan dialog berada di dalam layar, tombol footer terjangkau, tidak ada galat halaman, semua kontrol ≥ 30×30 px (saklar 44×26 dengan area sentuh 44 px). Bottom bar HP tidak menutupi konten: konten terbawah tiap tab berhenti 50 px di atas bar (diuji pada 390×844 dan 360×640, 6 pemeriksaan); drawer dan dialog berada di atas bar.

## 7. Cacat yang ditemukan oleh pengujian saya sendiri (dan sudah diperbaiki sebelum diserahkan)

1. Kolom **Margin menumpuk** ("Rp 9.000" tertimpa "60%"): class `pos` yang saya pakai bentrok dengan `.pos` global (21 aturan di `globals.css`). Sekalian ditemukan `.danger` (akan membuat tombol merah di dialog merah-di-atas-merah, penyakit yang sama dengan Kosongkan) dan `.empty`. Semua diganti `cg-*`.
2. Tab Kategori di HP **melebar keluar layar** (kolom grid implisit mengikuti teks `nowrap`).
3. Footer drawer **meluber di 320 px** (tiga tombol); tiga tab meluber 4 px di 320 px.
4. Tautan "Lihat menu" 24 px dan saklar 22 px terlalu kecil → 32 px dan 44×26 + area sentuh.
5. **Header ganda** (judul Dashboard + judul halaman saya) → digabung; "Tambah" menjadi kontekstual.
6. Ringkasan + header memakan hampir satu layar HP → dipadatkan menjadi dua baris.
7. Emoji thumbnail tidak di tengah di baris Persediaan (aturan `display:block` mengenai span thumbnail).
8. Angka stok tampil ganda di baris Persediaan → stepper hanya − / +.
9. Persentase "stok aman" Inventory lama sempat hilang → ditambahkan.
10. Uji mode gelap saya semula **tidak valid** (aplikasi membaca tema dari penyimpanan, bukan dari preferensi browser) → helper diperbaiki dan seluruh rangkaian responsif diulang.
11. Beberapa ekspektasi tes saya sendiri salah (stok 5 = batas, dihitung "aman"; urutan nama; spasi non-pecah pada "Rp"); kode benar, tes dikoreksi.

## 8. Belum teruji / risiko tersisa

- Supabase asli (RLS, trigger, RPC sungguhan, realtime), printer fisik, Safari/iOS, Firefox, Android sungguhan, font asli, ikon asli, animasi.
- Perilaku `iframe.print()` berbeda antar browser (Safari iOS kerap membutuhkan gestur pengguna): jika gagal, aplikasi menampilkan pesan dan tombol cetak manual.
- `typecheck`, `lint`, `build` penuh belum dijalankan (lihat 1).

## 9. Menjalankan ulang

```bash
npm test                                   # unit
cd tools/browser-harness                   # lihat README di sana (butuh esbuild, react, playwright + chromium)
node build.mjs ../.. out-new && python3 verify_kosongkan.py out-new   # dst.
```
