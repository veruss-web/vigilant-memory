# Operations & Release Checklist

Use this checklist before presenting Mie-kelar to a client or promoting a release to production.

## Code quality

- [ ] `npm install` completes without fatal errors.
- [ ] `npm run verify` passes (typecheck, lint, tests, build) and CI is green.
- [ ] No real `.env` secrets are committed.
- [ ] Historical fix notes are not used as the primary deployment instructions.

## POS workflow

- [ ] Products load correctly.
- [ ] POS search returns the expected products.
- [ ] Cart quantity changes correctly.
- [ ] Totals/subtotals are correct.
- [ ] Payment methods match the current product requirement: Cash, E-Wallet, ATM.
- [ ] Checkout creates the expected transaction.
- [ ] Transaction number opens the correct transaction/history record.
- [ ] Successful payment produces the expected notification/toast behavior.
- [ ] Receipt contains the required transaction and item information.

## Master data

- [ ] Products CRUD
- [ ] Categories CRUD
- [ ] Customers CRUD
- [ ] Stock adjustment (Kategori › Persediaan: ±1, +10, Sesuaikan with preview, reduction confirmation)
- [ ] Stock adjustment on two devices at once: the second one shows “stok sudah berubah di perangkat lain” and refreshes the number instead of overwriting
- [ ] Deleting a category / customer / product updates every screen immediately (no stale label until reload)
- [ ] Product image upload

## Reporting

- [ ] Dashboard totals are calculated from database records.
- [ ] Analytics filters operate correctly.
- [ ] Transaction history search/filter/pagination work as intended.

## Responsive QA

Test at least one small phone, one tablet, and one desktop viewport.

Check:

- [ ] Sidebar/navigation: phone bottom bar + Lainnya, tablet rail + overlay, desktop full/collapsed (remembered), tooltips on the rail
- [ ] Kasir > Pesanan Pelanggan: list, filters, search, detail, "Proses di kasir", realtime badge ("Baru masuk")
- [ ] Product photos fill every card edge to edge (Kasir, Produk, Overview, Kategori)
- [ ] Global search
- [ ] POS catalog and checkout
- [ ] Product forms
- [ ] Kategori forms (category modal, menu drawer, stock dialog, category delete dialog)
- [ ] Kosongkan: first tap shows a readable red "Yakin kosongkan?", second tap empties the order, stock returns once, success line appears
- [ ] Pengaturan › Printer: paper size, automatic printing, test print
- [ ] Transaction history
- [ ] Tables/cards
- [ ] Dialogs and dropdowns
- [ ] Receipt/print layout

## Security QA

- [ ] RLS is enabled for tenant-owned tables.
- [ ] User A cannot read User B's business records.
- [ ] User A cannot modify User B's records.
- [ ] Storage access follows the intended ownership model.
- [ ] Production credentials are stored only in environment configuration.

## Client handover

Provide the client with:

- production URL
- admin/test account procedure
- Supabase project ownership/access arrangement
- backup/migration procedure
- short user guide
- known limitations, if any
