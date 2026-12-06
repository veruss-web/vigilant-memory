/**
 * "Pesanan pelanggan" as the cashier sees it in Kasir (pure functions, covered by tests).
 *
 * MIEFLOW has no separate orders table for customers. A customer order exists in two forms that already live in the database:
 *   1. a TARGET: the menu + quantity written in the customer's notes ("Mie Level 3 10"), tracked against the completed sales of
 *      that customer (see lib/customers.ts). Status is derived from the progress: nothing sold yet = Baru, some = Diproses, all = Selesai.
 *   2. an ORDER row whose real database status is `pending` (Menunggu) or `cancelled` (Dibatalkan).
 * Nothing here invents a status: "Siap diambil" and similar steps are not in the schema (orders.status is pending/completed/cancelled),
 * so they are not offered. Completed sales stay in Riwayat Transaksi.
 */
import type { Customer, Order, OrderItem, Product } from '@/lib/types';
import { buildOrderIndex, getCustomerFulfillment, parseCustomerTargets } from './customers';
import type { OrderIndex } from './customers';

export type CustomerOrderStatus = 'new' | 'waiting' | 'processing' | 'done' | 'cancelled';
export type CustomerOrderFilter = 'all' | CustomerOrderStatus;
export type PaymentState = 'unpaid' | 'partial' | 'paid' | 'void';

export const CUSTOMER_ORDER_STATUS_LABEL: Record<CustomerOrderStatus, string> = {
  new: 'Baru',
  waiting: 'Menunggu konfirmasi',
  processing: 'Diproses',
  done: 'Selesai',
  cancelled: 'Dibatalkan',
};

export const PAYMENT_STATE_LABEL: Record<PaymentState, string> = {
  unpaid: 'Belum dibayar',
  partial: 'Sebagian dibayar',
  paid: 'Lunas',
  void: 'Dibatalkan',
};

/** Filter chips, in display order. Short labels: the long label is used on the cards. */
export const CUSTOMER_ORDER_FILTERS: { key: CustomerOrderFilter; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'new', label: 'Baru' },
  { key: 'waiting', label: 'Menunggu' },
  { key: 'processing', label: 'Diproses' },
  { key: 'done', label: 'Selesai' },
  { key: 'cancelled', label: 'Dibatalkan' },
];

export type CustomerOrderLine = {
  name: string;
  qty: number;
  fulfilled: number;
  remaining: number;
  productId: string | null;
  productExists: boolean;
  unitPrice: number | null;
  lineTotal: number | null;
};

export type RelatedSale = { id: string; number: string; createdAt: string; total: number };

export type CustomerOrderEntry = {
  /** Stable React key: `t:<customerId>` for a target, `o:<orderId>` for an order row. */
  key: string;
  kind: 'target' | 'order';
  status: CustomerOrderStatus;
  payment: PaymentState;
  customerId: string | null;
  customerName: string;
  phone: string | null;
  email: string | null;
  /** Real `order_number` for an order row; a short reference derived from the customer id (PL-XXXX) for a target, which has no number in the database. */
  code: string;
  createdAt: string | null;
  createdMs: number;
  lines: CustomerOrderLine[];
  /** Portions ordered / already sold / still to sell. */
  itemCount: number;
  doneCount: number;
  remainingCount: number;
  subtotal: number;
  discount: number;
  total: number;
  /** True for a target: the price is the current menu price, not a recorded sale. */
  totalIsEstimate: boolean;
  paymentMethod: string | null;
  note: string;
  /** Completed sales of the same customer (most recent first, max 5) - the proof behind "Diproses" / "Selesai". */
  related: RelatedSale[];
  /** Lower-cased text the search box looks into; built once per entry so typing never rebuilds it. */
  search: string;
};

const STATUS_RANK: Record<CustomerOrderStatus, number> = { new: 0, waiting: 1, processing: 2, done: 3, cancelled: 4 };
const DAY_MS = 86_400_000;

