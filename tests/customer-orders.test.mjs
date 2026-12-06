import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const O = load('lib/customer-orders');

const NOW = Date.parse('2026-11-27T10:00:00Z');
const ago = (h) => new Date(NOW - h * 3600e3).toISOString();
const products = [
  { id: 'p1', name: 'Mie Level 3', price: 14000, stock: 30 },
  { id: 'p2', name: 'Es Teh Manis', price: 5000, stock: 3 },
  { id: 'p3', name: 'Kopi Susu', price: 15000, stock: 0 },
];
const customers = [
  { id: 'c1a2b3', name: 'Budi Santoso', phone: '0812', email: null, notes: 'Mie Level 3 10\nEs Teh Manis 5\nambil sore', created_at: ago(1) },
  { id: 'c2', name: 'Siti', phone: null, email: null, notes: 'Kopi Susu 4', created_at: ago(5) },
  { id: 'c3', name: 'Rudi', phone: null, email: null, notes: 'Mie Level 3 2', created_at: ago(8) },
  { id: 'c4', name: 'Tanpa target', phone: null, email: null, notes: 'pelanggan setia', created_at: ago(9) },
  { id: 'c5', name: 'Menu belum ada', phone: null, email: null, notes: 'Bakso Urat 6', created_at: ago(2) },
];
const orders = [
  { id: 'o1', order_number: 'MF-1', customer_id: 'c1a2b3', status: 'completed', payment_method: 'cash', subtotal: 56000, discount: 0, total: 56000, created_at: ago(0.5) },
  { id: 'o2', order_number: 'MF-2', customer_id: 'c3', status: 'completed', payment_method: 'cash', subtotal: 28000, discount: 0, total: 28000, created_at: ago(3) },
  { id: 'o3', order_number: 'MF-3', customer_id: 'c2', status: 'pending', payment_method: 'ewallet', subtotal: 30000, discount: 2000, total: 28000, notes: 'tanpa gula', created_at: ago(0.1) },
  { id: 'o4', order_number: 'MF-4', customer_id: null, status: 'cancelled', payment_method: 'cash', subtotal: 5000, discount: 0, total: 5000, created_at: ago(30) },
  { id: 'o5', order_number: 'MF-5', customer_id: null, status: 'cancelled', payment_method: 'cash', subtotal: 5000, discount: 0, total: 5000, created_at: ago(24 * 20) }, // older than 14 days
];
const items = [
  { id: 'i1', order_id: 'o1', product_id: 'p1', product_name: 'Mie Level 3', quantity: 4, unit_price: 14000, line_total: 56000 },
  { id: 'i2', order_id: 'o2', product_id: 'p1', product_name: 'Mie Level 3', quantity: 2, unit_price: 14000, line_total: 28000 },
  { id: 'i3', order_id: 'o3', product_id: 'p2', product_name: 'Es Teh Manis', quantity: 6, unit_price: 5000, line_total: 30000 },
  { id: 'i4', order_id: 'o4', product_id: 'p2', product_name: 'Es Teh Manis', quantity: 1, unit_price: 5000, line_total: 5000 },
];
const build = () => O.buildCustomerOrders(customers, orders, items, products, { now: NOW });
const byKey = (list, key) => list.find((e) => e.key === key);

test('only real customer orders are listed: targets + pending + recent cancelled (no completed sales, no customers without a target)', () => {
  const list = build();
  assert.deepEqual(list.map((e) => e.key).sort(), ['o:o3', 'o:o4', 't:c1a2b3', 't:c2', 't:c3', 't:c5'].sort());
});

test('target status follows the sales actually completed for that customer', () => {
  const list = build();
  const budi = byKey(list, 't:c1a2b3');
  assert.equal(budi.status, 'processing');
  assert.equal(budi.itemCount, 15);
  assert.equal(budi.doneCount, 4);
  assert.equal(budi.remainingCount, 11);
  assert.deepEqual(budi.lines.map((l) => [l.name, l.qty, l.fulfilled, l.remaining]), [['Mie Level 3', 10, 4, 6], ['Es Teh Manis', 5, 0, 5]]);
  assert.equal(budi.payment, 'partial');
  assert.equal(budi.note, 'ambil sore');
  assert.equal(budi.related.length, 1);
  assert.equal(budi.related[0].number, 'MF-1');
  assert.equal(byKey(list, 't:c3').status, 'done');
  assert.equal(byKey(list, 't:c3').payment, 'paid');
  assert.equal(byKey(list, 't:c2').status, 'new');
  assert.equal(byKey(list, 't:c2').payment, 'unpaid');
});

