'use client';

/** PESANAN PELANGGAN: every customer order the cashier can act on, inside Kasir (no page change).
 *  The list comes from lib/customer-orders.ts (real database data only). Cards are memoized and the list is paged, so a realtime
 *  change re-renders one card and a long list never puts hundreds of nodes on a phone. */
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ClipboardList, Phone, Search, ShoppingBag, StickyNote, X } from 'lucide-react';
import type { ChangeEvent, ReactNode } from 'react';
import { money } from '@/lib/format';
import { paymentLabel } from '@/lib/payments';
import {
  CUSTOMER_ORDER_FILTERS,
  CUSTOMER_ORDER_STATUS_LABEL,
  PAYMENT_STATE_LABEL,
  countCustomerOrders,
  filterCustomerOrders,
  formatOrderTime,
  planAddRemaining,
} from '@/lib/customer-orders';
import type { CustomerOrderEntry, CustomerOrderFilter } from '@/lib/customer-orders';

const PAGE = 20;

export type CustomerOrdersPanelProps = {
  entries: CustomerOrderEntry[];
  loading: boolean;
  /** Keys that arrived since the cashier last looked. */
  freshKeys: ReadonlySet<string>;
  /** Keys already put on the ticket (until the ticket is emptied), so a double tap cannot add them twice. */
  loadedKeys: ReadonlySet<string>;
  /** The customer can be picked on the ticket (it is in the ticket's customer list). */
  canPick: (customerId: string | null) => boolean;
  /** Stock still sellable for a product id (corrected for calls in flight). */
  stockOf: (productId: string) => number;
  /** A sale or a stock call is running: loading an order now would race with it. */
  busy: boolean;
  /** Empty string when the order may be loaded onto the ticket now; otherwise the reason (e.g. another customer's order is on the ticket). */
  blockReason: (entry: CustomerOrderEntry) => string;
  /** The panel is on screen (side column, or the drawer is open). Hiding it counts as "seen". */
  visible: boolean;
  tabs: ReactNode;
  onProcess: (entry: CustomerOrderEntry) => void;
  onPickCustomer: (entry: CustomerOrderEntry) => void;
  /** The customer currently chosen on the ticket. */
  activeCustomerId: string;
  /** Go to the ticket. Loading an order deliberately does NOT jump there: a double tap would land on the pay button. */
  onShowCart: () => void;
  onSeen: (keys: string[]) => void;
  onClose?: () => void;
};

/* ---------- one card ---------- */

type CardProps = { entry: CustomerOrderEntry; fresh: boolean; onOpen: (key: string) => void };

function OrderCardView({ entry: e, fresh, onOpen }: CardProps) {
  const summary = e.lines.slice(0, 2).map((l) => `${l.name} ×${l.qty}`).join(' · ');
  const more = e.lines.length - 2;
  const pct = e.itemCount ? Math.round((Math.min(e.doneCount, e.itemCount) / e.itemCount) * 100) : 0;
  return (
    <li className="ks-oc-li">
      <button type="button" className={`ks-oc ${fresh ? 'fresh' : ''}`} data-status={e.status} onClick={() => onOpen(e.key)} aria-label={`${e.customerName}, ${e.code}, ${CUSTOMER_ORDER_STATUS_LABEL[e.status]}`}>
        <span className="ks-oc-top">
          <span className="ks-pill" data-status={e.status}><i aria-hidden="true" />{CUSTOMER_ORDER_STATUS_LABEL[e.status]}</span>
          {fresh && <span className="ks-new">Baru masuk</span>}
          <time className="ks-oc-time" dateTime={e.createdAt || undefined}>{formatOrderTime(e.createdAt)}</time>
        </span>
        <span className="ks-oc-name"><b>{e.customerName}</b><small>{e.code}</small></span>
        <span className="ks-oc-items">{summary || 'Tanpa rincian menu'}{more > 0 ? ` · +${more} menu` : ''}</span>
        {e.kind === 'target' && (
          <span className="ks-bar" role="img" aria-label={`${e.doneCount} dari ${e.itemCount} porsi sudah terjual`}>
            <i style={{ width: `${pct}%` }} />
          </span>
        )}
        <span className="ks-oc-foot">
          <span className="ks-oc-qty">{e.kind === 'target' ? `${e.doneCount}/${e.itemCount} porsi` : `${e.itemCount} item`}</span>
          <strong>{e.total > 0 ? money(e.total) : '—'}{e.totalIsEstimate && e.total > 0 && <small> est.</small>}</strong>
          <span className={`ks-pay-chip ${e.payment}`}>{PAYMENT_STATE_LABEL[e.payment]}</span>
        </span>
      </button>
    </li>
  );
}
const OrderCard = memo(OrderCardView);