const toMs = (iso: string | null | undefined) => {
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) ? ms : 0;
};

/** The reference shown for a target (a target has no order number in the database). */
export const targetCode = (customerId: string) => `PL-${String(customerId).replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase().padEnd(4, '0')}`;

/** Lines of the notes that are NOT an order target (free text such as "ambil jam 5"). */
export const extraNotes = (notes: string | null | undefined): string => {
  const extra: string[] = [];
  String(notes || '')
    .replace(/\r/g, '')
    .split('\n')
    .forEach((line) => {
      line
        .split(/[,;]+/)
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((segment) => {
          if (!parseCustomerTargets({ id: '', name: '', phone: null, email: null, notes: segment }).length) extra.push(segment);
        });
    });
  return extra.join('\n');
};

const searchText = (entry: Pick<CustomerOrderEntry, 'code' | 'customerName' | 'phone' | 'lines'>) =>
  [entry.code, entry.customerName, entry.phone || '', ...entry.lines.map((l) => l.name)].join(' ').toLowerCase();

type BuildOptions = {
  /** Pass the index Dashboard already built for the same arrays to skip rebuilding it. */
  index?: OrderIndex;
  /** Cancelled orders older than this are not listed (default 14 days). */
  cancelledDays?: number;
  now?: number;
};