test('target price is the current menu price and is flagged as an estimate; unknown menu has no price', () => {
  const list = build();
  const budi = byKey(list, 't:c1a2b3');
  assert.equal(budi.total, 10 * 14000 + 5 * 5000);
  assert.equal(budi.totalIsEstimate, true);
  const ghost = byKey(list, 't:c5');
  assert.equal(ghost.lines[0].productExists, false);
  assert.equal(ghost.lines[0].unitPrice, null);
  assert.equal(ghost.total, 0);
});

test('database orders keep their real number, totals, discount, payment method and notes', () => {
  const list = build();
  const pending = byKey(list, 'o:o3');
  assert.equal(pending.status, 'waiting');
  assert.equal(pending.code, 'MF-3');
});

test('an order without a customer is shown as Pelanggan umum', () => {
  assert.equal(byKey(build(), 'o:o4').customerName, 'Pelanggan umum');
});

test('database order customer name comes from the customer list', () => {
  const pending = byKey(build(), 'o:o3');
  // o3 belongs to c2 (Siti)
  assert.equal(pending.customerName, 'Siti');
  assert.equal(pending.totalIsEstimate, false);
  assert.equal(pending.total, 28000);
  assert.equal(pending.discount, 2000);
  assert.equal(pending.paymentMethod, 'ewallet');
  assert.equal(pending.note, 'tanpa gula');
  assert.equal(pending.itemCount, 6);
  assert.equal(pending.payment, 'unpaid');
});

test('cancelled orders: recent ones are listed, orders older than 14 days are not', () => {
  const list = build();
  assert.ok(byKey(list, 'o:o4'));
  assert.equal(byKey(list, 'o:o4').status, 'cancelled');
  assert.equal(byKey(list, 'o:o4').payment, 'void');
  assert.equal(byKey(list, 'o:o5'), undefined);
});

test('sort: Baru, Menunggu, Diproses, Selesai, Dibatalkan - newest first inside a group', () => {
  const list = build();
  const rank = { new: 0, waiting: 1, processing: 2, done: 3, cancelled: 4 };
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1], b = list[i];
    assert.ok(rank[a.status] < rank[b.status] || (rank[a.status] === rank[b.status] && a.createdMs >= b.createdMs), `${a.key} before ${b.key}`);
  }
  assert.deepEqual(list.filter((e) => e.status === 'new').map((e) => e.key), ['t:c5', 't:c2']); // c5 created 2h ago, c2 5h ago
});

test('counts: per status, plus the active total used for the badge', () => {
  const counts = O.countCustomerOrders(build());
  assert.deepEqual(counts, { all: 6, new: 2, waiting: 1, processing: 1, done: 1, cancelled: 1, active: 4 });
});

test('filter by status and search by order number, customer name, phone or menu (every word must match)', () => {
  const list = build();
  assert.deepEqual(O.filterCustomerOrders(list, 'waiting', '').map((e) => e.key), ['o:o3']);
  assert.equal(O.filterCustomerOrders(list, 'all', '').length, list.length);
  assert.deepEqual(O.filterCustomerOrders(list, 'all', 'mf-3').map((e) => e.key), ['o:o3']);
  assert.deepEqual(O.filterCustomerOrders(list, 'all', 'BUDI').map((e) => e.key), ['t:c1a2b3']);
  assert.deepEqual(O.filterCustomerOrders(list, 'all', '0812').map((e) => e.key), ['t:c1a2b3']);
  assert.deepEqual(O.filterCustomerOrders(list, 'all', 'kopi susu').map((e) => e.key), ['t:c2']);
  assert.deepEqual(O.filterCustomerOrders(list, 'all', 'budi kopi'), []);
  assert.deepEqual(O.filterCustomerOrders(list, 'done', 'rudi').map((e) => e.key), ['t:c3']);
  assert.deepEqual(O.filterCustomerOrders(list, 'new', 'rudi'), []);
});

test('a derived reference is stable and 4 characters long', () => {
  assert.equal(O.targetCode('c1a2b3'), 'PL-C1A2');
  assert.equal(O.targetCode('c2'), 'PL-C200');
  assert.equal(byKey(build(), 't:c1a2b3').code, 'PL-C1A2');
});

