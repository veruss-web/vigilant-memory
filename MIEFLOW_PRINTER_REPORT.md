# MIEFLOW — Laporan Printer (v0.4.0)

## 1. Audit sistem yang ada (v0.3.0)

| Kemampuan | Ada di v0.3.0? |
| --- | --- |
| Preview struk | Ya, di lembar struk setelah pembayaran (`receipt-sheet.tsx`) |
| Cetak struk | Ya, `printReceipt()`: membuka jendela bersih berisi struk lalu `print()`; bila popup diblokir → `window.print()` (aturan `@media print`) |
| Ukuran kertas 58 / 80 mm | Ya, **tetapi pilihan hilang setiap lembar struk dibuka** (selalu kembali ke 80) |
| Pemilihan printer | Tidak ada di aplikasi (dilakukan dialog cetak browser/OS) |
| Status koneksi printer | Tidak ada |
| Cetak otomatis | Tidak ada |
| Bluetooth / USB / LAN langsung | Tidak ada |
| Pengaturan printer | Tidak ada |

Markup struk hidup di dalam `receipt-sheet.tsx`; CSS tunggal di `receiptCss()`.

## 2. Yang diubah

- **Ukuran kertas diingat per perangkat** (`lib/printer.ts`, `localStorage`, tidak pernah melempar galat; nilai rusak kembali ke bawaan field demi field). Dipakai lembar struk dan Pengaturan.
- **Cetak otomatis** (opsional, bawaan **mati**): begitu pembayaran berhasil, struk dikirim ke dialog cetak lewat **iframe tersembunyi** (bukan popup: setelah proses jaringan tidak ada ketukan yang membuat browser mengizinkan popup). Hanya struk yang baru dibuat yang dicetak otomatis; "Struk terakhir" tidak. Bila browser menolak: pesan "Browser tidak menjalankan cetak otomatis" dan tombol **Cetak struk** tetap ada.
- **Pengaturan › Printer** (tab baru): ukuran kertas, saklar cetak otomatis, **pratinjau** struk uji (markup yang sama dengan yang dicetak: `ReceiptPaper` dipakai bersama), **Cetak struk uji** (jelas berlabel "STRUK UJI CETAK", nomor `TEST-CETAK`, tidak pernah menjadi transaksi), dan daftar jujur 4 jalur koneksi.
- `printReceipt()` (manual) **tidak diubah perilakunya**; hanya dipisah menjadi `buildPrintDocument()` (murni, diuji) + pemanggilnya. `printReceiptInFrame()` baru untuk cetak otomatis dan cetak uji.
- Pesan selalu kalimat yang bisa dipertanggungjawabkan: "Perintah cetak sudah dikirim ke dialog cetak perangkat" (bukan "berhasil dicetak").

## 3. Laporan kemampuan (apa yang dikatakan layar)

| Jalur | Dipakai aplikasi? | Catatan |
| --- | --- | --- |
| Dialog cetak browser | **Ya** | Printer (USB, Bluetooth, Wi-Fi) dipilih di dialog; harus sudah terpasang di sistem perangkat. |
| Bluetooth langsung (Web Bluetooth) | Tidak | Hanya Chrome/Edge (Android, desktop) pada HTTPS; **tidak ada** di Safari/iOS dan Firefox. Layar menyebut "didukung browser, belum dipakai aplikasi" atau "tidak tersedia" sesuai deteksi. |
| USB langsung (WebUSB) | Tidak | Chrome/Edge, HTTPS. Sama. |
| LAN / Wi-Fi langsung | Tidak | Browser tidak boleh membuka soket ke port printer (mis. 9100). |

## 4. Batasan yang tidak bisa diatasi dari halaman web

1. **Status koneksi tidak bisa dibaca.** Web tidak bisa tahu printer mana yang dipilih atau apakah tersambung. Karena itu tidak ada lampu "terhubung" palsu; layar menyatakannya.
2. **Daftar printer tidak bisa dibaca atau dipilih** oleh aplikasi.
3. Aplikasi hanya tahu "perintah cetak diserahkan ke browser", bukan "kertas keluar".
4. **Tidak diimplementasikan**: ESC/POS langsung via Web Bluetooth/WebUSB. Alasan: butuh protokol dan karakteristik GATT khusus per merek, dan **tidak bisa diuji tanpa printer fisik**; mengirimkannya tanpa uji berisiko menghasilkan klaim "tersambung" yang salah. Fallback yang benar adalah dialog cetak browser (sudah ada). Jika toko memakai printer Bluetooth/USB tertentu, langkah berikutnya adalah menulis dan menguji adaptor untuk model itu pada perangkat nyata.

## 5. Yang diuji dan yang belum

Diuji (Chromium, `window.open` dan iframe di-stub, 21 pemeriksaan + 5 unit test): cetak manual 80 mm dan 58 mm menghasilkan `@page{size:…mm auto}` yang benar; pilihan kertas tersimpan; cetak otomatis default mati, saat hidup tepat sekali dan tanpa popup, tidak mengulang pada "Struk terakhir"; penolakan browser ditangani; Pengaturan: pratinjau, saklar, cetak uji, jalur koneksi; `parsePrinterPrefs` terhadap JSON rusak/nilai tak sah, penyimpanan terblokir, `printRoutes` untuk semua kombinasi dukungan, judul struk tidak bisa menyisipkan markup.
**Belum**: printer fisik apa pun; hasil nyata dialog cetak di Safari/iOS dan Firefox; lebar kertas sebenarnya pada printer 58/80 mm (hanya CSS `@page` dan lebar `mm` yang diverifikasi).

## 6. Daftar uji manual di perangkat toko

- [ ] Pasang printer di sistem (USB / Bluetooth / Wi-Fi) dan cetak halaman uji OS.
- [ ] Pengaturan › Printer: pilih 58 atau 80 mm sesuai gulungan → **Cetak struk uji** → di dialog pilih printer toko → cek lebar teks tidak terpotong.
- [ ] Lakukan satu penjualan kecil: Cetak struk manual; cek ukuran.
- [ ] Aktifkan **Cetak otomatis**, ulangi penjualan: dialog cetak harus muncul sekali. Di Safari/iOS bila tidak muncul, gunakan tombol manual (batasan browser).
- [ ] Matikan printer / tutup dialog: aplikasi tidak boleh macet; pesanan tetap tersimpan.