export function buildCustomerOrders(
  customers: Customer[],
  orders: Order[],
  orderItems: OrderItem[],
  products: Product[],
  options: BuildOptions = {},
): CustomerOrderEntry[] {
  const index = options.index || buildOrderIndex(orders, orderItems, products);
  const now = options.now ?? Date.now();
  const cancelledSince = now - (options.cancelledDays ?? 14) * DAY_MS;
  const priceById = new Map<string, number>();
  for (const p of products) priceById.set(p.id, Number(p.price) || 0);

  // Completed sales per customer, newest first (only needed for the "related" list of a target).
  const salesByCustomer = new Map<string, Order[]>();
  for (const o of orders) {
    if (o.status !== 'completed' || !o.customer_id) continue;
    const list = salesByCustomer.get(o.customer_id);
    if (list) list.push(o);
    else salesByCustomer.set(o.customer_id, [o]);
  }

  const customerById = new Map<string, Customer>();
  for (const c of customers) customerById.set(c.id, c);

  const entries: CustomerOrderEntry[] = [];

  for (const c of customers) {
    const targets = parseCustomerTargets(c);
    if (!targets.length) continue;
    const progress = getCustomerFulfillment(c.id, targets, orders, orderItems, products, index);
    const lines: CustomerOrderLine[] = progress.map((t) => {
      const unitPrice = t.productId ? (priceById.get(t.productId) ?? null) : null;
      return {
        name: t.name,
        qty: t.qty,
        fulfilled: t.fulfilled,
        remaining: Math.max(0, t.qty - t.fulfilled),
        productId: t.productId,
        productExists: t.productExists,
        unitPrice,
        lineTotal: unitPrice === null ? null : unitPrice * t.qty,
      };
    });
    const itemCount = lines.reduce((a, l) => a + l.qty, 0);
    const doneCount = lines.reduce((a, l) => a + Math.min(l.fulfilled, l.qty), 0);
    const status: CustomerOrderStatus = doneCount >= itemCount ? 'done' : doneCount > 0 ? 'processing' : 'new';
    const subtotal = lines.reduce((a, l) => a + (l.lineTotal ?? 0), 0);
    const sales = (salesByCustomer.get(c.id) || [])
      .slice()
      .sort((a, b) => toMs(b.created_at) - toMs(a.created_at))
      .slice(0, 5)
      .map((o) => ({ id: o.id, number: o.order_number, createdAt: o.created_at, total: Number(o.total) || 0 }));
    const entry: CustomerOrderEntry = {
      key: `t:${c.id}`,
      kind: 'target',
      status,
      payment: status === 'done' ? 'paid' : doneCount > 0 ? 'partial' : 'unpaid',
      customerId: c.id,
      customerName: c.name || 'Pelanggan',
      phone: c.phone || null,
      email: c.email || null,
      code: targetCode(c.id),
      createdAt: c.created_at || null,
      createdMs: toMs(c.created_at),
      lines,
      itemCount,
      doneCount,
      remainingCount: Math.max(0, itemCount - doneCount),
      subtotal,
      discount: 0,
      total: subtotal,
      totalIsEstimate: true,
      paymentMethod: null,
      note: extraNotes(c.notes),
      related: sales,
      search: '',
    };
    entry.search = searchText(entry);
    entries.push(entry);
  }

  for (const o of orders) {
    if (o.status !== 'pending' && !(o.status === 'cancelled' && toMs(o.created_at) >= cancelledSince)) continue;
    const customer = o.customer_id ? customerById.get(o.customer_id) || o.customers || null : o.customers || null;
    const rows = index.itemsByOrder.get(o.id) || [];
    const lines: CustomerOrderLine[] = rows.map((i) => ({
      name: i.product_name,
      qty: Number(i.quantity) || 0,
      fulfilled: 0,
      remaining: Number(i.quantity) || 0,
      productId: i.product_id || null,
      productExists: !!i.product_id,
      unitPrice: Number(i.unit_price) || 0,
      lineTotal: Number(i.line_total) || (Number(i.unit_price) || 0) * (Number(i.quantity) || 0),
    }));
    const itemCount = lines.reduce((a, l) => a + l.qty, 0);
    const pending = o.status === 'pending';
    const entry: CustomerOrderEntry = {
      key: `o:${o.id}`,
      kind: 'order',
      status: pending ? 'waiting' : 'cancelled',
      payment: pending ? 'unpaid' : 'void',
      customerId: o.customer_id || null,
      customerName: customer?.name || 'Pelanggan umum',
      phone: customer?.phone || null,
      email: customer?.email || null,
      code: o.order_number,
      createdAt: o.created_at,
      createdMs: toMs(o.created_at),
      lines,
      itemCount,
      doneCount: 0,
      remainingCount: itemCount,
      subtotal: Number(o.subtotal) || 0,
      discount: Number(o.discount) || 0,
      total: Number(o.total) || 0,
      totalIsEstimate: false,
      paymentMethod: o.payment_method || null,
      note: String(o.notes || ''),
      related: [],
      search: '',
    };
    entry.search = searchText(entry);
    entries.push(entry);
  }

  return sortCustomerOrders(entries);
}

/** Status group first (Baru, Menunggu, Diproses, Selesai, Dibatalkan), newest first inside a group. */
export function sortCustomerOrders(entries: CustomerOrderEntry[]): CustomerOrderEntry[] {
  return entries.slice().sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.createdMs - a.createdMs || a.key.localeCompare(b.key));
}

export type CustomerOrderCounts = Record<CustomerOrderFilter, number> & { active: number };

export function countCustomerOrders(entries: CustomerOrderEntry[]): CustomerOrderCounts {
  const counts: CustomerOrderCounts = { all: entries.length, new: 0, waiting: 0, processing: 0, done: 0, cancelled: 0, active: 0 };
  for (const e of entries) counts[e.status]++;
  counts.active = counts.new + counts.waiting + counts.processing;
  return counts;
}

/** Every word typed must appear (order number / code, customer name, phone or a menu name). */
export function filterCustomerOrders(entries: CustomerOrderEntry[], filter: CustomerOrderFilter, query: string): CustomerOrderEntry[] {
  const words = normalizeQuery(query);
  if (filter === 'all' && !words.length) return entries;
  return entries.filter((e) => (filter === 'all' || e.status === filter) && words.every((w) => e.search.includes(w)));
}

const normalizeQuery = (query: string) => String(query || '').toLowerCase().trim().split(/\s+/).filter(Boolean);