/* ---------- detail ---------- */

function Detail({
  entry: e, fresh, loaded, pickable, picked, stockOf, busy, blocked, onBack, onProcess, onPickCustomer, onShowCart,
}: {
  entry: CustomerOrderEntry; fresh: boolean; loaded: boolean; pickable: boolean; picked: boolean; stockOf: (id: string) => number; busy: boolean; blocked: string;
  onBack: () => void; onProcess: (e: CustomerOrderEntry) => void; onPickCustomer: (e: CustomerOrderEntry) => void; onShowCart: () => void;
}) {
  const plan = useMemo(() => planAddRemaining(e, stockOf), [e, stockOf]);
  const canProcess = e.kind === 'target' && e.remainingCount > 0;
  const addable = plan.adds.reduce((a, x) => a + x.qty, 0);
  const why = blocked
    ? blocked
      : busy
      ? 'Menunggu penyimpanan stok selesai…'
      : addable === 0
        ? plan.short.some((s) => s.reason === 'no-product') && plan.short.every((s) => s.reason === 'no-product') ? 'Menu pesanan ini belum ada di katalog.' : 'Stok menu pesanan ini sedang habis.'
        : '';
  return (
    <>
      <header className="ks-od-head">
        <button type="button" className="ks-od-back" onClick={onBack} aria-label="Kembali ke daftar pesanan pelanggan"><ArrowLeft size={18} /></button>
        <div className="ks-od-title">
          <h2>{e.customerName}</h2>
          <p><span>{e.code}</span><i aria-hidden="true">·</i><time dateTime={e.createdAt || undefined}>{formatOrderTime(e.createdAt)}</time></p>
        </div>
        <span className="ks-pill" data-status={e.status}><i aria-hidden="true" />{CUSTOMER_ORDER_STATUS_LABEL[e.status]}</span>
      </header>

      <div className="ks-od-body">
        {fresh && <p className="ks-od-new">Pesanan baru masuk</p>}
        {(e.phone || e.email) && (
          <p className="ks-od-contact">{e.phone && <span><Phone size={14} />{e.phone}</span>}{e.email && <span>{e.email}</span>}</p>
        )}

        <h3 className="ks-od-h">Rincian pesanan</h3>
        <ul className="ks-od-lines">
          {e.lines.map((l, i) => (
            <li key={`${l.name}-${i}`}>
              <div>
                <b>{l.name}</b>
                <small>
                  {l.qty} × {l.unitPrice === null ? 'harga belum ada' : money(l.unitPrice)}
                  {e.kind === 'target' && <> · <span className={l.remaining === 0 ? 'ok' : ''}>{l.fulfilled}/{l.qty} terjual</span></>}
                </small>
              </div>
              <strong>{l.lineTotal === null ? '—' : money(l.lineTotal)}</strong>
            </li>
          ))}
          {!e.lines.length && <li className="ks-od-nolines">Rincian menu tidak tersedia untuk pesanan ini.</li>}
        </ul>

        <dl className="ks-od-sum">
          <div><dt>Subtotal</dt><dd>{money(e.subtotal)}</dd></div>
          {e.discount > 0 && <div><dt>Diskon</dt><dd>− {money(e.discount)}</dd></div>}
          <div className="total"><dt>Total{e.totalIsEstimate ? ' (estimasi harga menu)' : ''}</dt><dd>{money(e.total)}</dd></div>
          <div><dt>Status pesanan</dt><dd>{CUSTOMER_ORDER_STATUS_LABEL[e.status]}</dd></div>
          <div><dt>Status pembayaran</dt><dd><span className={`ks-pay-chip ${e.payment}`}>{PAYMENT_STATE_LABEL[e.payment]}</span></dd></div>
          {e.paymentMethod && <div><dt>Metode pembayaran</dt><dd>{paymentLabel(e.paymentMethod)}</dd></div>}
        </dl>

        {e.note && <div className="ks-od-note"><StickyNote size={15} /><p>{e.note}</p></div>}

        {e.related.length > 0 && (
          <>
            <h3 className="ks-od-h">Transaksi terkait</h3>
            <ul className="ks-od-sales">
              {e.related.map((r) => <li key={r.id}><b>#{r.number}</b><span>{formatOrderTime(r.createdAt)}</span><strong>{money(r.total)}</strong></li>)}
            </ul>
          </>
        )}
      </div>

      <footer className="ks-od-foot">
        {canProcess && loaded && (
          <>
            <p className="ks-od-plan"><Check size={14} /> Pesanan ini sudah ada di keranjang.</p>
            <button type="button" className="ks-od-go" onClick={onShowCart}><ShoppingBag size={18} />Lihat keranjang</button>
          </>
        )}
        {canProcess && !loaded && (
          <>
            {!why && (
              <p className="ks-od-plan">
                Akan menambahkan {plan.adds.map((a) => `${a.qty} ${a.name}`).join(', ')} ke keranjang.
                {plan.short.length > 0 && <b> Kurang: {plan.short.map((s) => `${s.name} ${s.missing}`).join(', ')}.</b>}
              </p>
            )}
            {why && <p className="ks-od-plan muted">{why}</p>}
            <button type="button" className="ks-od-go" disabled={Boolean(why)} onClick={() => onProcess(e)}>
              <ShoppingBag size={18} />{`Proses di kasir${addable ? ` · ${addable} porsi` : ''}`}
            </button>
          </>
        )}
        {e.customerId && !canProcess && picked && (
          <button type="button" className="ks-od-go ghost" onClick={onShowCart}>Pelanggan sudah dipilih · Lihat keranjang</button>
        )}
        {e.customerId && !canProcess && !picked && pickable && (
          <button type="button" className="ks-od-go ghost" onClick={() => onPickCustomer(e)}>Pakai pelanggan ini di kasir</button>
        )}
        {!canProcess && e.status === 'done' && <p className="ks-od-plan muted">Pesanan ini sudah terpenuhi seluruhnya.</p>}
        {!canProcess && e.kind === 'order' && <p className="ks-od-plan muted">Perubahan status order ini dilakukan dari sistem yang membuatnya; kasir hanya melihat detailnya.</p>}
      </footer>
    </>
  );
}

/* ---------- panel ---------- */

export function CustomerOrdersPanel(p: CustomerOrdersPanelProps) {
  const [filter, setFilter] = useState<CustomerOrderFilter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const dq = useDeferredValue(query);
  const counts = useMemo(() => countCustomerOrders(p.entries), [p.entries]);
  const shown = useMemo(() => filterCustomerOrders(p.entries, filter, dq), [p.entries, filter, dq]);
  const page = useMemo(() => shown.slice(0, limit), [shown, limit]);
  const entry = selected ? p.entries.find((x) => x.key === selected) || null : null;
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => setLimit(PAGE), [filter, dq]);
  // Leaving the panel (other tab, drawer closed, page change) counts as "seen" for everything that is listed now.
  const keysRef = useRef<string[]>([]);
  keysRef.current = p.entries.map((x) => x.key);
  const seenRef = useRef(p.onSeen);
  seenRef.current = p.onSeen;
  useEffect(() => () => seenRef.current(keysRef.current), []);
  useEffect(() => { if (!p.visible) seenRef.current(keysRef.current); }, [p.visible]);
  // An entry that disappears while its detail is open (deleted elsewhere) returns to the list instead of showing a blank panel.
  useEffect(() => { if (selected && !entry && !p.loading) setSelected(null); }, [selected, entry, p.loading]);

  const open = useCallback((key: string) => { setSelected(key); seenRef.current([key]); }, []);
  const back = useCallback(() => setSelected(null), []);

  return (
    <section className="ks-ticket ks-orders" id="ks-panel-orders" role="tabpanel" aria-labelledby="ks-tab-orders" aria-label="Pesanan pelanggan">
      <div className="ks-tabs-wrap">{p.tabs}{p.onClose && <button type="button" className="ks-close" aria-label="Tutup panel" onClick={p.onClose}><X size={18} /></button>}</div>

      {entry ? (
        <Detail
          entry={entry} fresh={p.freshKeys.has(entry.key)} loaded={p.loadedKeys.has(entry.key)} pickable={p.canPick(entry.customerId)} picked={Boolean(entry.customerId) && entry.customerId === p.activeCustomerId} stockOf={p.stockOf} busy={p.busy} blocked={p.blockReason(entry)}
          onBack={back} onProcess={p.onProcess} onPickCustomer={p.onPickCustomer} onShowCart={p.onShowCart}
        />
      ) : (
        <>
          <header className="ks-oh">
            <div className="ks-oh-title">
              <h2>Pesanan Pelanggan</h2>
              <p aria-live="polite">{p.loading ? 'Memuat pesanan…' : counts.active ? `${counts.active} pesanan perlu diproses${p.freshKeys.size ? ` · ${p.freshKeys.size} baru` : ''}` : 'Tidak ada pesanan yang menunggu'}</p>
            </div>
            <label className="ks-os">
              <Search size={16} aria-hidden="true" />
              <input value={query} onChange={(ev: ChangeEvent<HTMLInputElement>) => setQuery(ev.target.value)} inputMode="search" enterKeyHint="search" autoComplete="off" placeholder="Cari nomor pesanan atau nama" aria-label="Cari pesanan pelanggan" />
              {query && <button type="button" aria-label="Hapus pencarian" onClick={() => setQuery('')}><X size={14} /></button>}
            </label>
            <div className="ks-of" role="group" aria-label="Filter status pesanan">
              {CUSTOMER_ORDER_FILTERS.map((f) => (
                <button type="button" key={f.key} className={filter === f.key ? 'on' : ''} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
                  {f.label}<em>{counts[f.key]}</em>
                </button>
              ))}
            </div>
          </header>

          <div className="ks-ol-wrap">
            {p.loading ? (
              <ul className="ks-ol" aria-hidden="true">{[0, 1, 2].map((i) => <li key={i} className="ks-oc-skel" />)}</ul>
            ) : page.length ? (
              <ul className="ks-ol" ref={listRef}>
                {page.map((e) => <OrderCard key={e.key} entry={e} fresh={p.freshKeys.has(e.key)} onOpen={open} />)}
                {shown.length > page.length && (
                  <li><button type="button" className="ks-more" onClick={() => setLimit((n) => n + PAGE)}>Tampilkan {Math.min(PAGE, shown.length - page.length)} lagi · sisa {shown.length - page.length}</button></li>
                )}
              </ul>
            ) : (
              <div className="ks-oempty">
                <ClipboardList size={26} />
                <b>{p.entries.length ? 'Tidak ada pesanan yang cocok' : 'Belum ada pesanan pelanggan'}</b>
                <small>{p.entries.length ? 'Ubah filter atau kata kunci pencarian.' : 'Target pesanan dari halaman Pelanggan dan pesanan yang menunggu akan muncul di sini otomatis.'}</small>
                {(filter !== 'all' || query) && <button type="button" onClick={() => { setFilter('all'); setQuery(''); }}>Tampilkan semua</button>}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