test('extraNotes keeps only the free text (a trailing number makes a line a target, as in parseCustomerTargets)', () => {
  assert.equal(O.extraNotes('ambil jam 5'), '');
  assert.equal(O.extraNotes('Mie Level 3 10\nambil sore, Es Teh 2'), 'ambil sore');
  assert.equal(O.extraNotes(''), '');
  assert.equal(O.extraNotes(null), '');
});

test('newKeys: only active entries that were not known before', () => {
  const list = build();
  const known = new Set(['t:c1a2b3', 't:c2']);
  assert.deepEqual(O.newKeys(known, list).sort(), ['o:o3', 't:c5']); // c3 is done, o4 cancelled: never "new"
  assert.deepEqual(O.newKeys(new Set(list.map((e) => e.key)), list), []);
});

test('planAddRemaining: never plans more than the shelf has and says what is missing', () => {
  const list = build();
  const budi = byKey(list, 't:c1a2b3');
  const stock = { p1: 30, p2: 3, p3: 0 };
  const plan = O.planAddRemaining(budi, (id) => stock[id]);
  assert.deepEqual(plan.adds, [{ productId: 'p1', name: 'Mie Level 3', qty: 6 }, { productId: 'p2', name: 'Es Teh Manis', qty: 3 }]);
  assert.deepEqual(plan.short, [{ name: 'Es Teh Manis', missing: 2, reason: 'stock' }]);
  const siti = O.planAddRemaining(byKey(list, 't:c2'), (id) => stock[id]);
  assert.deepEqual(siti.adds, []);
  assert.deepEqual(siti.short, [{ name: 'Kopi Susu', missing: 4, reason: 'stock' }]);
  const ghost = O.planAddRemaining(byKey(list, 't:c5'), () => 99);
  assert.deepEqual(ghost.short, [{ name: 'Bakso Urat', missing: 6, reason: 'no-product' }]);
  assert.deepEqual(O.planAddRemaining(byKey(list, 'o:o3'), () => 99), { adds: [], short: [] }); // order rows are not re-sold from here
  assert.deepEqual(O.planAddRemaining(byKey(list, 't:c3'), () => 99), { adds: [], short: [] }); // nothing left
});

test('a shared index gives the same list as building one internally', () => {
  const C = load('lib/customers');
  const index = C.buildOrderIndex(orders, items, products);
  assert.deepEqual(O.buildCustomerOrders(customers, orders, items, products, { now: NOW, index }), build());
});

test('reuseEntries: unchanged entries keep their object, changed ones are replaced, an identical list keeps the same array', () => {
  const first = build();
  assert.equal(O.reuseEntries(first, build()), first, 'identical rebuild returns the previous array');
  const soldMore = [...items, { id: 'i9', order_id: 'o1', product_id: 'p2', product_name: 'Es Teh Manis', quantity: 1, unit_price: 5000, line_total: 5000 }];
  const next = O.reuseEntries(first, O.buildCustomerOrders(customers, orders, soldMore, products, { now: NOW }));
  assert.notEqual(next, first);
  const changed = next.filter((e) => e !== first.find((x) => x.key === e.key));
  assert.deepEqual(changed.map((e) => e.key), ['t:c1a2b3'], 'only the customer whose progress moved is a new object');
  assert.equal(next.find((e) => e.key === 't:c1a2b3').doneCount, 5);
  const fewer = O.reuseEntries(first, build().slice(1));
  assert.equal(fewer.length, first.length - 1);
});

test('formatOrderTime: relative minutes, today, yesterday, older dates', () => {
  const now = new Date(2026, 10, 27, 15, 30, 0).getTime(); // 27 Nov 2026 15:30 local
  const at = (d, h, m) => new Date(2026, 10, d, h, m, 0).toISOString();
  assert.equal(O.formatOrderTime(new Date(now - 20e3).toISOString(), now), 'Baru saja');
  assert.equal(O.formatOrderTime(new Date(now - 12 * 60e3).toISOString(), now), '12 mnt lalu');
  assert.equal(O.formatOrderTime(at(27, 9, 5), now), 'Hari ini 09.05');
  assert.equal(O.formatOrderTime(at(26, 18, 40), now), 'Kemarin 18.40');
  assert.equal(O.formatOrderTime(at(20, 7, 0), now), '20 Nov 07.00');
  assert.equal(O.formatOrderTime(null, now), '-');
  assert.equal(O.formatOrderTime('not a date', now), '-');
});