/** Keys of the entries that are new since `known` (used for the "N baru" highlight and badge). */
export function newKeys(known: ReadonlySet<string>, entries: CustomerOrderEntry[]): string[] {
  return entries.filter((e) => e.status !== 'done' && e.status !== 'cancelled' && !known.has(e.key)).map((e) => e.key);
}

export type AddPlan = {
  adds: { productId: string; name: string; qty: number }[];
  short: { name: string; missing: number; reason: 'no-product' | 'stock' }[];
};

/**
 * What "Proses di kasir" puts on the ticket for a target: the portions still owed, never more than the shelf has.
 * The stock check here is only a courtesy; every portion still goes through adjust_product_stock, which is the real guard.
 */
export function planAddRemaining(entry: CustomerOrderEntry, stockOf: (productId: string) => number): AddPlan {
  const plan: AddPlan = { adds: [], short: [] };
  if (entry.kind !== 'target') return plan;
  for (const line of entry.lines) {
    if (line.remaining <= 0) continue;
    if (!line.productId) {
      plan.short.push({ name: line.name, missing: line.remaining, reason: 'no-product' });
      continue;
    }
    const stock = Math.max(0, Math.floor(Number(stockOf(line.productId)) || 0));
    const qty = Math.min(line.remaining, stock);
    if (qty > 0) plan.adds.push({ productId: line.productId, name: line.name, qty });
    if (qty < line.remaining) plan.short.push({ name: line.name, missing: line.remaining - qty, reason: 'stock' });
  }
  return plan;
}

/** Cheap fingerprint of everything a card or the detail shows. Two entries with the same fingerprint render identically. */
const signature = (e: CustomerOrderEntry) =>
  [
    e.key, e.status, e.payment, e.customerName, e.phone, e.code, e.createdMs, e.itemCount, e.doneCount, e.total, e.discount, e.paymentMethod, e.note,
    e.lines.map((l) => `${l.name}|${l.qty}|${l.fulfilled}|${l.productId}|${l.unitPrice}`).join(';'),
    e.related.map((r) => `${r.id}|${r.total}`).join(';'),
  ].join('~');

/**
 * Keeps the previous object for every entry that did not really change (and the previous array when nothing changed at all),
 * so a memoized card re-renders only when ITS order changed - not all of them whenever one sale or one customer edit comes in.
 */
export function reuseEntries(prev: readonly CustomerOrderEntry[], next: CustomerOrderEntry[]): CustomerOrderEntry[] {
  if (!prev.length) return next;
  const before = new Map(prev.map((e) => [e.key, e]));
  let same = prev.length === next.length;
  const merged = next.map((e, i) => {
    const old = before.get(e.key);
    const keep = old && signature(old) === signature(e) ? old : e;
    if (keep !== prev[i]) same = false;
    return keep;
  });
  return same ? (prev as CustomerOrderEntry[]) : merged;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const two = (n: number) => String(n).padStart(2, '0');

/** "3 mnt lalu", "Hari ini 14.20", "Kemarin 09.10", "26 Nov 09.10" (device time zone, like the rest of the app). */
export function formatOrderTime(iso: string | null | undefined, now: number = Date.now()): string {
  const ms = toMs(iso);
  if (!ms) return '-';
  const when = new Date(ms);
  const clock = `${two(when.getHours())}.${two(when.getMinutes())}`;
  const diff = now - ms;
  if (diff >= 0 && diff < 60_000) return 'Baru saja';
  if (diff >= 0 && diff < 3_600_000) return `${Math.floor(diff / 60_000)} mnt lalu`;
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  if (ms >= startOfToday.getTime()) return `Hari ini ${clock}`;
  if (ms >= startOfToday.getTime() - DAY_MS) return `Kemarin ${clock}`;
  return `${when.getDate()} ${MONTHS[when.getMonth()]} ${clock}`;
}
