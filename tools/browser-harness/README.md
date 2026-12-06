# Browser harness (verification tool, not part of the app)

Bundles the **real** `Dashboard` (and every screen under it) of this project with esbuild, replaces only the outside world with stand-ins, and drives it in
Chromium with Playwright:

| Stand-in | Why |
| --- | --- |
| `mock-supabase.ts` replaces `lib/supabase.ts` | an in-memory database with the same calls the app makes (`adjust_product_stock`, `create_sale`, selects / updates / inserts). Test hooks on `window`: `__db`, `__latency`, `__rpcFail`, `__queryFail`, `__rpcCalls`. It is **not** the real database: RLS, triggers and the real RPC code are not exercised. |
| `framer-motion`, `lucide-react`, `next/dynamic` | stubbed (no animation, icons are plain squares) |

Scripts (run from this folder; each exits non-zero on a failed check):

```bash
export HARNESS_NODE_MODULES=/path/to/node_modules   # must contain esbuild, react@18/19, react-dom (default: /opt/npm-tools/node_modules)
node build.mjs ../.. out-new                         # bundle the project into ./out-new
python3 repro_kosongkan.py out-orig                  # reproduces the old Kosongkan defects (build the OLD tree into out-orig first)
python3 verify_kosongkan.py out-new                  # 18 checks: Kosongkan
python3 verify_print.py out-new                      # 21 checks: payment safety, receipt printing, auto-print, Pengaturan > Printer
python3 verify_catalog.py out-new                    # 81 checks: Kategori, Semua Menu, Persediaan, drawer, dialogs, history, links to Kasir / Overview / notifications
python3 verify_responsive.py out-new                 # 63 checks: 6 viewports (320 to 1440 px), light + dark, overflow, drawer / dialog on screen, tap targets
```

Screenshots are written to `./shots/`. Limits: fonts are the system fallback (Manrope / DM Sans are not loaded offline), React 19 is used if that is what is installed, and no real printer,
real Supabase project, Safari or Firefox is involved.
